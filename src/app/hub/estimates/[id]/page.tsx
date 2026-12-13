import { notFound, redirect } from "next/navigation";
import { HubEstimateDetail } from "@/components/hub/HubEstimateDetail";
import { getHubAuthSession } from "@/lib/hub/profile";
import {
  getHubEstimate,
  getMockEstimate,
  listEstimateIssuers,
  listMockIssuers,
} from "@/lib/hub/estimates";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function HubEstimateDetailPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const [{ estimate, error }, { issuers }] = await Promise.all([
      getHubEstimate(id),
      listEstimateIssuers(),
    ]);
    if (!estimate) {
      if (error) {
        return (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
            {error}
          </p>
        );
      }
      notFound();
    }
    return (
      <HubEstimateDetail
        mode="authenticated"
        estimate={estimate}
        issuers={issuers.length > 0 ? issuers : listMockIssuers()}
      />
    );
  }

  if (!session.authConfigured) {
    const mock = getMockEstimate(id);
    if (!mock) notFound();
    return (
      <HubEstimateDetail
        mode="mock"
        estimate={mock}
        issuers={listMockIssuers()}
      />
    );
  }

  redirect("/login");
}
