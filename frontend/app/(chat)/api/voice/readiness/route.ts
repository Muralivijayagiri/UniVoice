import { requireVoiceStaff } from "@/lib/voice/access.server";
import { getPublicVoiceReadiness } from "@/lib/voice/config.server";

export async function GET() {
  const access = await requireVoiceStaff();
  if (!access.success) {
    return access.response;
  }

  return Response.json(getPublicVoiceReadiness(), {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
