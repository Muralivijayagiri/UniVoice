const EXECUTION_ID_PATTERN = /^[A-Za-z0-9_-]{1,256}$/;

export function normalizeExecutionId(value: unknown): string | null {
  let executionId: string;

  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < 0) {
      return null;
    }
    executionId = String(value);
  } else if (typeof value === "string") {
    executionId = value.trim();
  } else {
    return null;
  }

  return EXECUTION_ID_PATTERN.test(executionId) ? executionId : null;
}
