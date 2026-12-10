import assert from "node:assert/strict";
import test from "node:test";
import { createBolnaProvider } from "@/lib/voice/providers/bolna.server";
import {
  KnownProviderError,
  UnknownSubmissionError,
} from "@/lib/voice/providers/provider.server";

const callInput = {
  agentId: "agent-test",
  agentVersionId: "version-test",
  language: "te" as const,
  phoneNumber: "+919876543210",
  userData: { name: "Test Student", roll_number: "TEST-01" },
};

test("Bolna submission sends only the configured immutable agent and recipient snapshot", async () => {
  let requestUrl = "";
  let requestInit: RequestInit | undefined;
  const provider = createBolnaProvider({
    agentId: "agent-test",
    apiKey: "fake-api-key-for-test",
    fetcher: (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return Promise.resolve(
        Response.json({ execution_id: "execution-1", status: "queued" })
      );
    },
  });

  const result = await provider.submitCall(callInput);
  assert.equal(result.executionId, "execution-1");
  assert.equal(result.status, "queued");
  assert.equal(requestUrl, "https://api.bolna.ai/call");
  assert.equal(requestInit?.method, "POST");
  assert.equal(
    new Headers(requestInit?.headers).get("Authorization"),
    "Bearer fake-api-key-for-test"
  );
  assert.deepEqual(JSON.parse(String(requestInit?.body)), {
    agent_id: "agent-test",
    recipient_phone_number: "+919876543210",
    user_data: { name: "Test Student", roll_number: "TEST-01" },
  });
});

test("ambiguous Bolna POST failures are marked unknown and are not retried", async () => {
  let requestCount = 0;
  const provider = createBolnaProvider({
    agentId: "agent-test",
    apiKey: "fake-api-key-for-test",
    fetcher: () => {
      requestCount += 1;
      return Promise.reject(new Error("simulated transport timeout"));
    },
  });

  await assert.rejects(provider.submitCall(callInput), UnknownSubmissionError);
  assert.equal(requestCount, 1);
});

test("invalid phone numbers are rejected before making a provider request", async () => {
  let requestCount = 0;
  const provider = createBolnaProvider({
    agentId: "agent-test",
    apiKey: "fake-api-key-for-test",
    fetcher: () => {
      requestCount += 1;
      return Promise.resolve(Response.json({}));
    },
  });

  await assert.rejects(
    provider.submitCall({ ...callInput, phoneNumber: "masked-number" }),
    KnownProviderError
  );
  assert.equal(requestCount, 0);
});

test("execution polling accepts Bolna's numeric execution ID and preserves status", async () => {
  let requestUrl = "";
  const provider = createBolnaProvider({
    agentId: "agent-test",
    apiKey: "fake-api-key-for-test",
    fetcher: (input, init) => {
      requestUrl = String(input);
      assert.equal(init?.method, "GET");
      return Promise.resolve(
        Response.json({
          id: 2_026_121_001,
          status: "new-provider-state",
          updated_at: "2026-12-01T10:00:00.000Z",
        })
      );
    },
  });

  assert.ok(provider.getExecution);
  const result = await provider.getExecution("execution-2");
  assert.equal(requestUrl, "https://api.bolna.ai/executions/execution-2");
  assert.equal(result?.executionId, "2026121001");
  assert.equal(result?.status, "new-provider-state");
  assert.equal(result?.timestamp, "2026-12-01T10:00:00.000Z");
});

test("call submission normalizes a numeric execution ID to a string", async () => {
  const provider = createBolnaProvider({
    agentId: "agent-test",
    apiKey: "fake-api-key-for-test",
    fetcher: () =>
      Promise.resolve(
        Response.json({ execution_id: 2_026_121_002, status: "queued" })
      ),
  });

  const result = await provider.submitCall(callInput);
  assert.equal(result.executionId, "2026121002");
});

test("execution polling rejects unsafe numeric IDs", async () => {
  const provider = createBolnaProvider({
    agentId: "agent-test",
    apiKey: "fake-api-key-for-test",
    fetcher: () =>
      Promise.resolve(
        Response.json({ id: Number.MAX_VALUE, status: "queued" })
      ),
  });

  assert.ok(provider.getExecution);
  await assert.rejects(
    provider.getExecution("execution-3"),
    KnownProviderError
  );
});
