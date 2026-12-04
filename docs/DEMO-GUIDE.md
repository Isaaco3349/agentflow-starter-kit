# AgentFlow — Hackathon Demo Guide

> **Before you start:** Run `npm install` in the repo root, then start both apps:
> ```bash
> npm run dev:pay   # AgentPay  → http://localhost:5173
> npm run dev:ops   # AgentOps  → http://localhost:5174
> ```
> Open both in separate browser tabs. Click **Reset demo data** in each app to start from a clean state.

---

## Part 1 — Introduction

### The problem

AI agents are starting to take real actions: paying invoices, sending messages, delegating work, modifying data. Most agent frameworks focus on what an agent *can* do — but not on who controls what it *should* do, how those decisions are recorded, or how a human steps in when something needs review.

AgentFlow is the missing control plane. It sits between the agent and the outside world and enforces three things:

1. **Policy** — every request is evaluated against configurable rules before it proceeds.
2. **Human approval** — requests above a risk or spend threshold must be explicitly approved or rejected by a person.
3. **Audit** — every state transition is recorded with actor, timestamp, and reason. Nothing is implicit.

### The shared workflow engine

All of that logic lives in one package: `@agentflow/core`. It provides:

- Two pure policy evaluation functions — no side effects, no network calls.
- A `WorkflowEngine` class that is a typed state machine: requests move through `pending_approval → approved → executed` (or `denied`, `rejected`, `failed`) with guards at every transition.
- An append-only audit event log, ordered chronologically.
- Two simulated execution adapters — one for payments, one for tasks.

Neither application duplicates any of this. They each import the shared engine, supply a policy object and a payload, and render the results.

### Two use cases, one foundation

| | AgentPay | AgentOps |
|---|---|---|
| Domain | Payment governance | Task delegation |
| Payload | `PaymentPayload` — recipient, amount, currency, purpose | `TaskPayload` — title, description, agent, capability, risk |
| Policy | Caps, daily limits, allowlist, approval threshold | Allowed/approval-required/blocked capabilities |
| Demo agents | Procurement agent submits requests | Research, Operations, Assistant agents |

The state machine, approval flow, duplicate-execution guard, and audit trail are identical between both. That is the point: the same human-governance pattern applies whether the agent is spending money or delegating work.

---

## Part 2 — AgentOps Demonstration

**URL:** `http://localhost:5174`

### Step 1 — Overview dashboard

Open the **Overview** tab (default). Point out:

- The sidebar shows the workspace owner: **Isaac's workspace**.
- The **SIMULATION MODE — no real actions** banner in the top bar. This is always visible.
- Four metric cards: demo agents (3), awaiting approval, completed tasks, blocked/rejected.
- The **Delegate a task** form on the left and the **Human approval queue** on the right.
- The **Execution monitor** table below — it starts empty.

### Step 2 — Task creation and live policy preview

Fill in the delegation form:

| Field | Value |
|---|---|
| Task title | `Prepare ecosystem research brief` |
| Task description | `Collect public information and prepare a structured summary for review.` |
| Assigned agent | `Research Agent` |
| Requested capability | `draft_report` |
| Risk level | `Medium` |

As you change the capability dropdown, the **live decision badge** updates immediately — before you submit. With `draft_report` selected it shows:

> **Will go to approval queue** — This task requires human review before execution.

This is `evaluateTaskPolicy` running in `useMemo` on every keystroke, against the live policy. No request has been created yet.

### Step 3 — Policy evaluation

Click **Delegate task**. The request is submitted to `WorkflowEngine.createRequest`. The policy engine runs and sets `status: "pending_approval"` because `draft_report` is in `approvalRequiredCapabilities`. The request appears in the approval queue with the reason displayed.

Now try submitting a **blocked** capability. Change the dropdown to `send_external_message ⛔`. The badge immediately shows:

> **Will be denied** — This capability is blocked by the current policy.

Submit it. The request appears in the execution monitor with `status: denied`. It never enters the approval queue. It cannot be approved or executed.

### Step 4 — A task requiring human approval

Go back to `draft_report` and submit again. The approval queue now shows the pending request with:
- The task title and assigned agent.
- The capability (highlighted).
- The policy reason: *"This task requires human review before execution."*
- **Approve** and **Reject** buttons.

### Step 5 — Human approval and simulated execution

Click **Approve**. The request moves out of the approval queue. In the execution monitor its status changes to `approved`. An **Run demo** button appears in the Action column.

Click **Run demo**. The `WorkflowEngine.execute` method checks:
1. The request ID is not already in the `executed` Set.
2. `status === "approved"`.

It then calls `SimulatedTaskAdapter.execute()`, which returns:

