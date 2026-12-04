import { describe, expect, it } from "vitest";
import {
  WorkflowEngine,
  SimulatedPaymentAdapter,
  SimulatedTaskAdapter,
  evaluatePaymentPolicy,
  evaluateTaskPolicy,
} from "../packages/core/src";

// ─── Shared fixtures ───────────────────────────────────────────────────────────

const paymentPolicy = {
  perTransactionCap: 500,
  dailyCap: 1000,
  spentToday: 100,
  allowlist: ["vendor@example.test"],
  requireApprovalAbove: 100,
};

const taskPolicy = {
  allowedCapabilities: ["research", "summarize", "draft_report"],
  approvalRequiredCapabilities: ["draft_report"],
  blockedCapabilities: ["send_external_message", "delete_data"],
};

const basePayment = {
  kind: "payment" as const,
  recipient: "vendor@example.test",
  currency: "USD" as const,
  purpose: "Test",
};

const baseTask = {
  kind: "task" as const,
  title: "Write summary",
  description: "Summarise the quarterly report.",
  agent: "Research Agent",
};

// ─── Policy evaluation — payment ──────────────────────────────────────────────

describe("evaluatePaymentPolicy", () => {
  it("denies when amount exceeds per-transaction cap", () => {
    const d = evaluatePaymentPolicy({ ...basePayment, amount: 700 }, paymentPolicy);
    expect(d.outcome).toBe("deny");
    expect(d.reason).toMatch(/per-transaction cap/i);
  });

  it("denies when daily cap would be exceeded", () => {
    // Use a policy where perTransactionCap is high enough that the daily cap fires first.
    // spentToday 100, dailyCap 1000 → amount 950 (< 1000 cap but 100+950 > 1000)
    const bigCapPolicy = { ...paymentPolicy, perTransactionCap: 2000 };
    const d = evaluatePaymentPolicy({ ...basePayment, amount: 950 }, bigCapPolicy);
    expect(d.outcome).toBe("deny");
    expect(d.reason).toMatch(/daily cap/i);
  });

  it("denies a recipient not on the allowlist", () => {
    const d = evaluatePaymentPolicy(
      { ...basePayment, recipient: "unknown@example.test", amount: 50 },
      paymentPolicy
    );
    expect(d.outcome).toBe("deny");
    expect(d.reason).toMatch(/allowlist/i);
  });

  it("requires approval above the approval threshold", () => {
    const d = evaluatePaymentPolicy({ ...basePayment, amount: 200 }, paymentPolicy);
    expect(d.outcome).toBe("approval_required");
  });

  it("allows a small payment to an allowlisted recipient", () => {
    const d = evaluatePaymentPolicy({ ...basePayment, amount: 50 }, paymentPolicy);
    expect(d.outcome).toBe("allow");
  });

  it("denies when amount is zero", () => {
    const d = evaluatePaymentPolicy({ ...basePayment, amount: 0 }, paymentPolicy);
    expect(d.outcome).toBe("deny");
  });

  it("denies when amount is negative", () => {
    const d = evaluatePaymentPolicy({ ...basePayment, amount: -10 }, paymentPolicy);
    expect(d.outcome).toBe("deny");
  });

  it("denies when recipient is blank", () => {
    const d = evaluatePaymentPolicy({ ...basePayment, recipient: "  ", amount: 50 }, paymentPolicy);
    expect(d.outcome).toBe("deny");
  });

  it("includes a human-readable reason for every outcome", () => {
    const cases = [
      { ...basePayment, amount: 700 },   // deny – cap
      { ...basePayment, amount: 200 },   // approval_required
      { ...basePayment, amount: 50 },    // allow
    ];
    for (const c of cases) {
      const d = evaluatePaymentPolicy(c, paymentPolicy);
      expect(typeof d.reason).toBe("string");
      expect(d.reason.length).toBeGreaterThan(0);
    }
  });
});

// ─── Policy evaluation — task ─────────────────────────────────────────────────

