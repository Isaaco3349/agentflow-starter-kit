import type {
  AuditEvent,
  ExecutionAdapter,
  PaymentPolicy,
  PolicyDecision,
  TaskPolicy,
  WorkflowPayload,
  WorkflowRequest,
  WorkflowSnapshot,
} from "./types";
import { evaluatePaymentPolicy, evaluateTaskPolicy } from "./policy-engine";
import { createAuditEvent, sortEventsChronologically } from "./audit";

const now = () => new Date().toISOString();
const makeId = (prefix: string) =>
  `${prefix}_${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`}`;

export class WorkflowEngine {
  private requests = new Map<string, WorkflowRequest>();
  private events: AuditEvent[] = [];
  private executed = new Set<string>();

  constructor(private readonly actor = "demo-owner") {}

  private record(requestId: string, type: AuditEvent["type"], actor: string, summary: string) {
    this.events.push(createAuditEvent(requestId, type, actor, summary));
  }

  createRequest(payload: WorkflowPayload, policy: PaymentPolicy | TaskPolicy, actor = "demo-agent") {
    const decision: PolicyDecision =
      payload.kind === "payment"
        ? evaluatePaymentPolicy(payload, policy as PaymentPolicy)
        : evaluateTaskPolicy(payload, policy as TaskPolicy);

    const status: WorkflowRequest["status"] =
      decision.outcome === "deny"
        ? "denied"
        : decision.outcome === "approval_required"
          ? "pending_approval"
          : "approved";

    const request: WorkflowRequest = {
      id: makeId("req"),
      payload,
      status,
      createdAt: now(),
      updatedAt: now(),
      createdBy: actor,
      decisionReason: decision.reason
    };

    this.requests.set(request.id, request);
    this.record(request.id, "request_created", actor, "Request submitted.");
    this.record(
      request.id,
      decision.outcome === "deny"
        ? "denied"
        : decision.outcome === "approval_required"
          ? "approval_requested"
          : "policy_allowed",
      "policy-engine",
      decision.reason
    );

    return { request, decision };
  }

  approve(requestId: string, actor = this.actor) {
    const request = this.getRequest(requestId);
    if (request.status !== "pending_approval") {
      throw new Error("Only requests awaiting approval can be approved.");
    }
    const updated: WorkflowRequest = {
      ...request,
      status: "approved",
      updatedAt: now(),
      reviewedBy: actor,
      reviewedAt: now()
    };
    this.requests.set(requestId, updated);
    this.record(requestId, "approved", actor, "Request approved by a human reviewer.");
    return updated;
  }

  reject(requestId: string, actor = this.actor) {
    const request = this.getRequest(requestId);
    if (request.status !== "pending_approval") {
      throw new Error("Only requests awaiting approval can be rejected.");
    }
    const updated: WorkflowRequest = {
      ...request,
      status: "rejected",
      updatedAt: now(),
      reviewedBy: actor,
      reviewedAt: now()
    };
    this.requests.set(requestId, updated);
    this.record(requestId, "rejected", actor, "Request rejected by a human reviewer.");
    return updated;
  }

  async execute(requestId: string, adapter: ExecutionAdapter, actor = "demo-executor") {
    const request = this.getRequest(requestId);
    if (this.executed.has(requestId)) {
      throw new Error("This request has already been executed.");
    }
    if (request.status !== "approved") {
      throw new Error("Only approved requests can be executed.");
    }

    this.executed.add(requestId);
    this.record(requestId, "execution_started", actor, "Execution started through the configured adapter.");

    try {
      const result = await adapter.execute(request);
      const updated: WorkflowRequest = {
        ...request,
        status: result.ok ? "executed" : "failed",
        updatedAt: now(),
        executionResult: result.message
      };
      this.requests.set(requestId, updated);
      this.record(
        requestId,
        result.ok ? "execution_succeeded" : "execution_failed",
        actor,
        result.message
      );
      return updated;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown execution error.";
      const updated: WorkflowRequest = {
        ...request,
        status: "failed",
        updatedAt: now(),
        executionResult: message
      };
      this.requests.set(requestId, updated);
      this.record(requestId, "execution_failed", actor, message);
      return updated;
    }
  }

  getRequest(id: string) {
    const request = this.requests.get(id);
    if (!request) throw new Error(`Request ${id} was not found.`);
    return request;
  }

  getSnapshot(): WorkflowSnapshot {
    return {
      requests: [...this.requests.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      events: sortEventsChronologically(this.events),
    };
  }

  restore(snapshot: WorkflowSnapshot) {
    this.requests = new Map(snapshot.requests.map((request) => [request.id, request]));
    this.events = [...snapshot.events];
    this.executed = new Set(
      snapshot.requests.filter((request) => request.status === "executed" || request.status === "failed").map((request) => request.id)
    );
  }
}
