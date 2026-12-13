import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { HubEstimateForm } from "@/components/hub/HubEstimateForm";
import { HubEstimateIssuerQuickAdd } from "@/components/hub/HubEstimateIssuerQuickAdd";
import { getHubAuthSession } from "@/lib/hub/profile";
import { defaultRates } from "@/lib/hub/estimate-shared";
import {
  getHubEstimate,
  listEstimateIssuers,
  listMockIssuers,
} from "@/lib/hub/estimates";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function HubEstimateEditPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getHubAuthSession();

  if (!session.authConfigured || !session.signedIn) {
    redirect("/login");
  }
  if (session.role !== "admin") {
    redirect(`/hub/estimates/${id}`);
  }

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

  const rates = defaultRates();
  const list = issuers.length > 0 ? issuers : listMockIssuers();

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Link
          href={`/hub/estimates/${id}`}
          className="text-sm text-accent transition-opacity hover:opacity-80"
        >
          ← 견적 상세
        </Link>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          견적 수정
        </h1>
      </div>
      <HubEstimateIssuerQuickAdd />
      <HubEstimateForm
        mode="edit"
        estimate={estimate}
        issuers={list}
        initialPayload={estimate.payload}
        initialEstimateNo={estimate.estimateNo}
        initialQuoteDate={estimate.quoteDate}
        initialOverheadRate={estimate.overheadRate || rates.overheadRate}
        initialProfitRate={estimate.profitRate || rates.profitRate}
        initialVatRate={estimate.vatRate || rates.vatRate}
      />
    </div>
  );
}
