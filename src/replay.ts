import { createHmac } from "node:crypto";

export interface WebhookEvent {
  id?: string;
  type?: string;
  payload: unknown;
  [key: string]: unknown;
}

export interface PreparedDelivery {
  body: string;
  headers: Record<string, string>;
  event: WebhookEvent;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseEventLine(line: string, lineNumber = 0): WebhookEvent {
  const body = line.trim();
  if (body.length === 0) {
    throw new Error(`line ${lineNumber}: empty event`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    throw new Error(`line ${lineNumber}: invalid JSON`);
  }
  if (!isRecord(parsed)) {
    throw new Error(`line ${lineNumber}: event must be a JSON object`);
  }
  if (!("payload" in parsed)) {
    throw new Error(`line ${lineNumber}: missing payload`);
  }
  return parsed as WebhookEvent;
}

export function signBody(body: string, secret: string, timestampSeconds: number): string {
  const digest = createHmac("sha256", secret)
    .update(`${timestampSeconds}.${body}`)
    .digest("hex");
  return `sha256=${digest}`;
}

export function prepareDelivery(
  line: string,
  secret: string,
  nowMs = Date.now(),
  lineNumber = 0,
): PreparedDelivery {
  const event = parseEventLine(line, lineNumber);
  const body = line.trim();
  const timestampSeconds = Math.floor(nowMs / 1000);
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-hook-signature": signBody(body, secret, timestampSeconds),
    "x-hook-timestamp": String(timestampSeconds),
  };
  if (typeof event.id === "string" && event.id.length > 0) {
    headers["x-hook-id"] = event.id;
  }
  if (typeof event.type === "string" && event.type.length > 0) {
    headers["x-hook-event"] = event.type;
  }
  return { body, headers, event };
}