> `SIMULATED: "Prepare ecosystem research brief" completed by Research Agent. No external action was performed.`

The result panel appears at the top of the page. Status is now `executed`. The **Run demo** button is gone — the execution guard prevents a second run.

### Step 6 — Audit trail

Click the **Audit** tab. The timeline shows every event in chronological order:

```
request_created      → actor: Research Agent
approval_requested   → actor: policy-engine
approved             → actor: Isaac · Owner
execution_started    → actor: demo-executor
execution_succeeded  → actor: demo-executor
```

Each row shows the event type, actor, time, and summary. This is the append-only event log from `WorkflowEngine` — nothing is editable.

### Step 7 — Permissions and blocked capabilities

Click the **Permissions** tab. The table shows all seven capabilities with radio buttons for each classification: **Allowed**, **Requires Approval**, **Blocked**.

Change `organize` from "Requires Approval" to "Allowed". Go back to Overview, submit a task with capability `organize` and risk `Low`. The live badge shows "Will be auto-approved". Submit — it goes straight to `approved` status and can be executed immediately.

Change `research` to "Blocked". Submit a task with capability `research`. It is denied immediately. Change it back to "Allowed".

The **Agents** tab shows each agent's default capabilities and how many tasks have been delegated and completed.

---

## Part 3 — AgentPay Demonstration

**URL:** `http://localhost:5173`

### Step 1 — Payment overview

Open the **Overview** tab. Point out:

- The **SIMULATION MODE — no real payments** banner. Always visible.
- Four metric cards: executed (simulated), awaiting approval, simulated volume, daily cap remaining.
- The **New payment request** form and the **Approval queue**.
- The **Payment activity** table below.

### Step 2 — Payment policy configuration

Click the **Policy** tab. The current policy summary shows:

| Rule | Default value |
|---|---|
| Per-transaction cap | $500.00 |
| Daily cap | $1,000.00 |
| Approval above | $100.00 |
| Allowlisted recipients | `studio@example.test`, `cloud@example.test`, `design@example.test` |
| Spent today (baseline) | $180.00 |

Edit the **approval above** threshold to `$50`. Click **Save policy**. The change applies immediately to future requests. Change it back to `$100` before continuing.

### Step 3 — A payment within policy

Go back to Overview. The form pre-fills with:

| Field | Value |
|---|---|
| Recipient | `studio@example.test` |
| Amount | `240` |
| Purpose | `Monthly design services` |

The live decision badge shows:

> **Will go to approval queue** — Amount is within policy but requires owner approval.

Change the amount to `50`. The badge updates to:

> **Will be auto-approved** — Request is within the configured payment policy.

Submit it. The request goes straight to `approved` in the activity table. Click **Execute demo** — the simulated receipt appears:

> `SIMULATED: $50.00 payment to studio@example.test marked complete. No funds moved.`

### Step 4 — A request requiring human approval

Change the amount back to `240`. The badge shows "Will go to approval queue". Submit. The request appears in the approval queue with the amount, recipient, purpose, and reason.

### Step 5 — Approval and simulated execution

Click **Approve**. The request moves to `approved`. Click **Execute demo**. The receipt panel shows the simulated result. Status is `executed`. The daily cap remaining metric updates.

Now try submitting the same amount again to the same recipient. The daily cap remaining will be lower. If the remaining cap would be exceeded, the request is denied with:

> `This request would exceed the daily cap of $1,000.`

Try submitting a request to `unknown@example.test` with a small amount. The badge shows:

> **Will be denied** — Recipient is not on the approved allowlist.

### Step 6 — Audit history

Click the **Audit** tab. The timeline shows the full event sequence for every request submitted during the demo, newest first. All six event types are visible across the two requests.

---

## Part 4 — Technical Explanation

### The shared core package

`@agentflow/core` exports five TypeScript modules. Neither application contains any authorization, approval, or audit logic — they import it all from the core:

```
packages/core/src/
├── types.ts          # WorkflowRequest, PaymentPolicy, TaskPolicy, AuditEvent, ...
├── policy-engine.ts  # evaluatePaymentPolicy(), evaluateTaskPolicy()
├── workflow-engine.ts # WorkflowEngine class
├── audit.ts          # createAuditEvent(), sortEventsChronologically()
└── adapters.ts       # SimulatedPaymentAdapter, SimulatedTaskAdapter
```

Vite resolves `@agentflow/core` directly to `packages/core/src/index.ts` via the workspace `exports` field — no separate compile step.

### Policy evaluation

Policy functions are pure: given a payload and a policy object, they return a `PolicyDecision`:

```typescript
type PolicyDecision = {
  outcome: "allow" | "approval_required" | "deny";
  reason: string;  // always a human-readable explanation
};
```

