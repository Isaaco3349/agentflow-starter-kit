# Under-three-minute demo script

Target runtime: 2 minutes 40 seconds. Record the real application, not slides alone.

## 0:00–0:20 — Problem
"AI agents can request actions quickly, but users need clear boundaries, approval for sensitive work, and an understandable record of what happened. AgentFlow is a reusable workflow foundation for that."

## 0:20–0:55 — Show the shared foundation
"Both applications use the same typed request model, policy evaluation, approval state machine, execution adapter interface, and audit event model."

Show the repository's `packages/core` and the two app folders.

## 0:55–1:35 — AgentPay
Submit a payment under the configured approval threshold and show the policy decision. Submit a request above the approval threshold, approve it, and run the simulated execution. Point out the explicit simulation label and audit history.

## 1:35–2:15 — AgentOps
Submit a task requiring approval. Show the task in the approval queue, approve it, and run the simulated task. Show that a blocked capability is denied.

## 2:15–2:40 — Kiro and close
Show `.kiro/steering`, `.kiro/specs`, and `.kiro/hooks`. Explain how specs structured implementation, steering preserved constraints, and hooks automated checks.

Close: "One foundation, two distinct applications, and a reusable way to keep agent workflows under human control."
