import "server-only";

import type {
  VoiceCallRequest,
  VoiceExecutionUpdate,
  VoiceSubmission,
} from "../contracts";
import { normalizeExecutionId } from "../execution-id";
import {
  KnownProviderError,
  UnknownSubmissionError,
  type VoiceProvider,
} from "./provider.server";

const BOLNA_API_BASE = "https://api.bolna.ai";

type BolnaTransport = (
  input: RequestInfo | URL,
  init?: RequestInit
) => Promise<Response>;

function parseObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

export function createBolnaProvider({
  apiKey,
  agentId,
  baseUrl = BOLNA_API_BASE,
  fromPhoneNumber,
  fetcher = fetch,
}: {
  apiKey: string;
  agentId: string;
  baseUrl?: string;
  fromPhoneNumber?: string | null;
  fetcher?: BolnaTransport;
}): VoiceProvider {
  const base = baseUrl.replace(/\/$/, "");
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };

  return {
    async getExecution(executionId: string): Promise<VoiceExecutionUpdate> {
      if (!normalizeExecutionId(executionId)) {
        throw new KnownProviderError("invalid_execution_id");
      }

      let response: Response;
      try {
        response = await fetcher(
          `${base}/executions/${encodeURIComponent(executionId)}`,
          {
            cache: "no-store",
            headers: { Authorization: headers.Authorization },
            method: "GET",
            redirect: "error",
            signal: AbortSignal.timeout(10_000),
          }
        );
      } catch (error) {
        // biome-ignore lint/style/useErrorCause: the typed error constructor forwards this as Error.cause
        throw new KnownProviderError("provider_unavailable", error);
      }
      if (!response.ok) {
        throw new KnownProviderError(`provider_http_${response.status}`);
      }

      let raw: unknown;
      try {
        raw = await response.json();
      } catch (error) {
        // biome-ignore lint/style/useErrorCause: the typed error constructor forwards this as Error.cause
        throw new KnownProviderError("invalid_provider_response", error);
      }

      const body = parseObject(raw);
      const providerExecutionId = normalizeExecutionId(body?.id);
      if (!body || !providerExecutionId || typeof body.status !== "string") {
        throw new KnownProviderError("invalid_provider_response");
      }

      return {
        executionId: providerExecutionId,
        raw,
        status: body.status,
        timestamp:
          typeof body.updated_at === "string" ? body.updated_at : undefined,
      };
    },
    name: "bolna",
    async submitCall(input: VoiceCallRequest): Promise<VoiceSubmission> {
      if (!/^\+[1-9]\d{7,14}$/.test(input.phoneNumber)) {
        throw new KnownProviderError("invalid_recipient_number");
      }

      let response: Response;
      try {
        response = await fetcher(`${base}/call`, {
          body: JSON.stringify({
            agent_id: agentId,
            ...(fromPhoneNumber ? { from_phone_number: fromPhoneNumber } : {}),
            recipient_phone_number: input.phoneNumber,
            user_data: input.userData,
          }),
          cache: "no-store",
          headers,
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(15_000),
        });
      } catch (error) {
        // Do not retry POST /call; the provider may have accepted it.
        // biome-ignore lint/style/useErrorCause: the typed error constructor forwards this as Error.cause
        throw new UnknownSubmissionError(error);
      }

      if (response.status >= 500) {
        throw new UnknownSubmissionError();
      }
      if (!response.ok) {
        throw new KnownProviderError(`provider_http_${response.status}`);
      }

      let body: Record<string, unknown> | null = null;
      try {
        body = parseObject(await response.json());
      } catch (error) {
        // biome-ignore lint/style/useErrorCause: the typed error constructor forwards this as Error.cause
        throw new UnknownSubmissionError(error);
      }

      const executionId = normalizeExecutionId(body?.execution_id ?? body?.id);
      const status = body?.status;
      if (
        !executionId ||
        typeof status !== "string" ||
        !status.trim() ||
        status.length > 64
      ) {
        throw new UnknownSubmissionError();
      }

      return { executionId, status };
    },
  };
}
