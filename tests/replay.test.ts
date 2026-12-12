import test from "node:test";
import assert from "node:assert/strict";
import { parseEventLine, prepareDelivery, signBody } from "../src/replay.ts";

const SECRET = "local-test-secret";
const EVENT_LINE = JSON.stringify({
  id: "evt_01",
  type: "invoice.paid",
  payload: { invoice: "inv_123", amount: 4200 },
});

test("signBody binds the timestamp to the body", () => {
  const first = signBody(EVENT_LINE, SECRET, 1_700_000_000);
  const second = signBody(EVENT_LINE, SECRET, 1_700_000_001);
  assert.match(first, /^sha256=[a-f0-9]{64}$/);
  assert.notEqual(first, second);
});

test("signBody is deterministic for the same inputs", () => {
  assert.equal(
    signBody(EVENT_LINE, SECRET, 1_700_000_000),
    signBody(EVENT_LINE, SECRET, 1_700_000_000),
  );
});

test("parseEventLine accepts an object with a payload", () => {
  const event = parseEventLine(EVENT_LINE, 4);
  assert.equal(event.id, "evt_01");
  assert.equal(event.type, "invoice.paid");
  assert.deepEqual(event.payload, { invoice: "inv_123", amount: 4200 });
});

test("parseEventLine rejects invalid JSON with a line number", () => {
  assert.throws(() => parseEventLine("{", 9), /line 9: invalid JSON/);
});

test("parseEventLine rejects a missing payload", () => {
  assert.throws(() => parseEventLine('{"id":"evt_02"}', 12), /line 12: missing payload/);
});

test("parseEventLine rejects arrays", () => {
  assert.throws(() => parseEventLine("[]", 3), /line 3: event must be a JSON object/);
});

test("parseEventLine rejects empty lines with a line number", () => {
  assert.throws(() => parseEventLine("   ", 5), /line 5: empty event/);
});

test("prepareDelivery trims line endings and adds signature headers", () => {
  const delivery = prepareDelivery(`${EVENT_LINE}\r\n`, SECRET, 1_700_000_000_000, 2);
  assert.equal(delivery.body, EVENT_LINE);
  assert.equal(delivery.headers["content-type"], "application/json");
  assert.equal(delivery.headers["x-hook-id"], "evt_01");
  assert.equal(delivery.headers["x-hook-event"], "invoice.paid");
  assert.equal(delivery.headers["x-hook-timestamp"], "1700000000");
  assert.equal(
    delivery.headers["x-hook-signature"],
    signBody(EVENT_LINE, SECRET, 1_700_000_000),
  );
});

test("prepareDelivery omits optional headers when values are absent", () => {
  const line = JSON.stringify({ payload: { ok: true } });
  const delivery = prepareDelivery(line, SECRET, 1_700_000_000_000, 1);
  assert.equal(delivery.headers["x-hook-id"], undefined);
  assert.equal(delivery.headers["x-hook-event"], undefined);
});