describe("evaluateTaskPolicy", () => {
  it("denies a blocked capability", () => {
    const d = evaluateTaskPolicy(
      { ...baseTask, capability: "send_external_message", risk: "low" },
      taskPolicy
    );
    expect(d.outcome).toBe("deny");
    expect(d.reason).toMatch(/blocked/i);
  });

  it("denies a capability not in the allowlist", () => {
    const d = evaluateTaskPolicy(
      { ...baseTask, capability: "move_funds", risk: "low" },
      taskPolicy
    );
    expect(d.outcome).toBe("deny");
  });

  it("requires approval for a capability in approvalRequiredCapabilities", () => {
    const d = evaluateTaskPolicy(
      { ...baseTask, capability: "draft_report", risk: "low" },
      taskPolicy
    );
    expect(d.outcome).toBe("approval_required");
  });

  it("requires approval for any high-risk task", () => {
    const d = evaluateTaskPolicy(
      { ...baseTask, capability: "summarize", risk: "high" },
      taskPolicy
    );
    expect(d.outcome).toBe("approval_required");
  });

  it("allows a low-risk allowed capability", () => {
    const d = evaluateTaskPolicy(
      { ...baseTask, capability: "research", risk: "low" },
      taskPolicy
    );
    expect(d.outcome).toBe("allow");
  });

  it("denies when title is blank", () => {
    const d = evaluateTaskPolicy(
      { ...baseTask, title: "", capability: "research", risk: "low" },
      taskPolicy
    );
    expect(d.outcome).toBe("deny");
  });

  it("denies when description is blank", () => {
    const d = evaluateTaskPolicy(
      { ...baseTask, description: "   ", capability: "research", risk: "low" },
      taskPolicy
    );
    expect(d.outcome).toBe("deny");
  });
});

// ─── Workflow engine — payment ────────────────────────────────────────────────

describe("WorkflowEngine — payment requests", () => {
  it("places a request requiring approval into pending_approval", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 200 },
      paymentPolicy
    );
    expect(request.status).toBe("pending_approval");
  });

  it("immediately denies a request that violates policy", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 700 },
      paymentPolicy
    );
    expect(request.status).toBe("denied");
  });

  it("immediately approves a request within policy with no approval threshold", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 50 },
      paymentPolicy
    );
    expect(request.status).toBe("approved");
  });

  it("records decisionReason on the request", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 700 },
      paymentPolicy
    );
    expect(typeof request.decisionReason).toBe("string");
    expect(request.decisionReason!.length).toBeGreaterThan(0);
  });

  it("stores actor on the created request", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 50 },
      paymentPolicy,
      "my-agent"
    );
    expect(request.createdBy).toBe("my-agent");
  });

  it("throws when approving a non-pending request", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 700 },  // denied
      paymentPolicy
    );
    expect(() => engine.approve(request.id)).toThrow();
  });

  it("throws when rejecting a non-pending request", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 50 },  // auto-approved
      paymentPolicy
    );
    expect(() => engine.reject(request.id)).toThrow();
  });

  it("moves a pending request to approved", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 200 },
      paymentPolicy
    );
    const updated = engine.approve(request.id, "owner");
    expect(updated.status).toBe("approved");
    expect(updated.reviewedBy).toBe("owner");
    expect(updated.reviewedAt).toBeDefined();
  });

  it("moves a pending request to rejected", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 200 },
      paymentPolicy
    );
    const updated = engine.reject(request.id, "owner");
    expect(updated.status).toBe("rejected");
  });

  it("prevents execution of a denied request", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 700 },
      paymentPolicy
    );
    await expect(engine.execute(request.id, new SimulatedPaymentAdapter())).rejects.toThrow(
      "Only approved"
    );
  });

  it("prevents execution of a rejected request", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 200 },
      paymentPolicy
    );
    engine.reject(request.id);
    await expect(engine.execute(request.id, new SimulatedPaymentAdapter())).rejects.toThrow(
      "Only approved"
    );
  });

  it("prevents execution of a pending request", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 200 },
      paymentPolicy
    );
    await expect(engine.execute(request.id, new SimulatedPaymentAdapter())).rejects.toThrow(
      "Only approved"
    );
  });

  it("executes an approved request and marks it executed", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 200 },
      paymentPolicy
    );
    engine.approve(request.id);
    const result = await engine.execute(request.id, new SimulatedPaymentAdapter());
    expect(result.status).toBe("executed");
    expect(result.executionResult).toContain("SIMULATED");
  });

  it("prevents duplicate execution of the same request", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 200 },
      paymentPolicy
    );
    engine.approve(request.id);
    await engine.execute(request.id, new SimulatedPaymentAdapter());
    await expect(engine.execute(request.id, new SimulatedPaymentAdapter())).rejects.toThrow(
      "already been executed"
    );
  });

  it("throws when requesting an unknown request ID", () => {
    const engine = new WorkflowEngine();
    expect(() => engine.getRequest("nonexistent")).toThrow("not found");
  });
});

