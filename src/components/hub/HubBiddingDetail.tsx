"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  createBidExportTokenAction,
  runBidAnalysisAction,
} from "@/app/hub/bidding/actions";
import {
  BID_BIZ_LABEL,
  BID_STATUS_LABEL,
  formatBidBudget,
  formatBidDateTime,
  noticeShortRegion,
  type BidAnalysisRecord,
  type BidNoticeRecord,
} from "@/lib/hub/bidding-shared";
import { packageToTextBundle, buildBidLocalPackage } from "@/lib/hub/bidding-package";

type Props = {
  notice: BidNoticeRecord;
  analysis: BidAnalysisRecord | null;
  mode: "mock" | "authenticated";
};

export function HubBiddingDetail({ notice, analysis, mode }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [flash, setFlash] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);

  function rerunAnalysis() {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", notice.id);
      const res = await runBidAnalysisAction({}, fd);
      setFlash(res.message ?? res.error ?? null);
      router.refresh();
    });
  }

  function mintToken() {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", notice.id);
      const res = await createBidExportTokenAction({}, fd);
      setFlash(res.message ?? res.error ?? null);
      if (res.ok && res.token) setToken(res.token);
    });
  }

  function downloadPackage() {
    const pkg = buildBidLocalPackage(notice, analysis);
    const body = packageToTextBundle(pkg);
    const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nara-bid-${notice.bidNtceNo}-${notice.bidNtceOrd}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const url = notice.detailUrl || notice.noticeUrl;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <p className="text-sm">
        <Link
          href="/hub/bidding"
          className="text-fg-muted underline-offset-2 hover:underline"
        >
          ← 입찰
        </Link>
      </p>

      <header className="space-y-2">
        <p className="text-xs text-fg-muted">
          {BID_BIZ_LABEL[notice.bizType]} · {notice.bidNtceNo}-{notice.bidNtceOrd}{" "}
          · {BID_STATUS_LABEL[notice.status]}
        </p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          {notice.title}
        </h1>
        <p className="text-sm text-fg-muted">
          {notice.dminsttNm || notice.ntceInsttNm} ·{" "}
          {noticeShortRegion(notice)} ·{" "}
          {formatBidBudget(notice.budgetAmount ?? notice.presmptPrice)} · 마감{" "}
          {formatBidDateTime(notice.bidClseDt)}
        </p>
        {url ? (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-accent underline-offset-2 hover:underline"
          >
            나라장터 원문 열기
          </a>
        ) : null}
      </header>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending || mode !== "authenticated"}
          onClick={rerunAnalysis}
          className="rounded-md border border-accent px-3 py-1.5 text-sm text-accent disabled:opacity-40"
        >
          {pending ? "처리 중…" : "분석 다시 실행"}
        </button>
        <button
          type="button"
          onClick={downloadPackage}
          className="rounded-md border border-line px-3 py-1.5 text-sm text-fg"
        >
          로컬 조립용 패키지 다운로드
        </button>
        <button
          type="button"
          disabled={pending || mode !== "authenticated"}
          onClick={mintToken}
          className="rounded-md border border-line px-3 py-1.5 text-sm text-fg disabled:opacity-40"
        >
          토큰 API 발급
        </button>
      </div>

      {flash ? (
        <p className="text-sm text-fg-muted" role="status">
          {flash}
        </p>
      ) : null}
      {token ? (
        <p className="break-all rounded-md border border-line p-3 text-xs text-fg-muted">
          토큰(로컬 assembler용): {token}
          <br />
          API: /api/hub/bidding/export?token=…
        </p>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-lg font-medium text-fg">분석 상태</h2>
        <p className="text-sm text-fg-muted">
          {analysis
            ? `${analysis.status}${analysis.provider ? ` · ${analysis.provider}/${analysis.model}` : ""}`
            : "아직 분석 없음 — 참여선택 시 자동 실행"}
        </p>
        {analysis?.error ? (
          <p className="text-sm text-red-400">{analysis.error}</p>
        ) : null}
        {analysis?.extractNote ? (
          <p className="text-sm text-fg-muted">추출: {analysis.extractNote}</p>
        ) : null}
      </section>

      {analysis?.status === "done" ? (
        <>
          <section className="space-y-2">
            <h2 className="text-lg font-medium text-fg">자격</h2>
            <p className="text-sm text-fg">
              {analysis.qualifyOk ? "충족 추정" : "미충족·확인 필요"} —{" "}
              {analysis.qualifySummary}
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-medium text-fg">과업 요약</h2>
            <pre className="whitespace-pre-wrap text-sm text-fg-muted">
              {analysis.taskSummary}
            </pre>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-medium text-fg">일정</h2>
            <pre className="whitespace-pre-wrap text-sm text-fg-muted">
              {analysis.scheduleSummary}
            </pre>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-medium text-fg">서류 점검표</h2>
            <pre className="whitespace-pre-wrap rounded-md border border-line p-3 text-sm text-fg-muted">
              {analysis.docsChecklistMd}
            </pre>
          </section>
          <section className="space-y-2">
            <h2 className="text-lg font-medium text-fg">제안서 목차·초안</h2>
            <pre className="whitespace-pre-wrap text-sm text-fg-muted">
              {analysis.proposalOutline}
            </pre>
            <pre className="whitespace-pre-wrap rounded-md border border-line p-3 text-sm text-fg-muted">
              {analysis.proposalDraftMd}
            </pre>
          </section>
        </>
      ) : null}

      <p className="text-xs text-fg-muted">
        사업자등록증·통장사본 등 민감 고정서류는 서버에 없습니다. 패키지의
        fixed 힌트로 로컬에서만 조립하세요.
      </p>
    </div>
  );
}
