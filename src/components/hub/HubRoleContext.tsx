"use client";

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  HUB_ROLES,
  type HubRole,
  HUB_ROLE_LABEL,
} from "@/lib/hub/roles";

const STORAGE_KEY = "anyplan-hub-role";

type HubRoleContextValue = {
  role: HubRole;
  setRole: (role: HubRole) => void;
};

const HubRoleContext = createContext<HubRoleContextValue | null>(null);

function isHubRole(value: string): value is HubRole {
  return (HUB_ROLES as readonly string[]).includes(value);
}

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readRole(): HubRole {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && isHubRole(saved)) return saved;
  } catch {
    /* localStorage 불가 환경 */
  }
  return "staff";
}

function getServerRole(): HubRole {
  return "staff";
}

export function HubRoleProvider({ children }: { children: ReactNode }) {
  const role = useSyncExternalStore(subscribe, readRole, getServerRole);

  const setRole = useCallback((next: HubRole) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
    emit();
  }, []);

  return (
    <HubRoleContext.Provider value={{ role, setRole }}>
      {children}
    </HubRoleContext.Provider>
  );
}

export function useHubRole() {
  const ctx = useContext(HubRoleContext);
  if (!ctx) {
    throw new Error("useHubRole는 HubRoleProvider 안에서만 쓸 수 있습니다.");
  }
  return ctx;
}

export { HUB_ROLE_LABEL, HUB_ROLES };
