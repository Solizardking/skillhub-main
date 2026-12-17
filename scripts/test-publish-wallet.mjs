#!/usr/bin/env node
/**
 * Headless harness for the publish page's wallet layer
 * (public/publish/index.html).
 *
 * Extracts the page's inline <script>, runs it in a vm context against
 * a fake DOM, and drives it with fake wallet adapters of every shape a
 * user can show up with:
 *
 *   - Wallet Standard, full features (signAndSendTransaction present)
 *   - Wallet Standard, minimal features (signTransaction only)
 *   - Wallet Standard, rejecting (4001 / -32603 / 4100 error surfacing)
 *   - Legacy Phantom   (window.phantom.solana, signAndSendTransaction)
 *   - Legacy Backpack  (window.backpack, signTransaction only, and no
 *                       reliable isConnected/publicKey before connect)
 *   - Legacy Solflare  (window.solflare, signAndSendTransaction)
 *   - No wallet at all (desktop + mobile banner)
 *
 * Assertions per shape: discovery, picker listing/visibility, exactly
 * one connect call per user action, address handling, sign-and-send
 * routing (signAndSendTransaction where present, signTransaction +
 * sendRawTransaction fallback where not), verbatim error surfacing
 * (wallet message + name + code, no canned guidance), and the
 * no-wallet banner text.
 *
 * Run: node scripts/test-publish-wallet.mjs   (or npm run test:wallet)
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = path.dirname(fileURLToPath(import.meta.url));
const html = readFileSync(path.join(here, "..", "public", "publish", "index.html"), "utf8");
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
if (!scriptMatch) {
  console.error("FAIL: no inline <script> found in public/publish/index.html");
  process.exit(1);
}
const pageScript = scriptMatch[1];

// ---------------------------------------------------------------------
// Assertion bookkeeping
// ---------------------------------------------------------------------
let passed = 0;
const failures = [];
function check(name, cond) {
  if (cond) passed++;
  else failures.push(name);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------
// Fake DOM
// ---------------------------------------------------------------------
function makeElement(tag = "div") {
  const el = {
    tagName: String(tag).toUpperCase(),
    children: [],
    listeners: {},
    style: {},
    value: "",
    textContent: "",
    hidden: false,
    disabled: false,
    title: "",
    files: [],
    _innerHTML: "",
    _classes: new Set(),
    addEventListener(type, fn) {
      (this.listeners[type] ||= []).push(fn);
    },
    removeEventListener() {},
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    click() {},
    getAttribute() {
      return null;
    },
    setAttribute() {},
    querySelectorAll() {
      return [];
    },
  };
  el.classList = {
    add: (...cs) => cs.forEach((c) => el._classes.add(c)),
    remove: (...cs) => cs.forEach((c) => el._classes.delete(c)),
    toggle: (c, force) => {
      const on = force === undefined ? !el._classes.has(c) : !!force;
      if (on) el._classes.add(c);
      else el._classes.delete(c);
      return on;
    },
    contains: (c) => el._classes.has(c),
  };
  Object.defineProperty(el, "innerHTML", {
    get() {
      return this._innerHTML;
    },
    set(v) {
      this._innerHTML = String(v);
      if (v === "") this.children = [];
    },
  });
  Object.defineProperty(el, "className", {
    get() {
      return [...this._classes].join(" ");
    },
    set(v) {
      this._classes = new Set(String(v).split(/\s+/).filter(Boolean));
    },
  });
  return el;
}

function makeDocument() {
  const byId = new Map();
  return {
    _byId: byId,
    getElementById(id) {
      if (!byId.has(id)) byId.set(id, makeElement(id === "walletSelect" ? "select" : "div"));
      return byId.get(id);
    },
    createElement: (tag) => makeElement(tag),
    querySelectorAll: () => [],
    addEventListener() {},
  };
}

// ---------------------------------------------------------------------
// Fake page environment (window === sandbox global)
// ---------------------------------------------------------------------
const MERCHANT = "MerchantFake1111111111111111111111111111111";
const CONFIG = { network: "devnet", feeSol: 0.01, merchantWallet: MERCHANT };

function makeEnv() {
  const listeners = new Map();
  const storage = new Map();
  const document = makeDocument();
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    CustomEvent: class CustomEvent {
      constructor(type, opts) {
        this.type = type;
        this.detail = opts?.detail;
      }
    },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    location: {
      search: "",
      hostname: "localhost",
      origin: "http://localhost",
      href: "http://localhost/publish/",
    },
    document,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    fetch: async (url) => {
      const u = String(url);
      if (u.includes("/api/config")) {
        const body = JSON.stringify(CONFIG);
        return { ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) };
      }
      return { ok: false, status: 404, text: async () => "not found", json: async () => ({}) };
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(event) {
      for (const fn of [...(listeners.get(event.type) || [])]) {
        try {
          fn(event);
        } catch {
          /* a listener failing must not break dispatch */
        }
      }
      return true;
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  return { sandbox, ctx, document };
}

