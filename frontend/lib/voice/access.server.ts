import "server-only";

import { auth } from "@/app/(auth)/auth";
import { isCampaignStaffAllowed } from "./policy";

export type VoiceStaff = { id: string };

export type VoiceAccessResult =
  | { response: Response; success: false }
  | { success: true; user: VoiceStaff };

export async function requireVoiceStaff(): Promise<VoiceAccessResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return {
      response: Response.json(
        { error: "Sign in with an authorized staff account." },
        { status: 401 }
      ),
      success: false,
    };
  }

  if (
    !isCampaignStaffAllowed(
      session.user,
      process.env.UNIVOICE_CAMPAIGN_STAFF_USER_IDS ?? ""
    )
  ) {
    return {
      response: Response.json(
        { error: "This account is not authorized to manage voice campaigns." },
        { status: 403 }
      ),
      success: false,
    };
  }

  return { success: true, user: { id: session.user.id } };
}

export function databaseUnavailableResponse() {
  return Response.json(
    {
      error:
        "Campaign persistence is unavailable. Configure POSTGRES_URL and apply the existing Drizzle migrations, including 0002_voice_campaign_foundation.",
    },
    { status: 503 }
  );
}

export function sameOriginOnly(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) {
    return Response.json(
      { error: "Request origin is required." },
      { status: 403 }
    );
  }

  try {
    if (new URL(origin).origin === new URL(request.url).origin) {
      return null;
    }
  } catch {
    // A malformed Origin header is denied below.
  }

  return Response.json(
    { error: "Cross-origin campaign actions are denied." },
    { status: 403 }
  );
}

export function encryptionUnavailableResponse() {
  return Response.json(
    {
      error:
        "Encrypted campaign storage is unavailable. Configure AUTH_SECRET with at least 32 characters before creating campaigns or accepting webhooks.",
    },
    { status: 503 }
  );
}
