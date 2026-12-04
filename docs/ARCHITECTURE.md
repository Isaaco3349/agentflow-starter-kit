# AgentFlow Architecture

## Overview

AgentFlow is an npm workspace monorepo with one shared core package (`@agentflow/core`) and two React applications. All policy evaluation, state transitions, execution guards, duplicate-execution prevention, and audit event generation live exclusively in the core package. Neither application reimplements these concerns.

---

## Package structure

```
agentflow/
├── packages/core/          # @agentflow/core
│   └── src/
│       ├── types.ts         # All shared TypeScript types
│       ├── policy-engine.ts # Pure evaluation functions — no side effects
│       ├── workflow-engine.ts # WorkflowEngine class — state machine, audit recording
│       ├── audit.ts         # createAuditEvent(), sortEventsChronologically()
│       ├── adapters.ts      # SimulatedPaymentAdapter, SimulatedTaskAdapter
│       └── index.ts         # Re-exports all public API
├── apps/agentpay/           # Payment governance app (React + Vite, port 5173)
│   └── src/
│       ├── App.tsx          # All UI and app logic
│       ├── main.tsx
│       └── style.css
└── apps/agentops/           # Task delegation app (React + Vite, port 5174)
    └── src/
        ├── App.tsx
        ├── main.tsx
        └── style.css
```

`@agentflow/core` is linked as an npm workspace dependency. Both apps declare `"@agentflow/core": "*"` in their `package.json`. Vite resolves the workspace package directly to its TypeScript source via the `exports` field (`"./src/index.ts"`), so no separate compile step is needed for the core package.

---

## Core modules

### `types.ts` — All shared types

**Request types:**

```typescript
type RequestStatus =
  | "pending_approval" | "approved" | "denied"
  | "rejected" | "executed" | "failed";

type PaymentPayload = {
  kind: "payment";
  recipient: string;
  amount: number;
  currency: "USD";
  purpose: string;
};

type TaskPayload = {
  kind: "task";
  title: string;
  description: string;
  agent: string;
  capability: string;
  risk: "low" | "medium" | "high";
};

type WorkflowPayload = PaymentPayload | TaskPayload;  // discriminated union

type WorkflowRequest = {
  id: string;
  payload: WorkflowPayload;
  status: RequestStatus;
  createdAt: string;    // ISO 8601
  updatedAt: string;    // ISO 8601
  createdBy: string;
  decisionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  executionResult?: string;
};
```

**Policy types:**

```typescript
type PaymentPolicy = {
  perTransactionCap: number;
  dailyCap: number;
  spentToday: number;      // caller-managed running total
  allowlist: string[];     // empty = no restriction
  requireApprovalAbove: number;
};

type TaskPolicy = {
  allowedCapabilities: string[];
  approvalRequiredCapabilities: string[];
  blockedCapabilities: string[];
};
```

**Decision, event and adapter types:**

```typescript
type PolicyDecision = { outcome: "allow" | "approval_required" | "deny"; reason: string; };

type AuditEvent = {
  id: string;
  requestId: string;
  type: "request_created" | "policy_allowed" | "approval_requested" | "approved"
      | "rejected" | "denied" | "execution_started" | "execution_succeeded" | "execution_failed";
  actor: string;
  timestamp: string;   // ISO 8601
  summary: string;
};

type ExecutionAdapter = {
  execute(request: WorkflowRequest): Promise<{ ok: boolean; message: string }>;
};

type WorkflowSnapshot = { requests: WorkflowRequest[]; events: AuditEvent[]; };
```

---

### `policy-engine.ts` — Pure evaluation

Two pure functions — no mutation, no side effects, no async:

**`evaluatePaymentPolicy(payment, policy): PolicyDecision`**

Checks in order:
1. Blank recipient → deny
2. Amount ≤ 0 or non-finite → deny
3. Amount > `perTransactionCap` → deny
4. `spentToday + amount > dailyCap` → deny
5. `allowlist.length > 0` and recipient not in allowlist → deny
6. Amount > `requireApprovalAbove` → approval_required
7. Otherwise → allow

