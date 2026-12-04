# Security steering

- Treat all browser input and local storage data as untrusted.
- Never put secrets in source code or frontend environment variables.
- Never claim client-side checks provide production authorization.
- Never execute a request unless its state is approved and policy permits execution.
- Reject duplicate execution attempts in the core workflow.
- Record actor, timestamp, request ID, action, and outcome in audit events.
- Keep the demo adapters simulated and visibly labelled.
- For production, require server-side authorization, durable transactional storage, idempotency, rate limits, monitoring, and an independent security review.
