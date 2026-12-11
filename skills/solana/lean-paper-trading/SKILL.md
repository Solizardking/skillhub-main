---
name: lean-paper-trading
description: Evaluate paper-trading plans against formal safety obligations without live orders.
---

# lean-paper-trading

Status: research workflow; this skill is not itself formally verified or anchored.

Use simulated trades only. Specify integer-unit caps, exposure, fees, minimum output and freshness conditions. Require trusted inputs for any claim about chain state; the Lean client research backend cannot yet authenticate account inclusion. Record simulated or denied outcomes only. Never sign, submit, pay or enable live trades.

## Evidence references

- [OpenClawd Agent Kit](https://github.com/Solizardking/OpenClawd-agent-kit)
- [Son of Anton](https://github.com/Solizardking/aristotle-agent)
- [Lean Solana Client](https://github.com/Solizardking/lean-solana-client)
- [Solana Clawd on-chain receipt candidate](https://github.com/Solizardking/solana-clawd/pull/71)