`evaluatePaymentPolicy` checks: blank recipient → invalid amount → per-transaction cap → daily cap → allowlist → approval threshold.

`evaluateTaskPolicy` checks: blank title/description → blocked capability → capability not in allowed list → high-risk flag or approval-required capability.

Both run synchronously with no I/O. The UI calls them live on every keystroke via `useMemo`.

### Workflow state transitions

```
createRequest() ──► denied          (terminal)
                ──► pending_approval ──► approve() ──► approved ──► execute() ──► executed
                                    └──► reject()  ──► rejected  (terminal)         └──► failed
                ──► approved        ──► execute() ──► executed
                                                   └──► failed
```

`WorkflowEngine` enforces these transitions strictly. `approve()` and `reject()` throw unless `status === "pending_approval"`. `execute()` throws unless `status === "approved"` and the request ID is not in the `executed` Set.

### Human approval

`approve(requestId, actor)` and `reject(requestId, actor)` are synchronous methods. They record the reviewer's identity (`reviewedBy`) and the timestamp (`reviewedAt`) on the request. In the demo, the actor is `"Isaac · Owner"` — hardcoded in both app components.

### Execution adapters

Both adapters implement the `ExecutionAdapter` interface:

```typescript
type ExecutionAdapter = {
  execute(request: WorkflowRequest): Promise<{ ok: boolean; message: string }>;
};
```

`SimulatedPaymentAdapter` and `SimulatedTaskAdapter` resolve immediately with `ok: true` and a message prefixed `SIMULATED:`. The interface is designed so a production adapter — calling a real payment API or task runner — slots in without changing the engine.

### Audit events

Every state transition appends one or more `AuditEvent` entries. Events record `requestId`, `type`, `actor`, `timestamp`, and `summary`. They are never modified after creation. `getSnapshot()` returns them sorted ascending by ISO 8601 timestamp.

Event types: `request_created`, `policy_allowed`, `approval_requested`, `denied`, `approved`, `rejected`, `execution_started`, `execution_succeeded`, `execution_failed`.

### How both applications reuse the foundation

Both apps follow the same five-line pattern:

```typescript
const engine = new WorkflowEngine("Isaac · Owner");
engine.restore(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));

// on submit:
engine.createRequest(payload, policy, actor);
persist(); setRev(v => v + 1);

// on approve:
engine.approve(requestId);
persist(); setRev(v => v + 1);
```

The only differences are the payload type, the policy type, and the adapter. Everything else is identical.

---

## Part 5 — Limitations

These are inherent to the demo implementation. State them clearly.

**Simulated execution.** `SimulatedPaymentAdapter` and `SimulatedTaskAdapter` return a labelled string. No external call is made. The word `SIMULATED:` is always present in the execution result.

**No real payments.** No funds are transferred. No payment provider (Stripe, Wise, bank API) is contacted. The dollar amounts shown are for demonstration only.

**No external autonomous task execution.** No tool calls, shell commands, web requests, or file operations are performed when a task is executed. The agent names (Research Agent, Operations Agent, Assistant Agent) are display labels — they do not correspond to running processes.

**Identity.** The reviewer identity (`Isaac · Owner`) is hardcoded in the app component. There is no login, session, or identity verification.

**Storage.** All state lives in browser `localStorage`. It is scoped to the current browser profile and origin. Clearing browser data, using a private window, or switching browsers starts fresh. Data is not shared across devices.

**Client-side policy enforcement.** Policy evaluation runs in the browser. Someone with browser dev tools can inspect and modify localStorage. This is not a production security boundary.

**In-session idempotency only.** The duplicate-execution guard works within and across page reloads (via snapshot restore), but not across different browser instances or devices.

---

## Three-minute narration script

> Use this as spoken commentary while recording the screen. Timestamps are approximate.

---

**[0:00 – 0:30] Introduction**

"AI agents are taking real actions — paying invoices, delegating work, modifying data. But most frameworks focus on what an agent *can* do, not on who governs what it *should* do. AgentFlow is the control plane that sits between the agent and the world. Every agent request goes through a policy, can require human approval, and leaves an audit trail. The same engine governs both payment requests and task delegation — because the problem is the same regardless of domain."

---

**[0:30 – 1:30] AgentOps**

"Let's start with AgentOps — task delegation. I'm on the Overview tab. You can see the simulation banner at the top — no real actions will occur. I'll submit a task: Research Agent, capability draft\_report, medium risk. Before I even submit, the live decision badge tells me this will go to the approval queue — that's the policy engine running in real time. I submit. The task appears in the approval queue. Now I'll try a blocked capability — send\_external\_message. The badge immediately says 'Will be denied'. I submit — it's denied at the policy layer, it never reaches the queue, it can never be executed. Back to our draft\_report task — I approve it, click Run Demo, and the simulated adapter returns a result prefixed SIMULATED. On the Audit tab, I can see every event: created, approval requested, approved, execution started, succeeded — in order, with actors and timestamps. On Permissions, I can reclassify any capability live — changes apply to the next submission."

