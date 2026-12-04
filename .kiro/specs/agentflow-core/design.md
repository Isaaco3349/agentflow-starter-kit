# AgentFlow Core Design

## Design goals
A small TypeScript package with no UI or provider dependency. Apps supply persistence and execution adapters.

## Main modules
- `types.ts`: requests, policies, states, decisions, and audit events.
- `policy-engine.ts`: pure policy evaluation.
- `workflow-engine.ts`: validated state transitions.
- `audit.ts`: event construction and ordering.
- `adapters.ts`: interfaces for persistence and execution.

## Request lifecycle
`draft -> pending_approval -> approved -> executed`
Alternative terminal states: `denied`, `rejected`, `failed`.

## Safety boundaries
The demo implementation is client-side and not a security boundary. Real enforcement must move to a trusted server. A request ID is used to prevent repeated execution in the in-memory workflow instance; production needs database-level idempotency.

## Testing
Test policy boundary conditions, invalid transitions, rejection, execution guard, duplicate execution, and audit ordering.
