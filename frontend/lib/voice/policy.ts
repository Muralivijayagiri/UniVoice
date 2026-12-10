export type CampaignSessionUser = { id: string; type: "guest" | "regular" };

export function isCampaignStaffAllowed(
  user: CampaignSessionUser,
  configuredIds: string
) {
  if (user.type !== "regular") {
    return false;
  }
  const allowedIds = new Set(
    configuredIds
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
  );
  return allowedIds.has(user.id);
}