**`evaluateTaskPolicy(task, policy): PolicyDecision`**

Checks in order:
1. Blank title or description → deny
2. Capability in `blockedCapabilities` → deny
3. Capability not in `allowedCapabilities` → deny
4. `task.risk === "high"` or capability in `approvalRequiredCapabilities` → approval_required
5. Otherwise → allow

Both return a `PolicyDecision` with an `outcome` and a human-readable `reason`.

---

### `workflow-engine.ts` — State machine

`WorkflowEngine` is a stateful class. Its internal state is:
- `requests: Map<string, WorkflowRequest>` — keyed by request ID
- `events: AuditEvent[]` — append-only
- `executed: Set<string>` — IDs of requests that have been executed or failed

The constructor accepts an optional `actor` string (default `"demo-owner"`) used as the reviewer identity in `approve()` and `reject()`.

**Public API:**

| Method | Precondition | Status transition | Audit events |
|---|---|---|---|
| `createRequest(payload, policy, actor?)` | None | `denied`, `pending_approval`, or `approved` | `request_created` + policy event |
| `approve(id, actor?)` | `status === "pending_approval"` | → `approved` | `approved` |
| `reject(id, actor?)` | `status === "pending_approval"` | → `rejected` | `rejected` |
| `execute(id, adapter, actor?)` | `status === "approved"` and ID not in `executed` Set | → `executed` or `failed` | `execution_started` + `execution_succeeded` / `execution_failed` |
| `getRequest(id)` | — | No change | None |
| `getSnapshot()` | — | No change | None |
| `restore(snapshot)` | — | Repopulates all state | None |

**Error behaviour:**
- `approve` or `reject` on a non-`pending_approval` request → throws.
- `execute` on a non-`approved` request → throws `"Only approved requests can be executed."`.
- `execute` on an already-executed ID → throws `"This request has already been executed."`.
- `getRequest` with an unknown ID → throws `"Request <id> was not found."`.

**`restore(snapshot)`** rebuilds the `executed` Set by scanning for requests with status `"executed"` or `"failed"`, preserving the duplicate-execution guard across page reloads.

**IDs** are generated with `crypto.randomUUID()` where available, falling back to `Date.now() + Math.random()`. Request IDs are prefixed `req_`, audit event IDs are prefixed `evt_`.

---

### `audit.ts` — Event construction

```typescript
createAuditEvent(requestId, type, actor, summary): AuditEvent
sortEventsChronologically(events): AuditEvent[]
```

`createAuditEvent` builds a complete `AuditEvent` with a generated UUID. `sortEventsChronologically` returns a sorted copy ordered by `timestamp` (ISO 8601 string comparison). Events are never mutated after creation.

---

### `adapters.ts` — Simulated execution

Both adapters implement `ExecutionAdapter`:

- **`SimulatedPaymentAdapter`** — checks `payload.kind === "payment"`, returns `{ ok: true, message: "SIMULATED: $<amount> payment to <recipient> marked complete. No funds moved." }`.
- **`SimulatedTaskAdapter`** — checks `payload.kind === "task"`, returns `{ ok: true, message: "SIMULATED: \"<title>\" completed by <agent>. No external action was performed." }`.

If the wrong adapter receives the wrong payload kind, it returns `{ ok: false, message: "<adapter> received a non-<kind> request." }`.

---

## Workflow lifecycle

```mermaid
flowchart TD
    A([Agent submits request]) --> B[WorkflowEngine.createRequest]
    B --> C{Policy evaluation}
    C -->|deny| D[status: denied]
    C -->|approval_required| E[status: pending_approval]
    C -->|allow| F[status: approved]
    E --> G{Human decision}
    G -->|approve| F
    G -->|reject| H[status: rejected]
    F --> I[WorkflowEngine.execute]
    I --> J{Adapter result}
    J -->|ok: true| K[status: executed]
    J -->|ok: false or throws| L[status: failed]
    D --> M([Terminal])
    H --> M
```

`denied` and `rejected` are terminal: the execution guard blocks any `execute` call on them. `failed` is also tracked in the `executed` Set, so a failed request cannot be retried without creating a new request.