// ─── Workflow engine — task ───────────────────────────────────────────────────

describe("WorkflowEngine — task requests", () => {
  it("routes a high-risk task to pending_approval", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "research", risk: "high" },
      taskPolicy
    );
    expect(request.status).toBe("pending_approval");
  });

  it("routes an approval-required capability to pending_approval", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "draft_report", risk: "low" },
      taskPolicy
    );
    expect(request.status).toBe("pending_approval");
  });

  it("auto-approves a low-risk allowed capability", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "research", risk: "low" },
      taskPolicy
    );
    expect(request.status).toBe("approved");
  });

  it("denies a blocked capability immediately", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "delete_data", risk: "low" },
      taskPolicy
    );
    expect(request.status).toBe("denied");
  });

  it("approves a pending task and executes it", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "draft_report", risk: "low" },
      taskPolicy
    );
    engine.approve(request.id);
    const result = await engine.execute(request.id, new SimulatedTaskAdapter());
    expect(result.status).toBe("executed");
    expect(result.executionResult).toContain("SIMULATED");
  });

  it("prevents execution of a denied task", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "delete_data", risk: "low" },
      taskPolicy
    );
    await expect(engine.execute(request.id, new SimulatedTaskAdapter())).rejects.toThrow(
      "Only approved"
    );
  });

  it("prevents execution of a rejected task", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "draft_report", risk: "low" },
      taskPolicy
    );
    engine.reject(request.id);
    await expect(engine.execute(request.id, new SimulatedTaskAdapter())).rejects.toThrow(
      "Only approved"
    );
  });

  it("prevents duplicate execution of a task", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "research", risk: "low" },
      taskPolicy
    );
    await engine.execute(request.id, new SimulatedTaskAdapter());
    await expect(engine.execute(request.id, new SimulatedTaskAdapter())).rejects.toThrow(
      "already been executed"
    );
  });
});

// ─── Audit events ─────────────────────────────────────────────────────────────

describe("Audit events", () => {
  it("records request_created and a policy event on submission", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 50 },
      paymentPolicy
    );
    const { events } = engine.getSnapshot();
    const types = events.map((e) => e.type);
    expect(types).toContain("request_created");
    expect(types).toContain("policy_allowed");
    expect(events.every((e) => e.requestId === request.id)).toBe(true);
  });

  it("records approval_requested when approval is required", () => {
    const engine = new WorkflowEngine();
    engine.createRequest({ ...basePayment, amount: 200 }, paymentPolicy);
    const { events } = engine.getSnapshot();
    expect(events.map((e) => e.type)).toContain("approval_requested");
  });

  it("records denied event on a denied request", () => {
    const engine = new WorkflowEngine();
    engine.createRequest({ ...basePayment, amount: 700 }, paymentPolicy);
    const { events } = engine.getSnapshot();
    expect(events.map((e) => e.type)).toContain("denied");
  });

  it("records approved event when a human approves", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 200 },
      paymentPolicy
    );
    engine.approve(request.id, "owner");
    const { events } = engine.getSnapshot();
    expect(events.map((e) => e.type)).toContain("approved");
  });

  it("records rejected event when a human rejects", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 200 },
      paymentPolicy
    );
    engine.reject(request.id, "owner");
    const { events } = engine.getSnapshot();
    expect(events.map((e) => e.type)).toContain("rejected");
  });

  it("records execution_started and execution_succeeded on a successful run", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 200 },
      paymentPolicy
    );
    engine.approve(request.id);
    await engine.execute(request.id, new SimulatedPaymentAdapter());
    const { events } = engine.getSnapshot();
    const types = events.map((e) => e.type);
    expect(types).toContain("execution_started");
    expect(types).toContain("execution_succeeded");
  });

  it("events are returned in chronological order", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 200 },
      paymentPolicy
    );
    engine.approve(request.id);
    await engine.execute(request.id, new SimulatedPaymentAdapter());
    const { events } = engine.getSnapshot();
    for (let i = 1; i < events.length; i++) {
      expect(events[i]!.timestamp >= events[i - 1]!.timestamp).toBe(true);
    }
  });

  it("every event carries id, requestId, timestamp, actor, type, summary", () => {
    const engine = new WorkflowEngine();
    engine.createRequest({ ...basePayment, amount: 50 }, paymentPolicy);
    const { events } = engine.getSnapshot();
    for (const e of events) {
      expect(e.id).toBeTruthy();
      expect(e.requestId).toBeTruthy();
      expect(e.timestamp).toBeTruthy();
      expect(e.actor).toBeTruthy();
      expect(e.type).toBeTruthy();
      expect(e.summary).toBeTruthy();
    }
  });

  it("records task audit events independently from payment events", () => {
    const engine = new WorkflowEngine();
    const { request: p } = engine.createRequest(
      { ...basePayment, amount: 50 },
      paymentPolicy
    );
    const { request: t } = engine.createRequest(
      { ...baseTask, capability: "research", risk: "low" },
      taskPolicy
    );
    const { events } = engine.getSnapshot();
    const paymentEvents = events.filter((e) => e.requestId === p.id);
    const taskEvents = events.filter((e) => e.requestId === t.id);
    expect(paymentEvents.length).toBeGreaterThanOrEqual(2);
    expect(taskEvents.length).toBeGreaterThanOrEqual(2);
  });
});