function loadPage(env) {
  vm.runInContext(pageScript, env.ctx, { filename: "publish-index-inline.js" });
}
const read = (env, expr) => vm.runInContext(expr, env.ctx);
const bannerText = (env) => env.document.getElementById("banner").innerHTML;

// ---------------------------------------------------------------------
// Fake web3.js (window.solanaWeb3) — records the send fallback
// ---------------------------------------------------------------------
const RAW_SIG = "RawSentSignatureFake111111111111111111111111111";
function makeFakeWeb3(calls) {
  class PublicKey {
    constructor(v) {
      this.v = String(v);
    }
    toString() {
      return this.v;
    }
  }
  class TransactionInstruction {
    constructor(opts) {
      Object.assign(this, opts);
    }
  }
  class Transaction {
    constructor() {
      this.instructions = [];
    }
    add(...ixs) {
      this.instructions.push(...ixs);
      return this;
    }
    serialize() {
      return new Uint8Array([9, 9, 9]);
    }
  }
  class Connection {
    async getLatestBlockhash() {
      return { blockhash: "BlockhashFake111111111111111111111111111111", lastValidBlockHeight: 100 };
    }
    async sendRawTransaction(bytes) {
      calls.push({ method: "sendRawTransaction", bytes });
      return RAW_SIG;
    }
    async confirmTransaction() {
      return { value: { err: null } };
    }
  }
  return {
    PublicKey,
    Transaction,
    TransactionInstruction,
    Connection,
    SystemProgram: { transfer: (o) => ({ transfer: o }) },
  };
}

// ---------------------------------------------------------------------
// Fake Wallet Standard wallets
// ---------------------------------------------------------------------
const ZERO_SIG = new Uint8Array(32); // base58: 32 x "1"
const ZERO_SIG_B58 = "11111111111111111111111111111111";

function makeStandardWallet({ name, address, features = ["signAndSend"], connectImpl }) {
  const calls = { connect: [], signAndSend: [], signTransaction: [], disconnect: 0 };
  const account = { address, chains: ["solana:devnet", "solana:mainnet"], features: [] };
  const wallet = {
    name,
    version: "1.0.0",
    icon: "",
    chains: ["solana:devnet", "solana:mainnet"],
    accounts: [],
    features: {
      "standard:connect": {
        version: "1.0.0",
        connect: async (...args) => {
          calls.connect.push(args);
          if (connectImpl) return connectImpl(args[0]);
          // Default: silent reconnect finds nothing authorized yet;
          // an explicit connect returns the account.
          if (args[0]?.silent) return { accounts: [] };
          return { accounts: [account] };
        },
      },
      "standard:disconnect": {
        version: "1.0.0",
        disconnect: async () => {
          calls.disconnect++;
        },
      },
    },
  };
  if (features.includes("signAndSend")) {
    wallet.features["solana:signAndSendTransaction"] = {
      version: "1.0.0",
      supportedTransactionVersions: [0, "legacy"],
      signAndSendTransaction: async (input) => {
        calls.signAndSend.push(input);
        return [{ signature: ZERO_SIG }];
      },
    };
  }
  if (features.includes("signTransaction")) {
    wallet.features["solana:signTransaction"] = {
      version: "1.0.0",
      supportedTransactionVersions: [0, "legacy"],
      signTransaction: async (input) => {
        calls.signTransaction.push(input);
        return [{ signedTransaction: new Uint8Array([7, 7, 7]) }];
      },
    };
  }
  return { wallet, calls, account };
}

