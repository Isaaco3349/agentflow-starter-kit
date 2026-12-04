# Build plan

## Phase 0 — Verify the scaffold
- Install dependencies.
- Run typecheck and tests.
- Run both applications.
- Fix any starter issues before adding features.

## Phase 1 — Strengthen the shared core
- Add persistent snapshot repository interface.
- Add validation for payloads and policies.
- Add tests for daily cap, allowlist, blocked capabilities, invalid transitions, and duplicate execution.
- Ensure a denied request cannot be approved or executed.

## Phase 2 — Improve application completeness
- Add a proper policy editor in AgentPay.
- Add agent permission editing in AgentOps.
- Add filters for request status.
- Add detailed request drawers or pages.
- Add empty, loading, error, and success states.

## Phase 3 — Evidence and deployment
- Capture Kiro specs, steering, and hook runs.
- Deploy each app independently.
- Test public URLs in a private browser window.
- Record a single continuous end-to-end demo under three minutes.
- Complete Devpost text and verify all official rules.

## Priority rule
Do not add an external LLM, blockchain, wallet, or payment integration until both demo applications and the shared workflow are reliable. A dependable, honest demo is stronger than an unfinished integration.
