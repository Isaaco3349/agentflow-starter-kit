# Architecture steering

- Use TypeScript with strict mode.
- Keep `packages/core` framework-independent.
- Keep AgentPay and AgentOps in separate application folders.
- Both apps must consume shared workflow primitives from `@agentflow/core`.
- Do not duplicate policy evaluation, approval transitions, or audit event creation in app components.
- Define external integrations behind adapters.
- Use browser local storage only as a demo persistence adapter; do not describe it as secure or production-grade storage.
- Avoid adding backend infrastructure unless a concrete requirement needs it.