---

**[1:30 – 2:30] AgentPay**

"Now AgentPay — payment governance. Same engine, different domain. The Policy tab shows my rules: $500 per transaction, $1,000 daily cap, approval required above $100. I submit $240 to studio@example.test — within cap, but above the approval threshold, so it goes to the queue. I approve it, execute the demo — SIMULATED receipt, no funds moved. Now I submit $50 — below the threshold, it auto-approves. I try an unknown recipient — denied immediately: not on the allowlist. I try an amount that would bust the daily cap — denied. The Audit tab records every one of these decisions."

---

**[2:30 – 3:00] Technical summary**

"The key point: both applications import everything from one package — `@agentflow/core`. The state machine, policy functions, execution guards, and audit log are written once. The apps supply the UI and the policy configuration. This is what a reusable agent governance foundation looks like — policy-driven, approval-gated, fully auditable. Built for the Kiroween Skeleton Crew hackathon."

---

## Browser action checklist

Use this list to record the demonstration. Complete each action in order.

### Setup
- [ ] Run `npm install` in the repo root (if not already done).
- [ ] Run `npm run dev:pay` and `npm run dev:ops` in separate terminals.
- [ ] Open `http://localhost:5173` in one tab (AgentPay).
- [ ] Open `http://localhost:5174` in another tab (AgentOps).
- [ ] In AgentPay: click **Reset demo data** → confirm page reload.
- [ ] In AgentOps: click **Reset demo data** → confirm page reload.

### AgentOps — Overview and task submission
- [ ] Navigate to the **Overview** tab (default).
- [ ] Point out: sidebar, simulation banner, metric cards, empty execution monitor.
- [ ] In the delegation form, set capability to `draft_report`, risk to `Medium`.
- [ ] Show the live decision badge: "Will go to approval queue".
- [ ] Click **Delegate task** — observe the request in the approval queue.

### AgentOps — Blocked capability
- [ ] Change capability to `send_external_message ⛔`.
- [ ] Show the live badge: "Will be denied".
- [ ] Click **Delegate task** — observe `denied` in the execution monitor.
- [ ] Confirm the denied request does not appear in the approval queue.

### AgentOps — Approval and execution
- [ ] Change capability back to `draft_report`, submit again.
- [ ] In the approval queue, click **Approve** on the pending task.
- [ ] In the execution monitor, click **Run demo**.
- [ ] Show the simulated result panel — confirm "SIMULATED" label.
- [ ] Confirm the **Run demo** button is gone (duplicate-execution guard active).

### AgentOps — Audit
- [ ] Click the **Audit** tab.
- [ ] Show the five-event sequence for the executed task.

### AgentOps — Permissions
- [ ] Click the **Permissions** tab.
- [ ] Change `organize` from "Requires Approval" to "Allowed".
- [ ] Go back to Overview, submit a task with capability `organize`, risk `Low`.
- [ ] Show the auto-approve badge and confirm immediate `approved` status.
- [ ] Revert `organize` to "Requires Approval" (optional — for a clean state).

### AgentPay — Policy
- [ ] Switch to the AgentPay tab (`http://localhost:5173`).
- [ ] Click the **Policy** tab — show the current limits and allowlist.

### AgentPay — Approval flow
- [ ] Go back to **Overview**.
- [ ] Leave the form at defaults: `studio@example.test`, `$240`, `Monthly design services`.
- [ ] Show the live badge: "Will go to approval queue".
- [ ] Click **Submit payment request** — observe the approval queue.
- [ ] Click **Approve**, then **Execute demo**.
- [ ] Show the simulated receipt — confirm "SIMULATED" and "No funds moved".

### AgentPay — Auto-approve and denials
- [ ] Change amount to `50` — show badge: "Will be auto-approved".
- [ ] Submit — confirm it goes straight to `approved`.
- [ ] Click **Execute demo**.
- [ ] Change recipient to `unknown@example.test`, amount `50`.
- [ ] Show badge: "Will be denied — Recipient is not on the approved allowlist".
- [ ] Submit — confirm `denied` in the activity table.

### AgentPay — Audit
- [ ] Click the **Audit** tab — show the full event timeline.
- [ ] Point out the event types and that they are ordered chronologically.

### Close
- [ ] Briefly show the repo structure in a terminal or editor (optional).
- [ ] State the simulation disclaimer one final time.