// ─── Snapshot / restore ───────────────────────────────────────────────────────

describe("Snapshot and restore", () => {
  it("restores requests and events from a snapshot", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 200 },
      paymentPolicy
    );
    engine.approve(request.id);
    await engine.execute(request.id, new SimulatedPaymentAdapter());
    const snapshot = engine.getSnapshot();

    const restored = new WorkflowEngine();
    restored.restore(snapshot);
    const snap2 = restored.getSnapshot();
    expect(snap2.requests[0]?.status).toBe("executed");
    expect(snap2.events.length).toBe(snapshot.events.length);
  });

  it("prevents duplicate execution after restore", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...basePayment, amount: 200 },
      paymentPolicy
    );
    engine.approve(request.id);
    await engine.execute(request.id, new SimulatedPaymentAdapter());
    const snapshot = engine.getSnapshot();

    const restored = new WorkflowEngine();
    restored.restore(snapshot);
    await expect(
      restored.execute(request.id, new SimulatedPaymentAdapter())
    ).rejects.toThrow("already been executed");
  });
});

// ─── AgentOps: blocked capability cannot execute ──────────────────────────────
//
// This suite demonstrates that the shared core correctly prevents a blocked
// capability from reaching execution — the same authorization, approval and
// execution logic that AgentPay uses also protects AgentOps tasks.

