import assert from "node:assert/strict";
import test from "node:test";
import { digestValue } from "@/lib/voice/crypto.server";
import { shouldApplyProviderEvent } from "@/lib/voice/webhook-event";

process.env.AUTH_SECRET =
  "webhook-event-test-secret-with-at-least-32-characters";

test("provider webhook receipts deduplicate identical event payloads", () => {
  const event = {
    agent_id: "agent-test",
    id: 2_026_121_001,
    status: "completed",
    updated_at: "2026-12-10T10:00:00.000Z",
  };

  assert.equal(digestValue(event), digestValue({ ...event }));
  assert.notEqual(
    digestValue(event),
    digestValue({ ...event, status: "failed" })
  );
});

test("first timestamped provider event applies when no prior event exists", () => {
  assert.equal(
    shouldApplyProviderEvent(null, new Date("2026-12-10T10:00:00.000Z")),
    true
  );
});

test("out-of-order provider events cannot replace a newer call status", () => {
  assert.equal(
    shouldApplyProviderEvent(
      new Date("2026-12-10T10:02:00.000Z"),
      new Date("2026-12-10T10:01:00.000Z")
    ),
    false
  );
});

test("equal-time provider events apply and events without timestamps do not", () => {
  const eventAt = new Date("2026-12-10T10:02:00.000Z");

  assert.equal(shouldApplyProviderEvent(eventAt, eventAt), true);
  assert.equal(shouldApplyProviderEvent(eventAt, null), false);
});