function registerStandardWallet(env, wallet) {
  env.sandbox.dispatchEvent({
    type: "wallet-standard:register-wallet",
    detail: ({ register }) => register(wallet),
  });
}

// A real Wallet Standard wallet announces itself by listening for the
// app-ready event and registering then. Install before loadPage() to
// exercise that discovery path.
function installStandardWallet(env, wallet) {
  env.sandbox.addEventListener("wallet-standard:app-ready", (event) => {
    try {
      event.detail.register(wallet);
    } catch {
      /* ignore */
    }
  });
}

// ---------------------------------------------------------------------
// Fake legacy injected providers
// ---------------------------------------------------------------------
function makeLegacyProvider({
  flags = {},
  address,
  trusted = true,
  signAndSend = false,
  signTransaction = false,
  exposeState = true,
}) {
  const calls = { connect: [], signAndSend: [], signTransaction: [] };
  const pk = { toBase58: () => address, toString: () => address };
  const provider = {
    ...flags,
    publicKey: null,
    connect: async (...args) => {
      calls.connect.push(args);
      const opts = args[0] || {};
      if (opts.onlyIfTrusted && !trusted) {
        const err = new Error("User rejected the request.");
        err.code = 4001;
        throw err;
      }
      provider.publicKey = pk;
      if (exposeState) provider.isConnected = true;
      return { publicKey: pk };
    },
    on() {},
    disconnect: async () => {
      provider.publicKey = null;
      provider.isConnected = false;
    },
  };
  if (exposeState) provider.isConnected = false;
  if (signAndSend) {
    provider.signAndSendTransaction = async (tx) => {
      calls.signAndSend.push(tx);
      return { signature: "LegacySignAndSendSig1111111111111111111111111" };
    };
  }
  if (signTransaction) {
    provider.signTransaction = async (tx) => {
      calls.signTransaction.push(tx);
      return { serialize: () => new Uint8Array([5, 5, 5]) };
    };
  }
  return { provider, calls, pk };
}

const nonSilentConnects = (calls) =>
  calls.connect.filter((args) => !args[0]?.silent).length;
const silentConnects = (calls) => calls.connect.filter((args) => args[0]?.silent).length;
const GUIDANCE = ["Unlock", "Trusted Apps", "refresh this page", "disable other", "then try again"];

