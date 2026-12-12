# Reviewed proof job handoff

The private quarantine service is not the prover. An operator reviews a submission, approves a precise specification and claim set, identifies an executable artifact by its digest, and signs a separate review receipt with a reviewer key explicitly trusted for specification review.

The reviewed-job module reads the exact quarantined bytes, checks the reviewer signature and specification/claim hashes, and creates a durable content-addressed job descriptor. The descriptor contains only digests and pending states. It is not a proof, not an execution authorization, and not a certified skill. Trust must come from an operator-controlled policy, never from a submission. Do not expose this module as an anonymous HTTP endpoint.

The existing LEAN proof worker is a fixed-fixture worker, not a general reviewed job consumer. A subsequent private worker must resolve approved artifacts by digest, verify the actual executable and selected theorem statements, run independently isolated kernel checking, and publish scoped evidence only after independent validation. The job descriptor does not itself verify the executable bytes or implement that worker. No reviewer trust key has been enrolled by this change.

Dockerfile.verify checks the eight admission-model lemmas and nine JavaScript regression tests in a separate build. This establishes the abstract admission conjunction and tested handoff behavior, not end-to-end runtime correspondence. No public upload configuration or admission gate changes.
