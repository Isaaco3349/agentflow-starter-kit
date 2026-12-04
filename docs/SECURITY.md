# Security model and limitations

AgentFlow demonstrates security-oriented workflow patterns; it is not a production security product.

## Implemented demo safeguards
- Typed request payloads.
- Explicit policy decisions with reasons.
- Approval state transitions.
- Execution allowed only after approval.
- Duplicate execution guard within the in-memory engine instance.
- Audit events for request and execution lifecycle.
- Simulated adapters only.

## Important limitations
- Browser local storage can be modified by the user and is not a trusted database.
- The demo has no real authentication, authorization server, or tenant isolation.
- The client is not a secure enforcement boundary.
- The demo audit trail is not cryptographically tamper-evident.
- No real funds or external tools are connected.

## Production hardening roadmap
1. Move policy evaluation and state transitions to a trusted backend.
2. Authenticate users and bind approvals to verified identities.
3. Store state in a transactional database.
4. Enforce idempotency with database constraints and unique operation keys.
5. Add rate limits, structured logs, alerting, and secret management.
6. Add threat modeling, dependency scanning, and independent security review.
7. Use a signed or append-only audit design if tamper evidence is required.