// ---------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------
async function scenarioStandardFull() {
  const env = makeEnv();
  const addr = "StdPhantomFake111111111111111111111111111111";
  const a = makeStandardWallet({ name: "Phantom", address: addr, features: ["signAndSend", "signTransaction"] });
  installStandardWallet(env, a.wallet); // before load: exercises app-ready discovery
  loadPage(env);
  await sleep(300);

  check("std-full: wallet discovered via Wallet Standard", read(env, "solanaWallets().length") === 1);
  check("std-full: silent reconnect attempted once on load", silentConnects(a.calls) === 1);
  check("std-full: silent reconnect with nothing authorized leaves wallet unset", read(env, "state.wallet") === null);
  const sel = env.document.getElementById("walletSelect");
  check("std-full: picker hidden with a single wallet", sel.hidden === true && sel.children.length === 1);

  // Second wallet appears -> picker lists both and becomes visible.
  const b = makeStandardWallet({ name: "Backpack", address: "StdBackpackFake11111111111111111111111111111" });
  registerStandardWallet(env, b.wallet);
  await sleep(50);
  check("std-full: picker lists both wallets", sel.children.length === 2);
  check("std-full: picker visible with two wallets", sel.hidden === false);

  await read(env, "connectWallet()");
  check("std-full: exactly one non-silent connect per user action", nonSilentConnects(a.calls) === 1);
  check("std-full: state.wallet is the account address string", read(env, "state.wallet") === addr);
  check("std-full: banner confirms connection", bannerText(env).includes("Wallet connected"));

  // Fee payment routes through signAndSendTransaction.
  const web3Calls = [];
  env.sandbox.solanaWeb3 = makeFakeWeb3(web3Calls);
  const sig = await read(
    env,
    `sendFeeTransaction({ provider: getProvider(), merchant: "${MERCHANT}", lamports: 10000, memo: "job-1" })`,
  );
  check("std-full: signAndSendTransaction used once", a.calls.signAndSend.length === 1);
  check("std-full: signTransaction not used when signAndSend exists", a.calls.signTransaction.length === 0);
  check("std-full: serialized tx bytes handed to the wallet", a.calls.signAndSend[0]?.transaction instanceof Uint8Array);
  check("std-full: signature is base58 of the returned bytes", sig === ZERO_SIG_B58);
  check("std-full: no extra connect during payment", nonSilentConnects(a.calls) === 1);

  // base58 encoder vectors (the signature path depends on it).
  check("base58: 32 zero bytes", read(env, "base58Encode(new Uint8Array(32))") === ZERO_SIG_B58);
  check("base58: leading zeros + 1", read(env, "base58Encode(new Uint8Array([0, 0, 1]))") === "112");
}

async function scenarioStandardMinimal() {
  const env = makeEnv();
  const addr = "StdMinimalFake1111111111111111111111111111111";
  const w = makeStandardWallet({ name: "Glow", address: addr, features: ["signTransaction"] });
  installStandardWallet(env, w.wallet);
  loadPage(env);
  await sleep(300);

  check("std-min: wallet discovered", read(env, "solanaWallets().length") === 1);
  await read(env, "connectWallet()");
  check("std-min: exactly one connect per user action", nonSilentConnects(w.calls) === 1);
  check("std-min: state.wallet is the account address", read(env, "state.wallet") === addr);
  check(
    "std-min: adapter does not advertise a missing signAndSendTransaction",
    read(env, "typeof getProvider().signAndSendTransaction") === "undefined",
  );

  const web3Calls = [];
  env.sandbox.solanaWeb3 = makeFakeWeb3(web3Calls);
  const sig = await read(
    env,
    `sendFeeTransaction({ provider: getProvider(), merchant: "${MERCHANT}", lamports: 10000, memo: "job-2" })`,
  );
  check("std-min: signTransaction used for payment", w.calls.signTransaction.length === 1);
  check("std-min: signed bytes sent via sendRawTransaction", web3Calls.length === 1 && web3Calls[0].method === "sendRawTransaction");
  check("std-min: sendRawTransaction received the signed bytes", web3Calls[0]?.bytes?.[0] === 7);
  check("std-min: returned signature is the broadcast signature", sig === RAW_SIG);
}

