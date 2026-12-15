import {
  DEFAULT_ROLE,
  type RoleId,
  UNIVERSITY_ROLES,
  type UniversityRole,
} from "@/lib/roles";

/**
 * Role preference cookie. The server layout reads it so the first HTML already
 * contains the selected department, which keeps hydration deterministic.
 *
 * This is UI scope only and never authorization.
 */
export const ROLE_PREFERENCE_COOKIE = "univoice_active_department_role";

/** Legacy storage key, still written so existing browser state stays in sync. */
export const ROLE_PREFERENCE_STORAGE_KEY = ROLE_PREFERENCE_COOKIE;

export const ROLE_PREFERENCE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export function isRoleId(value: string | null | undefined): value is RoleId {
  return (
    value !== null &&
    value !== undefined &&
    UNIVERSITY_ROLES.some((role) => role.id === value)
  );
}

export function resolveRoleId(value: string | null | undefined): RoleId {
  return isRoleId(value) ? value : DEFAULT_ROLE.id;
}

export function resolveRole(value: string | null | undefined): UniversityRole {
  const roleId = resolveRoleId(value);
  return UNIVERSITY_ROLES.find((role) => role.id === roleId) ?? DEFAULT_ROLE;
}
