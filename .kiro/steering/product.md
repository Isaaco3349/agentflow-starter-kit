# Product steering

AgentFlow is a reusable foundation for human-governed agent workflows.

## Product principles
- Make agent actions visible, bounded, reviewable, and reversible where possible.
- Human approval is an explicit state transition, not a decorative UI button.
- Never imply that a simulated payment or task has executed externally.
- Keep the shared workflow engine independent from application-specific UI.
- Prefer a small, complete, demonstrable feature over a broad unfinished feature.

## Applications
- AgentPay: demonstrates policy-controlled payment requests.
- AgentOps: demonstrates permissioned task delegation and monitoring.

## Demo constraints
- Use deterministic sample data.
- Clearly label simulated execution.
- Never request or store real payment credentials, wallet seed phrases, API secrets, or banking data.
