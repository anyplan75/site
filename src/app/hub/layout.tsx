import { Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { HubShell } from "@/components/hub/HubShell";
import { getHubAuthSession } from "@/lib/hub/profile";

export const metadata: Metadata = {
  title: "멤버 허브",
  description: "에니플랜 멤버용 공지·문서·일정 허브",
  robots: { index: false, follow: false },
};

async function HubShellWithAuth({ children }: { children: ReactNode }) {
  const session = await getHubAuthSession();

  return (
    <HubShell
      signedIn={session.signedIn}
      authRole={session.role}
      email={session.email}
      displayName={session.displayName}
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