async function scenarioStandardErrors() {
  const cases = [
    { label: "4001", err: Object.assign(new Error("User rejected the request."), { code: 4001 }) },
    { label: "-32603", err: Object.assign(new Error("Unexpected error"), { code: -32603 }) },
    {
      label: "4100",
      err: Object.assign(new Error("The requested account and/or method has not been authorized by the user."), { code: 4100 }),
    },
  ];
  for (const { label, err } of cases) {
    const env = makeEnv();
    const w = makeStandardWallet({
      name: "Phantom",
      address: "StdRejectFake11111111111111111111111111111111",
      connectImpl: (opts) => {
        if (opts?.silent) return { accounts: [] };
        throw err;
      },
    });
    installStandardWallet(env, w.wallet);
    loadPage(env);
    await sleep(300);
    await read(env, "connectWallet()");
    const banner = bannerText(env);
    check(`std-err ${label}: wallet message surfaced verbatim`, banner.includes(err.message));
    check(`std-err ${label}: error code surfaced`, banner.includes(`[code ${err.code}]`));
    check(`std-err ${label}: wallet name surfaced`, banner.includes("Phantom"));
    check(
      `std-err ${label}: no canned guidance appended`,
      GUIDANCE.every((g) => !banner.includes(g)),
    );
    check(`std-err ${label}: wallet stays disconnected`, read(env, "state.wallet") === null);
    check(`std-err ${label}: exactly one connect attempt (no retry)`, nonSilentConnects(w.calls) === 1);
  }
}

async function scenarioLegacyPhantom() {
  // Pre-authorized: silent trusted reconnect on load restores the session.
  {
    const env = makeEnv();
    const addr = "LegacyPhantomFake1111111111111111111111111111";
    const p = makeLegacyProvider({ flags: { isPhantom: true }, address: addr, signAndSend: true });
    env.sandbox.phantom = { solana: p.provider };
    loadPage(env);
    await sleep(300);
    check("legacy-phantom: one silent trusted connect on load", p.calls.connect.length === 1 && p.calls.connect[0][0]?.onlyIfTrusted === true);
    check("legacy-phantom: silent reconnect restores state.wallet (base58)", read(env, "state.wallet") === addr);

    const web3Calls = [];
    env.sandbox.solanaWeb3 = makeFakeWeb3(web3Calls);
    const sig = await read(
      env,
      `sendFeeTransaction({ provider: getProvider(), merchant: "${MERCHANT}", lamports: 10000, memo: "job-3" })`,
    );
    check("legacy-phantom: payment uses signAndSendTransaction", p.calls.signAndSend.length === 1);
    check("legacy-phantom: payment signature returned", sig === "LegacySignAndSendSig1111111111111111111111111");
    check("legacy-phantom: no extra connect during payment", p.calls.connect.length === 1);
  }
  // Not pre-authorized: the failed silent attempt is swallowed silently,
  // and the explicit user connect still works with exactly one call.
  {
    const env = makeEnv();
    const addr = "LegacyPhantomFake2222222222222222222222222222";
    const p = makeLegacyProvider({ flags: { isPhantom: true }, address: addr, trusted: false, signAndSend: true });
    env.sandbox.phantom = { solana: p.provider };
    loadPage(env);
    await sleep(300);
    check("legacy-phantom-untrusted: silent attempt made once", p.calls.connect.length === 1);
    check("legacy-phantom-untrusted: wallet stays disconnected", read(env, "state.wallet") === null);
    check(
      "legacy-phantom-untrusted: silent failure shows no wallet error",
      !bannerText(env).includes("User rejected") && !bannerText(env).includes("Wallet connect failed"),
    );
    await read(env, "connectWallet()");
    check(
      "legacy-phantom-untrusted: user connect is exactly one more call with onlyIfTrusted:false",
      p.calls.connect.length === 2 && p.calls.connect[1][0]?.onlyIfTrusted === false,
    );
    // The fake stays untrusted for onlyIfTrusted, but the explicit
    // connect (onlyIfTrusted:false) succeeds by construction.
    check("legacy-phantom-untrusted: state.wallet set after explicit connect", read(env, "state.wallet") === addr);
  }
}

