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
import { useHubAppMode } from "@/components/hub/useHubAppMode";
import {
  HUB_ROLE_SECTIONS,
  canManageContent,
  roleBlurb,
  type HubRole,
  type HubRoleSource,
  type HubSection,
} from "@/lib/hub/roles";
import {
  buildDefaultTabPermissionMap,
  viewableSectionsFromMap,
  type HubTabPermissionMap,
} from "@/lib/hub/tab-permissions-shared";

const NAV: { section: HubSection; href: string; label: string }[] = [
  { section: "home", href: "/hub", label: "홈" },
  { section: "notices", href: "/hub/notices", label: "공지" },
  { section: "docs", href: "/hub/docs", label: "문서" },
  { section: "schedule", href: "/hub/schedule", label: "일정" },
  { section: "projects", href: "/hub/projects", label: "프로젝트" },
  { section: "messages", href: "/hub/messages", label: "메시지" },
  { section: "bidding", href: "/hub/bidding", label: "입찰" },
  { section: "onbid", href: "/hub/onbid", label: "온비드" },
  { section: "assistant", href: "/hub/assistant", label: "AI 에이전트" },
  { section: "permissions", href: "/hub/permissions", label: "권한" },
  { section: "admin", href: "/hub/admin", label: "관리" },
];

/** 웹 폰 하단 탭 — 자주 쓰는 진입만 */
const WEB_MOBILE_TAB: { section: HubSection; href: string; label: string }[] = [
  { section: "home", href: "/hub", label: "홈" },
  { section: "messages", href: "/hub/messages", label: "메시지" },
  { section: "schedule", href: "/hub/schedule", label: "일정" },
  { section: "projects", href: "/hub/projects", label: "프로젝트" },
];

/** 앱 고정 탭 — 폰 하단·패드 측면에 항상 표시 */
const APP_TAB: { section: HubSection; href: string; label: string }[] = [
  { section: "home", href: "/hub", label: "홈" },
  { section: "messages", href: "/hub/messages", label: "메시지" },
  { section: "notices", href: "/hub/notices", label: "공지" },
  { section: "schedule", href: "/hub/schedule", label: "일정" },
  { section: "docs", href: "/hub/docs", label: "문서" },
  { section: "assistant", href: "/hub/assistant", label: "AI" },
];

function isActivePath(pathname: string, href: string): boolean {
  return href === "/hub" ? pathname === "/hub" : pathname.startsWith(href);
}

function UnreadBadge({
  label,
  tone = "soft",
}: {
  label: string;
  tone?: "soft" | "solid";
}) {
  const cls =
    tone === "solid"
      ? "rounded bg-accent px-1 text-[9px] font-medium text-bg"
      : "rounded bg-accent/20 px-1 text-[10px] font-medium text-accent";
  return <span className={cls}>{label}</span>;
}

