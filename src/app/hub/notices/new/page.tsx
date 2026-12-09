import Link from "next/link";
import { redirect } from "next/navigation";
import { HubNoticeForm } from "@/components/hub/HubNoticeForm";
import { getHubAuthSession } from "@/lib/hub/profile";

export default async function HubNoticeNewPage() {
  const session = await getHubAuthSession();

  if (!session.authConfigured || !session.signedIn) {
    redirect("/login?next=/hub/notices/new");
  }

  if (session.role !== "admin") {
    redirect("/hub/notices");
  }

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <Link
          href="/hub/notices"
          className="text-sm text-accent transition-opacity hover:opacity-80"
        >
          ← 공지 목록
        </Link>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          새 공지 작성
        </h1>
        <p className="max-w-xl text-sm text-fg-muted">
          관리자 세션으로 저장됩니다. SERVICE_ROLE 키는 쓰지 않습니다.
        </p>
      </header>
      <HubNoticeForm mode="create" />
    </div>
  );
}
