import type {
  PaymentPayload,
  PaymentPolicy,
  PolicyDecision,
  TaskPayload,
  TaskPolicy
} from "./types";

export function evaluatePaymentPolicy(
  payment: PaymentPayload,
  policy: PaymentPolicy
): PolicyDecision {
  if (!payment.recipient.trim()) {
    return { outcome: "deny", reason: "Recipient is required." };
  }
  if (!Number.isFinite(payment.amount) || payment.amount <= 0) {
    return { outcome: "deny", reason: "Amount must be greater than zero." };
  }
  if (payment.amount > policy.perTransactionCap) {
    return {
      outcome: "deny",
      reason: `Amount exceeds the per-transaction cap of $${policy.perTransactionCap}.`
    };
  }
  if (policy.spentToday + payment.amount > policy.dailyCap) {
    return {
      outcome: "deny",
      reason: `This request would exceed the daily cap of $${policy.dailyCap}.`
    };
  }
  if (policy.allowlist.length > 0 && !policy.allowlist.includes(payment.recipient)) {
    return { outcome: "deny", reason: "Recipient is not on the approved allowlist." };
  }
  if (payment.amount > policy.requireApprovalAbove) {
    return { outcome: "approval_required", reason: "Amount is within policy but requires owner approval." };
  }
  return { outcome: "allow", reason: "Request is within the configured payment policy." };
}

export function evaluateTaskPolicy(
  task: TaskPayload,
  policy: TaskPolicy
): PolicyDecision {
  if (!task.title.trim() || !task.description.trim()) {
    return { outcome: "deny", reason: "Task title and description are required." };
  }
  if (policy.blockedCapabilities.includes(task.capability)) {
    return { outcome: "deny", reason: "This capability is blocked by the current policy." };
  }
  if (!policy.allowedCapabilities.includes(task.capability)) {
    return { outcome: "deny", reason: "This agent does not have the requested capability." };
  }
  if (task.risk === "high" || policy.approvalRequiredCapabilities.includes(task.capability)) {
    return { outcome: "approval_required", reason: "This task requires human review before execution." };
  }
  return { outcome: "allow", reason: "Task is within the configured agent permissions." };
}