function HubChrome({
  children,
  unreadMessages = 0,
  tabPermissions = null,
  publicSiteHref = "/",
}: {
  children: ReactNode;
  unreadMessages?: number;
  tabPermissions?: HubTabPermissionMap | null;
  publicSiteHref?: string;
}) {
  const pathname = usePathname();
  const isApp = useHubAppMode();
  const {
    role,
    setRole,
    mode,
    email,
    displayName,
    usedStaffFallback,
    roleReadError,
  } = useHubRole();
  const map = tabPermissions ?? buildDefaultTabPermissionMap(role);
  const allowed = new Set(
    tabPermissions
      ? viewableSectionsFromMap(map)
      : HUB_ROLE_SECTIONS[role],
  );
  const navItems = NAV.filter((item) => allowed.has(item.section));
  const appTabs = APP_TAB.filter((item) => allowed.has(item.section));
  const webMobileTabs = WEB_MOBILE_TAB.filter((item) =>
    allowed.has(item.section),
  );
  const isAuth = mode === "authenticated";
  const isMessagesRoute = pathname.startsWith("/hub/messages");
  const unreadLabel =
    unreadMessages > 99 ? "99+" : unreadMessages > 0 ? String(unreadMessages) : "";
  const showAdmin = allowed.has("admin");
  const showProjects = allowed.has("projects");

  if (isApp) {
    return (
      <div className="flex min-h-full flex-1 bg-bg text-fg">
        {/* 패드·큰 화면: 왼쪽 고정 메뉴 */}
        <nav
          className="fixed inset-y-0 left-0 z-40 hidden w-[4.75rem] flex-col border-r border-line bg-bg/95 backdrop-blur-md md:flex lg:w-52"
          style={{ paddingTop: "env(safe-area-inset-top)" }}
          aria-label="허브 앱 메뉴"
        >
          <div className="flex items-center justify-center border-b border-line px-2 py-4 lg:justify-start lg:px-4">
            <Link href="/hub" className="transition-opacity hover:opacity-80">
              <span className="lg:hidden">
                <BrandMark surface="dark" />
              </span>
              <span className="hidden lg:inline">
                <BrandMark surface="dark" />
              </span>
            </Link>
          </div>
          <ul className="flex flex-1 flex-col gap-1 overflow-y-auto px-1.5 py-3 lg:px-3">
            {appTabs.map((item) => {
              const active = isActivePath(pathname, item.href);
              const showUnread =
                item.section === "messages" && Boolean(unreadLabel);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={`flex min-h-12 items-center justify-center gap-2 rounded-md px-2 text-sm transition-colors lg:justify-start lg:px-3 ${
                      active
                        ? "bg-accent-soft text-accent"
                        : "text-fg-muted hover:text-fg"
                    }`}
                  >
                    <span className="font-medium">{item.label}</span>
                    {showUnread ? <UnreadBadge label={unreadLabel} /> : null}
                  </Link>
                </li>
              );
            })}
            {showProjects ? (
              <li>
                <Link
                  href="/hub/projects"
                  className={`flex min-h-11 items-center justify-center gap-2 rounded-md px-2 text-sm transition-colors lg:justify-start lg:px-3 ${
                    isActivePath(pathname, "/hub/projects")
                      ? "bg-accent-soft text-accent"
                      : "text-fg-muted hover:text-fg"
                  }`}
                >
                  <span className="hidden font-medium lg:inline">프로젝트</span>
                  <span className="font-medium lg:hidden">프로젝트</span>
                </Link>
              </li>
            ) : null}
            {showAdmin ? (
              <li>
                <Link
                  href="/hub/admin"
                  className={`flex min-h-11 items-center justify-center gap-2 rounded-md px-2 text-sm transition-colors lg:justify-start lg:px-3 ${
                    isActivePath(pathname, "/hub/admin")
                      ? "bg-accent-soft text-accent"
                      : "text-fg-muted hover:text-fg"
                  }`}
                >
                  관리
                </Link>
              </li>
            ) : null}
          </ul>
          <div className="hidden border-t border-line px-3 py-3 text-xs text-fg-muted lg:block">
            {displayName || email || HUB_ROLE_LABEL[role]}
          </div>
        </nav>

        <div className="flex min-h-full min-w-0 flex-1 flex-col md:pl-[4.75rem] lg:pl-52">
          <header
            className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur-md"
            style={{ paddingTop: "env(safe-area-inset-top)" }}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-6">
              <div className="flex min-w-0 items-center gap-3 md:hidden">
                <Link href="/hub" className="shrink-0 transition-opacity hover:opacity-80">
                  <BrandMark surface="dark" />
                </Link>
                <span className="truncate text-sm text-fg-muted">허브</span>
              </div>
              <div className="hidden text-sm text-fg-muted md:block">
                {HUB_ROLE_LABEL[role]}
              </div>
              <div className="flex shrink-0 items-center gap-3 text-sm">
                {isAuth ? (
                  <>
                    <span className="hidden max-w-[10rem] truncate text-fg-muted sm:inline">
                      {displayName || email}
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
                  <Link
                    href="/login?next=/hub"
                    className="text-fg-muted transition-colors hover:text-fg"
                  >
                    로그인
                  </Link>
                )}
              </div>
            </div>
          </header>

          <div
            className={`mx-auto w-full max-w-5xl flex-1 px-4 md:px-6 ${
              isMessagesRoute ? "py-4" : "py-6"
            } pb-24 md:pb-8`}
          >
            {usedStaffFallback ? (
              <AppStaffFallback roleReadError={roleReadError} />
            ) : null}
            {children}
          </div>
        </div>

        {/* 폰: 하단 고정 탭 */}
        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur-md md:hidden"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          aria-label="허브 앱 탭"
        >
          <ul className="mx-auto flex max-w-5xl items-stretch justify-around px-0.5 py-1">
            {appTabs.map((item) => {
              const active = isActivePath(pathname, item.href);
              const showUnread =
                item.section === "messages" && Boolean(unreadLabel);
              return (
                <li key={item.href} className="min-w-0 flex-1">
                  <Link
                    href={item.href}
                    className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-0.5 text-[11px] font-medium transition-colors ${
                      active ? "text-accent" : "text-fg-muted"
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    {showUnread ? (
                      <span className="absolute right-1/2 top-1 translate-x-5">
                        <UnreadBadge label={unreadLabel} tone="solid" />
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    );
  }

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
                href={publicSiteHref}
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
            className="hidden flex-wrap gap-1 border-t border-line pt-3 sm:flex"
            aria-label="허브 메뉴"
          >
            {navItems.map((item) => {
              const active = isActivePath(pathname, item.href);
              const showUnread =
                item.section === "messages" && Boolean(unreadLabel);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors ${
                    active
                      ? "bg-accent-soft text-accent"
                      : "text-fg-muted hover:text-fg"
                  }`}
                >
                  {item.label}
                  {showUnread ? <UnreadBadge label={unreadLabel} /> : null}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <div
        className={`mx-auto w-full max-w-5xl flex-1 px-5 sm:px-8 ${
          isMessagesRoute ? "py-4 sm:py-8" : "py-8"
        }`}
      >
        {!isMessagesRoute ? (
          <>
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
          </>
        ) : null}
        {usedStaffFallback ? (
          <AppStaffFallback roleReadError={roleReadError} />
        ) : null}
        {children}
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur-md sm:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="모바일 허브 탭"
      >
        <ul className="mx-auto flex max-w-5xl items-stretch justify-around px-1 py-1">
          {webMobileTabs.map((item) => {
            const active = isActivePath(pathname, item.href);
            const showUnread =
              item.section === "messages" && Boolean(unreadLabel);
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  className={`relative flex min-h-12 flex-col items-center justify-center text-xs transition-colors ${
                    active ? "text-accent" : "text-fg-muted"
                  }`}
                >
                  {item.label}
                  {showUnread ? (
                    <span className="absolute right-1/2 top-1 translate-x-4">
                      <UnreadBadge label={unreadLabel} tone="solid" />
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <footer className="hidden border-t border-line px-5 py-6 text-center text-xs text-fg-muted sm:block sm:px-8">
        (주)에니플랜 · 멤버 허브
        {isAuth ? "" : " (미리보기)"}
      </footer>
    </div>
  );
}

function AppStaffFallback({ roleReadError }: { roleReadError?: string | null }) {
  return (
    <div
      className="mb-8 rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-fg-muted"
      role="status"
    >
      <p>
        프로필 역할을 읽지 못해 잠시 「사원」으로 표시합니다. 역할은 JWT·쿠키
        mock이 아니라 profiles(또는 my_hub_profile RPC)에서 읽습니다.
      </p>
      {roleReadError ? (
        <p className="mt-2 break-words font-mono text-xs text-fg">
          원인: {roleReadError}
        </p>
      ) : null}
      <p className="mt-2 text-xs">
        Vercel Production에 <span className="font-mono">SUPABASE_URL</span> +{" "}
        <span className="font-mono">PUBLISHABLE_KEY</span>(또는
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)가 있는지 확인한 뒤 새로고침·필요
        시 재로그인 해 주세요. ANON_KEY는 필수가 아닙니다.
      </p>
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
  unreadMessages?: number;
  /** 서버에서 읽은 탭 권한 — 없으면 역할 기본 */
  tabPermissions?: HubTabPermissionMap | null;
  /** 허브 호스트에서는 https://anyplan.me */
  publicSiteHref?: string;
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
  unreadMessages = 0,
  tabPermissions = null,
  publicSiteHref = "/",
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
      tabPermissions={tabPermissions}
    >
      <HubChrome
        unreadMessages={unreadMessages}
        tabPermissions={tabPermissions}
        publicSiteHref={publicSiteHref}
      >
        {children}
      </HubChrome>
    </HubRoleProvider>
  );
}
