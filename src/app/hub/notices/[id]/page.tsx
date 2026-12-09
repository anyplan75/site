import { notFound, redirect } from "next/navigation";
import { HubNoticeDetail } from "@/components/hub/HubNoticeDetail";
import { getHubAuthSession } from "@/lib/hub/profile";
import { getMockNotice } from "@/lib/hub/notice-shared";
import { getHubNotice } from "@/lib/hub/notices";
import { canSeeNotices } from "@/lib/hub/roles";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function HubNoticeDetailPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const role = session.role ?? "staff";
    if (!canSeeNotices(role)) {
      redirect("/hub");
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

    return <HubNoticeDetail mode="authenticated" notice={notice} />;
  }

  const mock = getMockNotice(id, session.role ?? "staff");
  if (!mock) notFound();
  return <HubNoticeDetail mode="mock" notice={mock} />;
}