describe("AgentOps — blocked capability cannot execute", () => {
  const opsPolicy: typeof taskPolicy = {
    allowedCapabilities:          ["research", "summarize", "draft_report", "organize"],
    approvalRequiredCapabilities: ["draft_report", "organize"],
    blockedCapabilities:          ["send_external_message", "delete_data", "move_funds"],
  };

  it("policy evaluation denies send_external_message immediately", () => {
    const d = evaluateTaskPolicy(
      { ...baseTask, capability: "send_external_message", risk: "low" },
      opsPolicy
    );
    expect(d.outcome).toBe("deny");
    expect(d.reason).toMatch(/blocked/i);
  });

  it("policy evaluation denies delete_data immediately", () => {
    const d = evaluateTaskPolicy(
      { ...baseTask, capability: "delete_data", risk: "low" },
      opsPolicy
    );
    expect(d.outcome).toBe("deny");
  });

  it("policy evaluation denies move_funds immediately", () => {
    const d = evaluateTaskPolicy(
      { ...baseTask, capability: "move_funds", risk: "low" },
      opsPolicy
    );
    expect(d.outcome).toBe("deny");
  });

  it("a denied request has status 'denied' on the workflow record", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "send_external_message", risk: "low" },
      opsPolicy
    );
    expect(request.status).toBe("denied");
  });

  it("a denied request cannot be approved", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "delete_data", risk: "low" },
      opsPolicy
    );
    expect(() => engine.approve(request.id)).toThrow();
  });

  it("a denied request cannot be executed", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "move_funds", risk: "low" },
      opsPolicy
    );
    await expect(
      engine.execute(request.id, new SimulatedTaskAdapter())
    ).rejects.toThrow("Only approved");
  });

  it("denial is recorded in the audit trail", () => {
    const engine = new WorkflowEngine();
    engine.createRequest(
      { ...baseTask, capability: "send_external_message", risk: "low" },
      opsPolicy
    );
    const { events } = engine.getSnapshot();
    expect(events.map(e => e.type)).toContain("denied");
  });

  it("a low-risk allowed capability (research) auto-approves and executes", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "research", risk: "low" },
      opsPolicy
    );
    expect(request.status).toBe("approved");
    const result = await engine.execute(request.id, new SimulatedTaskAdapter());
    expect(result.status).toBe("executed");
    expect(result.executionResult).toContain("SIMULATED");
  });

  it("an approval-required capability routes to pending_approval then executes after approval", async () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "draft_report", risk: "low" },
      opsPolicy
    );
    expect(request.status).toBe("pending_approval");
    engine.approve(request.id, "Isaac · Owner");
    const result = await engine.execute(request.id, new SimulatedTaskAdapter());
    expect(result.status).toBe("executed");
  });

  it("high-risk task routes to pending_approval regardless of capability class", () => {
    const engine = new WorkflowEngine();
    const { request } = engine.createRequest(
      { ...baseTask, capability: "research", risk: "high" },
      opsPolicy
    );
    expect(request.status).toBe("pending_approval");
  });

  it("demonstrates the same core handles both payment and task requests", async () => {
    // One engine, one snapshot — different payload kinds, same lifecycle.
    const engine = new WorkflowEngine();

    const payPolicy = {
      perTransactionCap: 500, dailyCap: 1000, spentToday: 0,
      allowlist: ["vendor@example.test"], requireApprovalAbove: 1000,
    };

    const { request: payReq } = engine.createRequest(
      { kind: "payment", recipient: "vendor@example.test", amount: 50, currency: "USD", purpose: "Tools" },
      payPolicy,
      "agent-pay"
    );
    const { request: taskReq } = engine.createRequest(
      { ...baseTask, capability: "research", risk: "low" },
      opsPolicy,
      "agent-ops"
    );

    // Both approved via the same workflow
    expect(payReq.status).toBe("approved");
    expect(taskReq.status).toBe("approved");

    await engine.execute(payReq.id,  new SimulatedPaymentAdapter());
    await engine.execute(taskReq.id, new SimulatedTaskAdapter());

    const { requests, events } = engine.getSnapshot();
    expect(requests.filter(r => r.status === "executed").length).toBe(2);
    // Both request types leave audit trails in the same event log
    expect(events.some(e => e.requestId === payReq.id  && e.type === "execution_succeeded")).toBe(true);
    expect(events.some(e => e.requestId === taskReq.id && e.type === "execution_succeeded")).toBe(true);
  });
});

// ─── AgentOps Tasks tab — navigation and workflow consistency ─────────────────
//
// The Tasks tab exposes the same WorkflowEngine snapshot that Overview uses.
// These tests verify the underlying data model that the Tasks tab renders:
// approval queue membership, monitor table correctness, and that approved tasks
// reached via any navigation path execute and record audit events consistently.

