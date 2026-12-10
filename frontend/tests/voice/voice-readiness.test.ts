import assert from "node:assert/strict";
import test from "node:test";
import { getPublicVoiceReadiness } from "@/lib/voice/config.server";
import { mockVoiceProvider } from "@/lib/voice/providers/mock.server";

test("public readiness reports presence only and never returns Bolna credentials", () => {
  const previous = {
    agentId: process.env.BOLNA_AGENT_ID,
    apiKey: process.env.BOLNA_API_KEY,
    versionId: process.env.BOLNA_AGENT_VERSION_ID,
  };
  process.env.BOLNA_API_KEY = "fake-readiness-test-key";
  process.env.BOLNA_AGENT_ID = "fake-agent";
  process.env.BOLNA_AGENT_VERSION_ID = "fake-version";

  try {
    const readiness = getPublicVoiceReadiness();
    assert.equal(readiness.bolnaReady, true);
    assert.equal("bolnaApiKey" in readiness, false);
    assert.equal(
      JSON.stringify(readiness).includes("fake-readiness-test-key"),
      false
    );
  } finally {
    if (previous.apiKey === undefined) {
      delete process.env.BOLNA_API_KEY;
    } else {
      process.env.BOLNA_API_KEY = previous.apiKey;
    }
    if (previous.agentId === undefined) {
      delete process.env.BOLNA_AGENT_ID;
    } else {
      process.env.BOLNA_AGENT_ID = previous.agentId;
    }
    if (previous.versionId === undefined) {
      delete process.env.BOLNA_AGENT_VERSION_ID;
    } else {
      process.env.BOLNA_AGENT_VERSION_ID = previous.versionId;
    }
  }
});

test("mock provider only records a queued simulated submission", async () => {
  const submission = await mockVoiceProvider.submitCall({
    agentId: "mock",
    agentVersionId: "mock",
    language: "en",
    phoneNumber: "masked-number",
    userData: { name: "Synthetic Test Record" },
  });

  assert.equal(submission.status, "queued");
  assert.match(submission.executionId, /^mock-/);
});
