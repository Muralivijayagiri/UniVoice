import {
  databaseUnavailableResponse,
  encryptionUnavailableResponse,
  requireVoiceStaff,
  sameOriginOnly,
} from "@/lib/voice/access.server";
import { getVoiceRuntimeConfig } from "@/lib/voice/config.server";
import { approveCampaignRequestSchema } from "@/lib/voice/contracts";
import {
  approveCampaignForOwner,
  CampaignRepositoryError,
  cancelCampaignForOwner,
  getCampaignForOwner,
} from "@/lib/voice/repository.server";

type RouteContext = { params: Promise<{ id: string }> };

function response(body: Record<string, unknown>, status = 200) {
  return Response.json(body, {
    headers: { "Cache-Control": "no-store, max-age=0" },
    status,
  });
}

export async function GET(_request: Request, context: RouteContext) {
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
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return response({ error: "Campaign not found." }, 404);
  }

  try {
    const campaign = await getCampaignForOwner(id, access.user.id);
    return campaign
      ? response({ campaign })
      : response({ error: "Campaign not found." }, 404);
  } catch {
    return response({ error: "Campaign is unavailable." }, 503);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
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
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return response({ error: "Campaign not found." }, 404);
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 1024) {
    return response({ error: "Campaign action is invalid." }, 413);
  }
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return response({ error: "Campaign action is invalid." }, 400);
  }
  if (Buffer.byteLength(rawBody, "utf8") > 1024) {
    return response({ error: "Campaign action is invalid." }, 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return response({ error: "Campaign action is invalid." }, 400);
  }

  try {
    if (approveCampaignRequestSchema.safeParse(body).success) {
      return response({
        campaign: await approveCampaignForOwner(id, access.user.id),
      });
    }
    if (
      body &&
      typeof body === "object" &&
      "action" in body &&
      body.action === "cancel"
    ) {
      return response({
        campaign: await cancelCampaignForOwner(id, access.user.id),
      });
    }
    return response({ error: "Campaign action is invalid." }, 400);
  } catch (error) {
    if (error instanceof CampaignRepositoryError) {
      return response({ error: error.code }, error.status);
    }
    return response({ error: "Campaign action could not be completed." }, 503);
  }
}