describe("AgentOps Tasks tab — workflow consistency", () => {
  const opsPolicy = {
    allowedCapabilities:          ["research", "summarize", "draft_report", "organize"],
    approvalRequiredCapabilities: ["draft_report", "organize"],
    blockedCapabilities:          ["send_external_message", "delete_data", "move_funds"],
  };

  it("a submitted task appears in the pending list (approval queue source)", () => {
    const engine = new WorkflowEngine("Isaac · Owner");
    engine.createRequest(
      { ...baseTask, capability: "draft_report", risk: "low" },
      opsPolicy,
      "Research Agent"
    );
    const { requests } = engine.getSnapshot();
    const pending = requests.filter(r => r.status === "pending_approval");
    expect(pending.length).toBe(1);
    expect(pending[0]?.payload.kind).toBe("task");
  });

  it("an approved task moves out of the pending list", () => {
    const engine = new WorkflowEngine("Isaac · Owner");
    const { request } = engine.createRequest(
      { ...baseTask, capability: "draft_report", risk: "low" },
      opsPolicy,
      "Research Agent"
    );
    engine.approve(request.id, "Isaac · Owner");
    const { requests } = engine.getSnapshot();
    expect(requests.filter(r => r.status === "pending_approval").length).toBe(0);
    expect(requests.filter(r => r.status === "approved").length).toBe(1);
  });

  it("an executed task appears in the monitor as executed (Tasks tab table source)", async () => {
    const engine = new WorkflowEngine("Isaac · Owner");
    const { request } = engine.createRequest(
      { ...baseTask, capability: "draft_report", risk: "low" },
      opsPolicy,
      "Research Agent"
    );
    engine.approve(request.id, "Isaac · Owner");
    const result = await engine.execute(request.id, new SimulatedTaskAdapter());
    expect(result.status).toBe("executed");
    expect(result.executionResult).toContain("SIMULATED");
    const { requests } = engine.getSnapshot();
    expect(requests.find(r => r.id === request.id)?.status).toBe("executed");
  });

  it("rejected task does not appear in the pending list and cannot execute", async () => {
    const engine = new WorkflowEngine("Isaac · Owner");
    const { request } = engine.createRequest(
      { ...baseTask, capability: "draft_report", risk: "low" },
      opsPolicy,
      "Research Agent"
    );
    engine.reject(request.id, "Isaac · Owner");
    const { requests } = engine.getSnapshot();
    expect(requests.filter(r => r.status === "pending_approval").length).toBe(0);
    await expect(engine.execute(request.id, new SimulatedTaskAdapter()))
      .rejects.toThrow("Only approved");
  });

  it("denied task is visible in the monitor and cannot execute", async () => {
    const engine = new WorkflowEngine("Isaac · Owner");
    const { request } = engine.createRequest(
      { ...baseTask, capability: "send_external_message", risk: "low" },
      opsPolicy,
      "Research Agent"
    );
    expect(request.status).toBe("denied");
    const { requests } = engine.getSnapshot();
    expect(requests.find(r => r.id === request.id)?.status).toBe("denied");
    await expect(engine.execute(request.id, new SimulatedTaskAdapter()))
      .rejects.toThrow("Only approved");
  });

  it("snapshot is consistent across reads (same data visible from any tab)", async () => {
    const engine = new WorkflowEngine("Isaac · Owner");
    // Submit two tasks: one allowed, one approval-required
    const { request: r1 } = engine.createRequest(
      { ...baseTask, capability: "research", risk: "low" },
      opsPolicy,
      "Research Agent"
    );
    const { request: r2 } = engine.createRequest(
      { ...baseTask, capability: "draft_report", risk: "low" },
      opsPolicy,
      "Operations Agent"
    );
    // Execute the auto-approved one
    await engine.execute(r1.id, new SimulatedTaskAdapter());
    // Approve then execute the second
    engine.approve(r2.id, "Isaac · Owner");
    await engine.execute(r2.id, new SimulatedTaskAdapter());

    const snap = engine.getSnapshot();
    // Both show as executed in the monitor table (Tasks tab)
    expect(snap.requests.filter(r => r.status === "executed").length).toBe(2);
    // Audit trail has all relevant event types
    const types = snap.events.map(e => e.type);
    expect(types).toContain("request_created");
    expect(types).toContain("approved");
    expect(types).toContain("execution_succeeded");
    // All events belong to the two requests (no orphan events)
    const ids = new Set(snap.requests.map(r => r.id));
    expect(snap.events.every(e => ids.has(e.requestId))).toBe(true);
  });

  it("simulation boundary: execution result contains SIMULATED label", async () => {
    const engine = new WorkflowEngine("Isaac · Owner");
    const { request } = engine.createRequest(
      { ...baseTask, capability: "research", risk: "low" },
      opsPolicy,
      "Research Agent"
    );
    const result = await engine.execute(request.id, new SimulatedTaskAdapter());
    expect(result.executionResult).toMatch(/SIMULATED/i);
    // Must not claim any real external action took place
    expect(result.executionResult).not.toMatch(/real|actual|sent|transferred|deleted/i);
  });
});
