import type { ExecutionAdapter, WorkflowRequest } from "./types";

export class SimulatedPaymentAdapter implements ExecutionAdapter {
  async execute(request: WorkflowRequest) {
    if (request.payload.kind !== "payment") {
      return { ok: false, message: "Payment adapter received a non-payment request." };
    }
    return {
      ok: true,
      message: `SIMULATED: $${request.payload.amount.toFixed(2)} payment to ${request.payload.recipient} marked complete. No funds moved.`
    };
  }
}

export class SimulatedTaskAdapter implements ExecutionAdapter {
  async execute(request: WorkflowRequest) {
    if (request.payload.kind !== "task") {
      return { ok: false, message: "Task adapter received a non-task request." };
    }
    return {
      ok: true,
      message: `SIMULATED: "${request.payload.title}" completed by ${request.payload.agent}. No external action was performed.`
    };
  }
}
