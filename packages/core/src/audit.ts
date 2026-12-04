import type { AuditEvent } from "./types";

const makeId = (prefix: string) =>
  `${prefix}_${
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  }`;

const now = () => new Date().toISOString();

export function createAuditEvent(
  requestId: string,
  type: AuditEvent["type"],
  actor: string,
  summary: string
): AuditEvent {
  return {
    id: makeId("evt"),
    requestId,
    type,
    actor,
    timestamp: now(),
    summary,
  };
}

export function sortEventsChronologically(events: AuditEvent[]): AuditEvent[] {
  return [...events].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}
