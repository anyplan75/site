"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/BrandMark";
import {
  HubRoleProvider,
  useHubRole,
  HUB_ROLES,
  HUB_ROLE_LABEL,
} from "@/components/hub/HubRoleContext";
import {
  HUB_ROLE_SECTIONS,
  canManageContent,
  roleBlurb,
  type HubRole,
  type HubRoleSource,
  type HubSection,
} from "@/lib/hub/roles";

const NAV: { section: HubSection; href: string; label: string }[] = [
  { section: "home", href: "/hub", label: "홈" },
  { section: "notices", href: "/hub/notices", label: "공지" },
  { section: "docs", href: "/hub/docs", label: "문서" },
  { section: "schedule", href: "/hub/schedule", label: "일정" },
  { section: "projects", href: "/hub/projects", label: "프로젝트" },
  { section: "admin", href: "/hub/admin", label: "관리" },
];

function HubChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const {
    role,
    setRole,
    mode,
    email,
    displayName,
    usedStaffFallback,
    roleReadError,
  } = useHubRole();
  const allowed = new Set(HUB_ROLE_SECTIONS[role]);
  const navItems = NAV.filter((item) => allowed.has(item.section));
  const isAuth = mode === "authenticated";

  return (
    <div className="flex min-h-full flex-1 flex-col bg-bg text-fg">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-5 py-5 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Link href="/hub" className="transition-opacity hover:opacity-80">
                <BrandMark surface="dark" />
              </Link>
              <span className="hidden text-sm text-fg-muted sm:inline">
                멤버 허브
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <Link
                href="/"
                className="text-fg-muted transition-colors hover:text-fg"
              >
                공개 사이트
              </Link>
              {isAuth ? (
                <>
                  <span className="text-fg-muted">
                    {displayName || email || HUB_ROLE_LABEL[role]}
                    <span className="mx-1.5 text-line">·</span>
                    {HUB_ROLE_LABEL[role]}
                  </span>
                  <form action="/auth/signout" method="post">
                    <button
                      type="submit"
                      className="text-fg-muted transition-colors hover:text-fg"
                    >
                      로그아웃
                    </button>
                  </form>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="text-fg-muted transition-colors hover:text-fg"
                  >
                    로그인
                  </Link>
                  <label className="flex items-center gap-2 text-fg-muted">
                    <span className="sr-only">역할 전환</span>
                    <select
                      className="rounded-md border border-line bg-bg-elevated px-2.5 py-1.5 text-sm text-fg outline-none focus:border-accent"
                      value={role}
                      onChange={(e) =>
                        setRole(e.target.value as (typeof HUB_ROLES)[number])
                      }
                      aria-label="미리보기 역할"
                    >
                      {HUB_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {HUB_ROLE_LABEL[r]}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </div>
          </div>

          <nav
            className="flex flex-wrap gap-1 border-t border-line pt-3"
            aria-label="허브 메뉴"
          >
            {navItems.map((item) => {
              const active =
                item.href === "/hub"
                  ? pathname === "/hub"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                    active
                      ? "bg-accent-soft text-accent"
                      : "text-fg-muted hover:text-fg"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl flex-1 px-5 py-8 sm:px-8">
        <p className="mb-6 max-w-2xl text-sm leading-relaxed text-fg-muted">
          {roleBlurb(role)}
          {canManageContent(role) ? (
            <>
              {" "}
              <span className="text-accent">
                쓰기·관리 안내가 함께 표시됩니다.
              </span>
            </>
          ) : null}
        </p>
        <p className="mb-8 text-xs text-fg-muted">
          {isAuth
            ? "로그인된 계정 역할로 메뉴·권한이 적용됩니다."
            : "Auth 시크릿 전에는 위 역할 선택(mock)으로 메뉴·권한 차이만 미리 봅니다. 로그인 성공 시 DB 역할로 바뀝니다."}
        </p>
        {usedStaffFallback ? (
          <div
            className="mb-8 rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-fg-muted"
            role="status"
          >
            <p>
              프로필 역할을 읽지 못해 잠시 「사원」으로 표시합니다. 역할은
              JWT·쿠키 mock이 아니라 profiles(또는 my_hub_profile RPC)에서
              읽습니다.
            </p>
            {roleReadError ? (
              <p className="mt-2 break-words font-mono text-xs text-fg">
                원인: {roleReadError}
              </p>
            ) : null}
            <p className="mt-2 text-xs">
              Vercel Production에{" "}
              <span className="font-mono">SUPABASE_URL</span> +{" "}
              <span className="font-mono">PUBLISHABLE_KEY</span>(또는
              NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)가 있는지 확인한 뒤
              새로고침·필요 시 재로그인 해 주세요. ANON_KEY는 필수가 아닙니다.
            </p>
          </div>
        ) : null}
        {children}
      </div>

      <footer className="border-t border-line px-5 py-6 text-center text-xs text-fg-muted sm:px-8">
        (주)에니플랜 · 멤버 허브
        {isAuth ? "" : " (미리보기)"}
      </footer>
    </div>
  );
}

type HubShellProps = {
  children: ReactNode;
  authRole?: HubRole | null;
  email?: string | null;
  displayName?: string | null;
  signedIn?: boolean;
  authConfigured?: boolean;
  roleSource?: HubRoleSource;
  roleReadError?: string | null;
};

export function HubShell({
  children,
  authRole = null,
  email = null,
  displayName = null,
  signedIn = false,
  authConfigured = false,
  roleSource = "none",
  roleReadError = null,
}: HubShellProps) {
  return (
    <HubRoleProvider
      authRole={authRole}
      email={email}
      displayName={displayName}
      signedIn={signedIn}
      authConfigured={authConfigured}
      roleSource={roleSource}
      roleReadError={roleReadError}
    >
      <HubChrome>{children}</HubChrome>
    </HubRoleProvider>
  );
}
