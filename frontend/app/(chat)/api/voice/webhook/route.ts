import { timingSafeEqual } from "node:crypto";
import { getVoiceRuntimeConfig } from "@/lib/voice/config.server";
import { digestValue, encryptVoiceValue } from "@/lib/voice/crypto.server";
import { normalizeExecutionId } from "@/lib/voice/execution-id";
import { persistWebhook } from "@/lib/voice/repository.server";

function constantTimeSecretMatch(provided: string, expected: string) {
  const providedBytes = Buffer.from(provided);
  const expectedBytes = Buffer.from(expected);
  return (
    providedBytes.length === expectedBytes.length &&
    timingSafeEqual(providedBytes, expectedBytes)
  );
}

export async function POST(request: Request) {
  const expectedSecret = process.env.UNIVOICE_WEBHOOK_SECRET?.trim();
  if (!expectedSecret || expectedSecret.length < 32) {
    return Response.json(
      { error: "Webhook ingress is not configured." },
      { status: 503 }
    );
  }
  if (!process.env.POSTGRES_URL?.trim()) {
    return Response.json(
      { error: "Webhook persistence is unavailable; configure POSTGRES_URL." },
      { status: 503 }
    );
  }
  if (!getVoiceRuntimeConfig().encryptionConfigured) {
    return Response.json(
      {
        error:
          "Webhook encryption requires AUTH_SECRET with at least 32 characters.",
      },
      { status: 503 }
    );
  }

  const providedSecret = request.headers.get("X-UniVoice-Webhook-Secret") ?? "";
  if (!constantTimeSecretMatch(providedSecret, expectedSecret)) {
    return Response.json(
      { error: "Webhook authentication failed." },
      { status: 401 }
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 1_048_576) {
    return Response.json(
      { error: "Webhook payload is too large." },
      { status: 413 }
    );
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return Response.json(
      { error: "Webhook payload is invalid." },
      { status: 400 }
    );
  }
  if (Buffer.byteLength(rawBody, "utf8") > 1_048_576) {
    return Response.json(
      { error: "Webhook payload is too large." },
      { status: 413 }
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json(
      { error: "Webhook payload is invalid." },
      { status: 400 }
    );
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return Response.json(
      { error: "Webhook payload is invalid." },
      { status: 400 }
    );
  }

  const body = payload as Record<string, unknown>;
  const executionId =
    normalizeExecutionId(body.execution_id) ?? normalizeExecutionId(body.id);
  const status =
    (typeof body.status === "string" && body.status) ||
    (typeof body.state === "string" && body.state) ||
    null;
  const rawEventTime =
    (typeof body.updated_at === "string" && body.updated_at) ||
    (typeof body.timestamp === "string" && body.timestamp) ||
    null;
  const parsedEventTime = rawEventTime ? new Date(rawEventTime) : null;
  const providerEventAt =
    parsedEventTime && Number.isFinite(parsedEventTime.getTime())
      ? parsedEventTime
      : null;

  try {
    const accepted = await persistWebhook({
      encryptedPayload: encryptVoiceValue(payload),
      executionId:
        executionId && executionId.length <= 256 ? executionId : null,
      payloadDigest: digestValue(payload),
      providerEventAt,
      status: status && status.length <= 64 ? status : null,
    });
    return Response.json(
      { accepted: true, duplicate: !accepted },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch {
    return Response.json(
      { error: "Webhook receipt could not be persisted." },
      { status: 503 }
    );
  }
}
