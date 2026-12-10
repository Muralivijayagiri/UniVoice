export function shouldApplyProviderEvent(
  lastProviderEventAt: Date | null,
  incomingEventAt: Date | null
) {
  return Boolean(
    incomingEventAt &&
      (!lastProviderEventAt || lastProviderEventAt <= incomingEventAt)
  );
}
