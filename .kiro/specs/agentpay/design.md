# AgentPay Design

AgentPay is a React/Vite application consuming `@agentflow/core`.

## Screens
- Overview: total requested, pending approvals, executed demo payments.
- New request: recipient, amount, purpose.
- Approval queue: pending requests with policy explanation.
- Activity: chronological request and audit history.
- Policy panel: per-transaction cap, daily cap, allowlist.

## Data
Use deterministic demo seed data and browser local storage. Provide a reset-demo action. Do not store real credentials.

## Execution
Use a `SimulatedPaymentAdapter` that returns a clearly labelled demo receipt. It must not call an external payment provider.
