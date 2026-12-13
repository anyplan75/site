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
  type HubRoleSource,
  HUB_ROLE_LABEL,
} from "@/lib/hub/roles";
import {
  buildDefaultTabPermissionMap,
  resolveTabAccess,
  type HubTabKey,
  type HubTabPermissionMap,
} from "@/lib/hub/tab-permissions-shared";

const STORAGE_KEY = "anyplan-hub-role";

export type HubAuthMode = "mock" | "authenticated";

type HubRoleContextValue = {
  role: HubRole;
  setRole: (role: HubRole) => void;
  /** mock: Auth 없음·개발용 전환 / authenticated: DB 역할 고정(또는 Auth 설정됨) */
  mode: HubAuthMode;
  email: string | null;
  displayName: string | null;
  /** profiles 조회 실패 등으로 사원 폴백 중인지 */
  usedStaffFallback: boolean;
  /** 서버가 알려 준 역할 읽기 실패 원인 (비밀값 없음) */
  roleReadError: string | null;
  /** 탭 보기/수정 (서버 로드 또는 역할 기본) */
  tabPermissions: HubTabPermissionMap;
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
  /** Supabase 시크릿이 있으면 true — 이때는 localStorage mock 을 쓰지 않음 */
  authConfigured?: boolean;
  roleSource?: HubRoleSource;
  roleReadError?: string | null;
  tabPermissions?: HubTabPermissionMap | null;
};

export function HubRoleProvider({
  children,
  authRole = null,
  email = null,
  displayName = null,
  signedIn = false,
  authConfigured = false,
  roleSource = "none",
  roleReadError = null,
  tabPermissions = null,
}: ProviderProps) {
  const mockRole = useSyncExternalStore(
    subscribe,
    readMockRole,
    getServerMockRole,
  );

  // Auth 시크릿이 있으면 mock/localStorage 로 절대 떨어지지 않음
  const useMock = !authConfigured && !signedIn;
  const role: HubRole = signedIn
    ? (authRole ?? "staff")
    : useMock
      ? mockRole
      : "staff";
  const effectiveMode: HubAuthMode = useMock ? "mock" : "authenticated";
  const usedStaffFallback =
    signedIn && (roleSource === "fallback-staff" || authRole == null);
  const resolvedTabs =
    tabPermissions ?? buildDefaultTabPermissionMap(role);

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
        usedStaffFallback,
        roleReadError,
        tabPermissions: resolvedTabs,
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

/** 탭 보기·수정 (덮어쓰기 반영) */
export function useHubTabAccess(tab: HubTabKey) {
  const { tabPermissions } = useHubRole();
  return resolveTabAccess(tabPermissions, tab);
}

export { HUB_ROLE_LABEL, HUB_ROLES };
