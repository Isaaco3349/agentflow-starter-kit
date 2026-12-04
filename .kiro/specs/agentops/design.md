# AgentOps Design

AgentOps is a separate React/Vite application consuming the same `@agentflow/core` package.

## Screens
- Overview: active agents, tasks awaiting review, completed demo tasks.
- Task inbox: submitted tasks and their current states.
- Approval queue: review sensitive tasks.
- Agent permissions: capabilities allowed for each demo agent.
- Activity: chronological audit events.

## Execution
Use a `SimulatedTaskAdapter`. It returns a deterministic completion summary and does not call external tools or perform real-world actions.

## Reuse proof
The app must import the shared request, policy, approval, execution, and audit APIs. Do not reimplement these concepts inside the UI.
