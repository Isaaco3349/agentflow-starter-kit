# AgentFlow

A TypeScript control plane for human-governed agent workflows — built for the Kiroween Skeleton Crew hackathon.

---

## The problem

AI agents that can pay vendors, trigger external services, or modify data need explicit constraints. Without controls, every agent action is implicitly trusted. That is a poor default for anything that touches money, sensitive data, or irreversible operations.

AgentFlow defines the missing layer: a typed request pipeline with configurable policies, mandatory human approval for sensitive actions, execution guards, and a chronological audit trail.

---

## Two applications, one shared engine

AgentFlow is a monorepo. A single shared package — `@agentflow/core` — provides the entire workflow engine, policy evaluation, execution adapters, and audit event system. Two separate React applications consume it without duplicating any authorization, approval, or audit logic.

```
Agent submits request
        │
        ▼
  Policy evaluation  ──► DENY ──► status: denied
        │
        ▼
  Approval required? ──► YES ──► pending_approval ──► Human approves ──► approved ──► Execute
        │                                          └──► Human rejects ──► rejected
        │
        NO (allow)
        │
        ▼
     approved ──► Execute ──► executed / failed
```

---

## Applications

### AgentPay — Payment governance (port 5173)

Demonstrates policy-controlled payment requests.

**What it does:**
- Configure per-transaction caps, daily spending limits, approval thresholds, and recipient allowlists.
- An agent submits a payment with a recipient email, amount (USD), and purpose.
- The policy engine evaluates the request and returns a decision with a human-readable reason.
- Requests above the approval threshold route to a human approval queue.
- Approved requests execute through the simulated payment adapter.
- A live decision badge updates as the user edits the form, showing the outcome before submission.

**Tabs:** Overview · Policy · Audit

**Default policy:**
| Rule | Value |
|---|---|
| Per-transaction cap | $500 |
| Daily cap | $1,000 |
| Approval threshold | $100 |
| Allowlisted recipients | `studio@example.test`, `cloud@example.test`, `design@example.test` |

**Demo workflow:**

1. Open AgentPay at `http://localhost:5173`.
2. The form pre-fills with `studio@example.test`, `$240`, `Monthly design services`.
3. The live badge shows "Will go to approval queue" (amount exceeds the $100 threshold).
4. Submit — the request appears in the approval queue.
5. Click **Approve** — it moves to `approved`.
6. Click **Execute demo** — it runs through `SimulatedPaymentAdapter` and shows a receipt. No funds move.
7. Open the **Audit** tab — every transition is listed chronologically.
8. Open **Policy** to change the thresholds or allowlist; resubmit to see different outcomes.

---

### AgentOps — Task delegation (port 5174)

Demonstrates permissioned task delegation and monitoring.

**What it does:**
- Configure allowed, approval-required, and blocked capabilities per policy.
- Delegate tasks to three named demo agents (Research, Operations, Assistant) with a capability and risk level.
- High-risk tasks (`risk: "high"`) and approval-required capabilities always route to human review.
- Blocked capabilities are denied immediately at policy evaluation.
- Approved tasks execute through the simulated task adapter.

**Tabs:** Overview · Tasks · Agents · Permissions · Audit

**Default capabilities:**

| Capability | Class |
|---|---|
| `research` | Allowed |
| `summarize` | Allowed |
| `draft_report` | Requires approval |
| `organize` | Requires approval |
| `send_external_message` | Blocked |
| `delete_data` | Blocked |
| `move_funds` | Blocked |

**Demo workflow:**

1. Open AgentOps at `http://localhost:5174`.
2. The form pre-fills: title "Prepare ecosystem research brief", capability `draft_report`, risk Medium.
3. The live badge shows "Will go to approval queue" (`draft_report` requires approval).
4. Submit — the task appears in the approval queue.
5. Click **Approve** — it moves to `approved`.
6. Click **Run demo** — it runs through `SimulatedTaskAdapter`. No external action occurs.
7. Try submitting with capability `send_external_message` — it is denied immediately.
8. Open **Permissions** to reclassify a capability; the change applies to future delegations.
9. Open **Agents** to see each agent's default capabilities and task history.

---

## Technology stack

| Layer | Technology | Version |
|---|---|---|
| Language | TypeScript (strict) | ^5.7.2 |
| UI framework | React | ^18.3.1 |
| Build tool | Vite | ^6.0.1 |
| Icons | lucide-react | ^0.468.0 |
| Test runner | Vitest | ^2.1.8 |
| Package management | npm workspaces | — |
| Module resolution | Vite resolves `@agentflow/core` TypeScript source directly | — |
| Persistence | Browser `localStorage` (demo only) | — |

Versions are from `package.json` files at the time of writing. Run `npm install` to get the installed versions.

---

## Repository structure

