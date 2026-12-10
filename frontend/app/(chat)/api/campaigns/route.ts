import type { NextRequest } from "next/server";
import {
  databaseUnavailableResponse,
  encryptionUnavailableResponse,
  requireVoiceStaff,
  sameOriginOnly,
} from "@/lib/voice/access.server";
import {
  CampaignDraftError,
  prepareCampaignDraft,
} from "@/lib/voice/campaign-service.server";
import { getVoiceRuntimeConfig } from "@/lib/voice/config.server";
import { createCampaignRequestSchema } from "@/lib/voice/contracts";
import {
  createCampaignDraft,
  listCampaignsForChat,
} from "@/lib/voice/repository.server";

function response(body: Record<string, unknown>, status = 200) {
  return Response.json(body, {
    headers: { "Cache-Control": "no-store, max-age=0" },
    status,
  });
}

export async function GET(request: NextRequest) {
  const access = await requireVoiceStaff();
  if (!access.success) {
    return access.response;
  }
  if (!process.env.POSTGRES_URL?.trim()) {
    return databaseUnavailableResponse();
  }
  if (!getVoiceRuntimeConfig().encryptionConfigured) {
    return encryptionUnavailableResponse();
  }

  const chatId = request.nextUrl.searchParams.get("chatId");
  if (!chatId || !/^[0-9a-f-]{36}$/i.test(chatId)) {
    return response({ error: "A valid chatId is required." }, 400);
  }

  try {
    const campaigns = await listCampaignsForChat(chatId, access.user.id);
    return response({ campaigns });
  } catch {
    return response({ error: "Campaign history is unavailable." }, 503);
  }
}

export async function POST(request: Request) {
  const access = await requireVoiceStaff();
  if (!access.success) {
    return access.response;
  }
  const originResponse = sameOriginOnly(request);
  if (originResponse) {
    return originResponse;
  }
  if (!process.env.POSTGRES_URL?.trim()) {
    return databaseUnavailableResponse();
  }
  if (!getVoiceRuntimeConfig().encryptionConfigured) {
    return encryptionUnavailableResponse();
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 32_768) {
    return response({ error: "Campaign draft is too large." }, 413);
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return response({ error: "Campaign draft is invalid." }, 400);
  }
  if (Buffer.byteLength(rawBody, "utf8") > 32_768) {
    return response({ error: "Campaign draft is too large." }, 413);
  }

  let input: ReturnType<typeof createCampaignRequestSchema.parse>;
  try {
    input = createCampaignRequestSchema.parse(JSON.parse(rawBody));
  } catch {
    return response({ error: "Campaign draft is invalid." }, 400);
  }

  try {
    const prepared = await prepareCampaignDraft(input, access.user.id);
    const campaign = await createCampaignDraft({
      chatId: input.chatId,
      ownerId: access.user.id,
      preview: prepared.preview,
      provider: prepared.provider,
      recipients: prepared.recipients,
      roleId: prepared.roleId,
      snapshot: prepared.snapshot,
    });
    return response({ campaign });
  } catch (error) {
    if (error instanceof CampaignDraftError) {
      return response({ error: error.message }, error.status);
    }
    if (error instanceof Error && "status" in error) {
      return response(
        { error: "Campaign could not be saved." },
        Number(error.status)
      );
    }
    return response({ error: "Campaign could not be saved." }, 503);
  }
}
