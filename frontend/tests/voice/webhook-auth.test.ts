import assert from "node:assert/strict";
import test from "node:test";

test("webhook ingress rejects an unconfigured, missing, or incorrect secret", async () => {
  const envKeys = [
    "AUTH_SECRET",
    "POSTGRES_URL",
    "UNIVOICE_WEBHOOK_SECRET",
  ] as const;
  const previous = Object.fromEntries(
    envKeys.map((key) => [key, process.env[key]])
  ) as Record<(typeof envKeys)[number], string | undefined>;

  process.env.AUTH_SECRET = "webhook-auth-test-secret-with-32-characters";
  process.env.POSTGRES_URL =
    "postgres://univoice_test:univoice_test@127.0.0.1:5432/univoice_test";

  try {
    const { POST } = await import("@/app/(chat)/api/voice/webhook/route");
    const makeRequest = (secret?: string, body = "{}") =>
      new Request("http://localhost/api/voice/webhook", {
        body,
        headers: secret ? { "X-UniVoice-Webhook-Secret": secret } : undefined,
        method: "POST",
      });

    delete process.env.UNIVOICE_WEBHOOK_SECRET;
    const unconfigured = await POST(makeRequest("any-value"));
    assert.equal(unconfigured.status, 503);

    process.env.UNIVOICE_WEBHOOK_SECRET =
      "expected-webhook-test-secret-with-32-characters";
    const missing = await POST(makeRequest());
    assert.equal(missing.status, 401);

    const incorrect = await POST(makeRequest("incorrect-test-secret"));
    assert.equal(incorrect.status, 401);

    const malformed = await POST(
      makeRequest(
        "expected-webhook-test-secret-with-32-characters",
        "{invalid-json"
      )
    );
    assert.equal(malformed.status, 400);

    const oversized = await POST(
      makeRequest(
        "expected-webhook-test-secret-with-32-characters",
        "x".repeat(1_048_577)
      )
    );
    assert.equal(oversized.status, 413);
  } finally {
    for (const key of envKeys) {
      const value = previous[key];
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
});
