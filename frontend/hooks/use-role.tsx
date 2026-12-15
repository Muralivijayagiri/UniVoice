"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import {
  isRoleId,
  ROLE_PREFERENCE_COOKIE,
  ROLE_PREFERENCE_MAX_AGE_SECONDS,
  ROLE_PREFERENCE_STORAGE_KEY,
  resolveRole,
} from "@/lib/role-preference";
import {
  DEFAULT_ROLE,
  type RoleId,
  UNIVERSITY_ROLES,
  type UniversityRole,
} from "@/lib/roles";

type RoleContextValue = {
  selectedRole: UniversityRole;
  setSelectedRole: (role: UniversityRole) => void;
  setRoleById: (id: RoleId) => void;
  roles: UniversityRole[];
};

const RoleContext = createContext<RoleContextValue | null>(null);

function persistRoleId(roleId: RoleId) {
  try {
    localStorage.setItem(ROLE_PREFERENCE_STORAGE_KEY, roleId);
  } catch {
    // Ignore localStorage access restrictions in private/incognito mode.
  }

  try {
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    // biome-ignore lint/suspicious/noDocumentCookie: the layout reads this cookie server-side for hydration
    document.cookie = `${ROLE_PREFERENCE_COOKIE}=${roleId}; path=/; max-age=${ROLE_PREFERENCE_MAX_AGE_SECONDS}; samesite=lax${secure}`;
  } catch {
    // Ignore cookie restrictions; the in-memory state still works.
  }
}

export function RoleProvider({
  children,
  initialRoleId = DEFAULT_ROLE.id,
}: {
  children: ReactNode;
  initialRoleId?: RoleId;
}) {
  // The server renders this role from the preference cookie, so the first
  // client render agrees with the server HTML and no hydration mismatch occurs.
  const [selectedRole, setSelectedRoleState] = useState<UniversityRole>(() =>
    resolveRole(initialRoleId)
  );

  const setSelectedRole = useCallback((role: UniversityRole) => {
    setSelectedRoleState(role);
    persistRoleId(role.id);
  }, []);

  const setRoleById = useCallback((id: RoleId) => {
    if (!isRoleId(id)) {
      return;
    }
    const matchingRole = UNIVERSITY_ROLES.find((role) => role.id === id);
    if (matchingRole) {
      setSelectedRoleState(matchingRole);
      persistRoleId(matchingRole.id);
    }
  }, []);

  const value = useMemo(
    () => ({
      roles: UNIVERSITY_ROLES,
      selectedRole,
      setRoleById,
      setSelectedRole,
    }),
    [selectedRole, setRoleById, setSelectedRole]
  );

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole() {
  const context = useContext(RoleContext);
  if (!context) {
    throw new Error("useRole must be used within a RoleProvider");
  }
  return context;
}