---

## Audit event sequence

For a full approve-then-execute lifecycle, the event log contains:

```
request_created      ← actor: the submitting agent
approval_requested   ← actor: policy-engine        (or policy_allowed / denied)
approved             ← actor: the reviewing human
execution_started    ← actor: demo-executor
execution_succeeded  ← actor: demo-executor         (or execution_failed)
```

`getSnapshot()` returns events sorted ascending by `timestamp` via `sortEventsChronologically`. The AgentPay audit timeline renders them in reverse (newest first) in the UI.

---

## How AgentPay and AgentOps consume the shared engine

Both applications follow the same pattern:

1. Import `WorkflowEngine`, the relevant policy function, the simulated adapter, and types from `@agentflow/core`.
2. Instantiate `WorkflowEngine` once at module level, outside the React component tree.
3. On startup, attempt `engine.restore(JSON.parse(localStorage.getItem(STORAGE_KEY)))`.
4. Call `engine.createRequest()`, `engine.approve()`, `engine.reject()`, and `engine.execute()` from React event handlers.
5. After every mutation: `localStorage.setItem(STORAGE_KEY, JSON.stringify(engine.getSnapshot()))` and increment a `useState` counter to force a re-render.
6. Drive all UI state from `engine.getSnapshot()` — no request or event data lives in React state.

The two applications differ only in:
- Payload type (`PaymentPayload` vs `TaskPayload`)
- Policy type (`PaymentPolicy` vs `TaskPolicy`)
- Adapter (`SimulatedPaymentAdapter` vs `SimulatedTaskAdapter`)
- Storage keys (`agentflow-agentpay-v1` vs `agentflow-agentops-v1`)
- Policy storage key (`agentflow-agentpay-policy-v1` vs `agentflow-agentops-policy-v1`)

The state machine, approval flow, duplicate-execution guard, and audit trail are identical between both.

**Live decision preview:** Both apps call the pure policy function (`evaluatePaymentPolicy` or `evaluateTaskPolicy`) directly from a `useMemo` on every form keystroke to show a decision badge before the user submits. This call is read-only and does not create a request.

---

## AgentOps agents

AgentOps defines three hardcoded demo agent profiles:

| Agent | Role | Default capabilities |
|---|---|---|
| Research Agent | Knowledge Retrieval | `research`, `summarize` |
| Operations Agent | Process Automation | `organize`, `draft_report` |
| Assistant Agent | General Purpose | `research`, `summarize`, `organize` |

All three agents share the single `TaskPolicy`. Capability classification is changed from the **Permissions** tab at runtime; changes are persisted to `localStorage` immediately and apply to all future delegations.

---

## Current architectural limitations

| Limitation | Detail |
|---|---|
| Client-side only | No server exists. All policy evaluation, state management, and audit events run in the browser. |
| No authentication | `WorkflowEngine` accepts an `actor` string with no verification. The owner identity is hardcoded as `"Isaac · Owner"`. |
| `localStorage` persistence | Survives page reloads but is scoped to the current browser profile and origin. Not shared across devices or users. |
| In-session idempotency only | The `executed` Set is rebuilt from snapshot on restore, preventing duplicate execution within a session. Cross-session or cross-device idempotency is not enforced. |
| Shared policy | All agents in AgentOps share one `TaskPolicy`. Per-agent policies are not implemented. |
| Currency | `PaymentPayload.currency` is a literal type `"USD"`. Multi-currency is not supported. |
| No rate limiting | No server-side rate limiting, IP restriction, or abuse prevention. |

---

## Production requirements

For production use, the following must move server-side:

- Policy evaluation and state transitions in a trusted server process.
- Persistent storage with transactional guarantees and idempotency keys.
- Authentication and authorisation before any approval or rejection is accepted.
- Real execution adapters over authenticated APIs.
- A tamper-evident, write-once audit log.
- Rate limiting, monitoring, and alerting.

See [`docs/SECURITY.md`](SECURITY.md) for the security steering notes.
