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

export type HubAuthMode = "mock" | "authenticated";

type HubRoleContextValue = {
  role: HubRole;
  setRole: (role: HubRole) => void;
  /** mock: Auth 없음·개발용 전환 / authenticated: DB 역할 고정 */
  mode: HubAuthMode;
  email: string | null;
  displayName: string | null;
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

function readMockRole(): HubRole {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && isHubRole(saved)) return saved;
  } catch {
    /* localStorage 불가 환경 */
  }
  return "staff";
}

function getServerMockRole(): HubRole {
  return "staff";
}

type ProviderProps = {
  children: ReactNode;
  /** 로그인 성공 시 profiles.role — 있으면 mock 전환 대신 이 역할 사용 */
  authRole?: HubRole | null;
  email?: string | null;
  displayName?: string | null;
  signedIn?: boolean;
};

export function HubRoleProvider({
  children,
  authRole = null,
  email = null,
  displayName = null,
  signedIn = false,
}: ProviderProps) {
  const mockRole = useSyncExternalStore(
    subscribe,
    readMockRole,
    getServerMockRole,
  );

  // 로그인되면 mock 전환 숨김. 프로필 역할 없으면 사원
  const role: HubRole = signedIn ? (authRole ?? "staff") : mockRole;
  const effectiveMode: HubAuthMode = signedIn ? "authenticated" : "mock";

  const setRole = useCallback(
    (next: HubRole) => {
      if (effectiveMode === "authenticated") return;
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* ignore */
      }
      emit();
    },
    [effectiveMode],
  );

  return (
    <HubRoleContext.Provider
      value={{
        role,
        setRole,
        mode: effectiveMode,
        email,
        displayName,
      }}
    >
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
