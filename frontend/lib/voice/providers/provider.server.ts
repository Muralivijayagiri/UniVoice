import "server-only";

import type {
  VoiceCallRequest,
  VoiceExecutionUpdate,
  VoiceSubmission,
} from "../contracts";

export interface VoiceProvider {
  getExecution?: (executionId: string) => Promise<VoiceExecutionUpdate>;
  readonly name: "mock" | "bolna";
  submitCall: (input: VoiceCallRequest) => Promise<VoiceSubmission>;
}

export class KnownProviderError extends Error {
  readonly code: string;

  constructor(code: string, cause?: unknown) {
    super(
      "Voice provider rejected the call request.",
      cause === undefined ? undefined : { cause }
    );
    this.code = code;
  }
}

export class UnknownSubmissionError extends Error {
  readonly code = "submission_unknown";

  constructor(cause?: unknown) {
    super(
      "The provider submission outcome is unknown.",
      cause === undefined ? undefined : { cause }
    );
  }
}
