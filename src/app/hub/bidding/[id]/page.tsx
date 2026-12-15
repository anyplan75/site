import { notFound } from "next/navigation";
import { HubBiddingDetail } from "@/components/hub/HubBiddingDetail";
import { getBidAnalysis, getBidNoticeById } from "@/lib/hub/bidding";
import { listMockBidNotices } from "@/lib/hub/bidding-presets.server";
import { getHubAuthSession } from "@/lib/hub/profile";

type Props = { params: Promise<{ id: string }> };

export default async function HubBiddingDetailPage({ params }: Props) {
  const { id } = await params;
  const session = await getHubAuthSession();

  if (!session.signedIn) {
    const mock = listMockBidNotices().find((n) => n.id === id);
    if (!mock) notFound();
    return <HubBiddingDetail notice={mock} analysis={null} mode="mock" />;
  }

  const notice = await getBidNoticeById(id);
  if (!notice) notFound();
  const analysis = await getBidAnalysis(id);

  return (
    <HubBiddingDetail
      notice={notice}
      analysis={analysis}
      mode="authenticated"
    />
  );
}