async function scenarioLegacyBackpack() {
  const env = makeEnv();
  const addr = "LegacyBackpackFake111111111111111111111111111";
  // Backpack legacy: no reliable isConnected/publicKey before connect,
  // and signTransaction only (no signAndSendTransaction).
  const b = makeLegacyProvider({
    flags: { isBackpack: true },
    address: addr,
    signTransaction: true,
    exposeState: false,
  });
  delete b.provider.isConnected;
  env.sandbox.backpack = b.provider;
  loadPage(env);
  await sleep(300);
  check(
    "legacy-backpack: silent trusted reconnect attempted despite missing isConnected/publicKey",
    b.calls.connect.length === 1 && b.calls.connect[0][0]?.onlyIfTrusted === true,
  );
  check("legacy-backpack: state.wallet restored from silent reconnect", read(env, "state.wallet") === addr);

  const web3Calls = [];
  env.sandbox.solanaWeb3 = makeFakeWeb3(web3Calls);
  const sig = await read(
    env,
    `sendFeeTransaction({ provider: getProvider(), merchant: "${MERCHANT}", lamports: 10000, memo: "job-4" })`,
  );
  check("legacy-backpack: payment falls back to signTransaction", b.calls.signTransaction.length === 1);
  check("legacy-backpack: signed bytes broadcast via sendRawTransaction", web3Calls.length === 1);
  check("legacy-backpack: returned signature is the broadcast signature", sig === RAW_SIG);
}

async function scenarioLegacySolflare() {
  const env = makeEnv();
  const addr = "LegacySolflareFake111111111111111111111111111";
  const s = makeLegacyProvider({ flags: { isSolflare: true }, address: addr, signAndSend: true });
  env.sandbox.solflare = s.provider;
  loadPage(env);
  await sleep(300);
  check("legacy-solflare: no silent connect attempted (no isPhantom/isBackpack flag)", s.calls.connect.length === 0);
  check("legacy-solflare: wallet unset before user action", read(env, "state.wallet") === null);
  await read(env, "connectWallet()");
  check(
    "legacy-solflare: user connect is exactly one call with onlyIfTrusted:false",
    s.calls.connect.length === 1 && s.calls.connect[0][0]?.onlyIfTrusted === false,
  );
  check("legacy-solflare: state.wallet is the base58 address", read(env, "state.wallet") === addr);
  const web3Calls = [];
  env.sandbox.solanaWeb3 = makeFakeWeb3(web3Calls);
  const sig = await read(
    env,
    `sendFeeTransaction({ provider: getProvider(), merchant: "${MERCHANT}", lamports: 10000, memo: "job-5" })`,
  );
  check("legacy-solflare: payment uses signAndSendTransaction", s.calls.signAndSend.length === 1);
  check("legacy-solflare: payment signature returned", sig === "LegacySignAndSendSig1111111111111111111111111");
}

async function scenarioNoWallet() {
  const env = makeEnv();
  loadPage(env);
  await sleep(2800); // detectWallet's provider wait expires
  await read(env, "connectWallet()");
  const banner = bannerText(env);
  check("no-wallet: banner says no wallet detected", banner.includes("No Solana wallet detected in this browser"));
  check("no-wallet: banner names the in-app browser path", banner.includes("in-app browser"));
  check(
    "no-wallet: banner names Phantom, Backpack, and Solflare apps",
    banner.includes("Phantom") && banner.includes("Backpack") && banner.includes("Solflare"),
  );
  check("no-wallet: no install-and-refresh guidance", !banner.includes("refresh this page") && !banner.includes("Install Phantom"));
  check("no-wallet: wallet stays unset", read(env, "state.wallet") === null);
}

// ---------------------------------------------------------------------
const scenarios = [
  scenarioStandardFull,
  scenarioStandardMinimal,
  scenarioStandardErrors,
  scenarioLegacyPhantom,
  scenarioLegacyBackpack,
  scenarioLegacySolflare,
  scenarioNoWallet,
];
for (const run of scenarios) {
  try {
    await run();
  } catch (err) {
    failures.push(`${run.name} threw: ${err?.stack || err}`);
  }
}

const total = passed + failures.length;
if (failures.length) {
  console.error(`FAIL ${passed}/${total} assertions passed`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`PASS ${passed}/${total} assertions (publish wallet harness)`);
