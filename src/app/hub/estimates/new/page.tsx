import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { HubEstimateForm } from "@/components/hub/HubEstimateForm";
import { HubEstimateIssuerQuickAdd } from "@/components/hub/HubEstimateIssuerQuickAdd";
import { getHubAuthSession } from "@/lib/hub/profile";
import {
  buildDefaultPayload,
  defaultRates,
  listMockIssuers,
  nextEstimateNo,
  todayQuoteDate,
} from "@/lib/hub/estimate-shared";
import { listEstimateIssuers } from "@/lib/hub/estimates";

export default async function HubEstimateNewPage() {
  await connection();
  const session = await getHubAuthSession();

  if (!session.authConfigured || !session.signedIn) {
    redirect("/login");
  }
  if (session.role !== "admin") {
    redirect("/hub/estimates");
  }

  const { issuers, error } = await listEstimateIssuers();
  const list = issuers.length > 0 ? issuers : listMockIssuers();
  const rates = defaultRates();

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Link
          href="/hub/estimates"
          className="text-sm text-accent transition-opacity hover:opacity-80"
        >
          ← 견적 목록
        </Link>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          견적 작성
        </h1>
        <p className="max-w-xl text-sm text-fg-muted">
          대기업 기준 음향·영상·조명 통합 서식입니다. 수량·일수·단가를 채운 뒤
          저장하고 PDF·발행으로 이어 가세요.
        </p>
      </div>
      {error ? (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}
      <HubEstimateIssuerQuickAdd />
      <HubEstimateForm
        mode="create"
        issuers={list}
        initialPayload={buildDefaultPayload()}
        initialEstimateNo={nextEstimateNo()}
        initialQuoteDate={todayQuoteDate()}
        initialOverheadRate={rates.overheadRate}
        initialProfitRate={rates.profitRate}
        initialVatRate={rates.vatRate}
      />
    </div>
  );
}
