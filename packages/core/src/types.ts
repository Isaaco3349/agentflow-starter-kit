export type RequestStatus =
  | "pending_approval"
  | "approved"
  | "denied"
  | "rejected"
  | "executed"
  | "failed";

export type PaymentPayload = {
  kind: "payment";
  recipient: string;
  amount: number;
  currency: "USD";
  purpose: string;
};

export type TaskPayload = {
  kind: "task";
  title: string;
  description: string;
  agent: string;
  capability: string;
  risk: "low" | "medium" | "high";
};

export type WorkflowPayload = PaymentPayload | TaskPayload;

export type WorkflowRequest = {
  id: string;
  payload: WorkflowPayload;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  decisionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  executionResult?: string;
};

export type PaymentPolicy = {
  perTransactionCap: number;
  dailyCap: number;
  spentToday: number;
  allowlist: string[];
  requireApprovalAbove: number;
};

export type TaskPolicy = {
  allowedCapabilities: string[];
  approvalRequiredCapabilities: string[];
  blockedCapabilities: string[];
};

export type PolicyDecision = {
  outcome: "allow" | "approval_required" | "deny";
  reason: string;
};

export type AuditEvent = {
  id: string;
  requestId: string;
  type:
    | "request_created"
    | "policy_allowed"
    | "approval_requested"
    | "approved"
    | "rejected"
    | "denied"
    | "execution_started"
    | "execution_succeeded"
    | "execution_failed";
  actor: string;
  timestamp: string;
  summary: string;
};

export type ExecutionAdapter = {
  execute(request: WorkflowRequest): Promise<{ ok: boolean; message: string }>;
};

export type WorkflowSnapshot = {
  requests: WorkflowRequest[];
  events: AuditEvent[];
};
