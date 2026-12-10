import "server-only";

import { randomUUID } from "node:crypto";
import type { VoiceCallRequest, VoiceSubmission } from "../contracts";
import type { VoiceProvider } from "./provider.server";

export const mockVoiceProvider: VoiceProvider = {
  name: "mock",
  submitCall(_input: VoiceCallRequest): Promise<VoiceSubmission> {
    return Promise.resolve({
      executionId: `mock-${randomUUID()}`,
      status: "queued",
    });
  },
};
