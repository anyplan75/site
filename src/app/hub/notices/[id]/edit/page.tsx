import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { HubNoticeForm } from "@/components/hub/HubNoticeForm";
import { getHubAuthSession } from "@/lib/hub/profile";
import { getHubNotice } from "@/lib/hub/notices";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function HubNoticeEditPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getHubAuthSession();

  if (!session.authConfigured || !session.signedIn) {
    redirect(`/login?next=/hub/notices/${id}/edit`);
  }

  if (session.role !== "admin") {
    redirect(`/hub/notices/${id}`);
  }

  const { notice, error } = await getHubNotice(id);
  if (error) {
    return (
      <p className="text-sm text-red-400" role="alert">
        {error}
      </p>
    );
  }
  if (!notice) notFound();

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <Link
          href={`/hub/notices/${id}`}
          className="text-sm text-accent transition-opacity hover:opacity-80"
        >
          ← 공지 상세
        </Link>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          공지 수정
        </h1>
        <p className="max-w-xl text-sm text-fg-muted">
          변경 내용은 관리자 세션·RLS로 바로 반영됩니다.
        </p>
      </header>
      <HubNoticeForm mode="edit" notice={notice} />
    </div>
  );
}
