import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { HubShell } from "@/components/hub/HubShell";
import { publicSiteHref } from "@/lib/app-host";
import { countMyUnreadMessages } from "@/lib/hub/messages";
import { getHubAuthSession } from "@/lib/hub/profile";
import { getMyHubTabPermissions } from "@/lib/hub/tab-permissions";

export const metadata: Metadata = {
  title: "멤버 허브",
  description: "에니플랜 멤버용 공지·문서·일정·메시지 허브",
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "에니플랜 허브",
    statusBarStyle: "black-translucent",
  },
  icons: {
    apple: "/brand/anyplan-mark-dark.png",
  },
};

async function HubShellWithAuth({ children }: { children: ReactNode }) {
  const session = await getHubAuthSession();

  // Auth 시크릿이 있는데 세션이 없으면 mock 으로 떨어지지 않고 로그인으로
  if (session.authConfigured && !session.signedIn) {
    redirect("/login?next=/hub");
  }

  let unreadMessages = 0;
  let tabPermissions = null;
  if (session.signedIn) {
    const { total } = await countMyUnreadMessages();
    unreadMessages = total;
    const { map } = await getMyHubTabPermissions(session.role);
    tabPermissions = map;
  }

  const headerStore = await headers();
  const siteHref = publicSiteHref(
    headerStore.get("x-forwarded-host") ?? headerStore.get("host"),
  );

  return (
    <HubShell
      signedIn={session.signedIn}
      authConfigured={session.authConfigured}
      authRole={session.role}
      email={session.email}
      displayName={session.displayName}
      roleSource={session.roleSource}
      roleReadError={session.roleReadError}
      unreadMessages={unreadMessages}
      tabPermissions={tabPermissions}
      publicSiteHref={siteHref}
    >
      {children}
    </HubShell>
  );
}

export default function HubLayout({ children }: LayoutProps<"/hub">) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-full flex-1 items-center justify-center bg-bg text-sm text-fg-muted">
          멤버 허브 불러오는 중…
        </div>
      }
    >
      <HubShellWithAuth>{children}</HubShellWithAuth>
    </Suspense>
  );
}