```
agentflow/
├── packages/
│   └── core/                    # @agentflow/core — shared workflow engine
│       └── src/
│           ├── types.ts          # All shared TypeScript types
│           ├── policy-engine.ts  # Pure policy evaluation functions (no side effects)
│           ├── workflow-engine.ts # WorkflowEngine class — state machine, audit recording
│           ├── audit.ts          # createAuditEvent(), sortEventsChronologically()
│           ├── adapters.ts       # SimulatedPaymentAdapter, SimulatedTaskAdapter
│           └── index.ts          # Re-exports all core public API
├── apps/
│   ├── agentpay/                # Payment governance app (port 5173)
│   │   └── src/
│   │       ├── App.tsx
│   │       ├── main.tsx
│   │       └── style.css
│   └── agentops/                # Task delegation app (port 5174)
│       └── src/
│           ├── App.tsx
│           ├── main.tsx
│           └── style.css
├── tests/
│   └── workflow-engine.test.ts   # 68 unit tests for core
├── docs/
│   ├── ARCHITECTURE.md
│   ├── AGENTS.md
│   └── SECURITY.md
└── .kiro/
    ├── specs/                    # Feature requirements, design and task specs
    ├── steering/                 # Architecture, coding-standards, product, security guidelines
    └── hooks/                    # Kiro automation hooks (typecheck on save, test after task)
```

---

## Installation and setup

Requires Node.js 18+ and npm 9+.

```bash
cd agentflow
npm install
```

---

## Development

**Start AgentPay (port 5173):**

```bash
npm run dev:pay
```

**Start AgentOps (port 5174):**

```bash
npm run dev:ops
```

**Type-check all packages:**

```bash
npm run typecheck
```

**Run tests:**

```bash
npm test
```

**Production build (both apps):**

```bash
npm run build
```

**Run all checks (typecheck + tests + build):**

```bash
npm run check
```

**Watch mode for tests:**

```bash
npm run test:watch
```

---

## Testing

All 68 tests are in `tests/workflow-engine.test.ts` and run against `packages/core/src` directly via Vitest.

**Test coverage areas:**

| Area | Tests |
|---|---|
| `evaluatePaymentPolicy` | Per-transaction cap, daily cap, allowlist, approval threshold, blank recipient, zero/negative amounts, reasons present |
| `evaluateTaskPolicy` | Blocked capability, unknown capability, approval-required capability, high-risk override, blank title/description |
| Payment workflow | All six statuses, approval/rejection guards, execution guards, duplicate execution prevention, actor and reason fields, audit trail |
| Task workflow | Same coverage for the task domain |
| Audit events | All event types, chronological order, required fields, cross-payload separation |
| Snapshot and restore | Round-trip fidelity, duplicate execution prevention after restore |
| AgentOps blocked capabilities | All three blocked capabilities denied at policy, denied/rejected requests blocked from approval and execution, audit records denial, full end-to-end lifecycle |
| AgentOps Tasks tab consistency | Approval queue membership, monitor table state, snapshot consistency across reads, simulation boundary verification |

---

## Security and control model

> **Demo implementation.** Policy enforcement runs in the browser. It is not a production security boundary.

Controls enforced by the core engine within the demo:

| Control | Mechanism |
|---|---|
| Per-transaction cap | `evaluatePaymentPolicy` denies any amount above the configured cap |
| Daily spending limit | Running total of `pending_approval`, `approved`, and `executed` requests is compared against the daily cap |
| Recipient allowlist | If the allowlist is non-empty, any recipient not on it is denied |
| Approval threshold | Payments above the threshold set `status: "pending_approval"` |
| Blocked capabilities | `evaluateTaskPolicy` denies any capability on the blocked list immediately |
| Approval-required capabilities | Named capabilities always set `status: "pending_approval"` |
| High-risk override | Any task with `risk: "high"` sets `status: "pending_approval"` regardless of capability class |
| Execution guard | `WorkflowEngine.execute` throws unless `request.status === "approved"` |
| Duplicate execution | A `Set<string>` of executed request IDs prevents a second `execute` call on the same ID |

For production requirements, see [`docs/SECURITY.md`](docs/SECURITY.md).

---

## Simulation boundary

**AgentFlow operates entirely in simulation mode. No real-world action is performed.**

- `SimulatedPaymentAdapter` returns a receipt prefixed with `SIMULATED:`. No funds are transferred and no payment provider is contacted.
- `SimulatedTaskAdapter` returns a completion summary prefixed with `SIMULATED:`. No external tools are called.
- All state is in browser `localStorage`. Clear it with the **Reset demo data** button in either app.
- No real credentials, payment details, API keys, or personal data are required or stored.

---

## Known limitations

| Limitation | Note |
|---|---|
| Client-side only | Policy evaluation, state management, and audit events run in the browser. No server exists. |
| No authentication | The owner identity (`Isaac · Owner`) is hardcoded. |
| `localStorage` persistence | Data survives page reloads but is scoped to the current browser and origin. |
| No real execution | Adapters are simulated. Real adapters would require a trusted server-side implementation. |
| In-memory idempotency | Duplicate execution is prevented within a session but not across sessions or devices. |
| Currency | Only USD is supported in the payment payload type. |
| Shared policy | All agents in AgentOps share one `TaskPolicy`. Per-agent capability profiles are not implemented. |

---

## Built with Kiro

This project was developed using [Kiro](https://kiro.dev) — an AI-powered IDE. The `.kiro/` directory contains the specs, steering documents, and automation hooks used throughout development.

- `.kiro/specs/` — feature requirements and task breakdowns for AgentFlow core, AgentPay, and AgentOps.
- `.kiro/steering/` — architecture, coding standards, product principles, and security guidelines that shaped every implementation decision.
- `.kiro/hooks/` — automation: `typecheck-on-save.json` runs the TypeScript compiler on every file save; `test-after-task.json` runs the test suite after each completed task.

---

## License

MIT — see [`LICENSE`](LICENSE).
