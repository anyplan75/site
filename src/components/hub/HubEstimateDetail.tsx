"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  cloneCompetitiveEstimateAction,
  deleteHubEstimateAction,
  publishHubEstimateAction,
  type EstimateFormState,
} from "@/app/hub/estimates/actions";
import {
  ESTIMATE_DEPT_LABEL,
  ESTIMATE_STATUS_LABEL,
  computeEstimateTotals,
  formatWon,
  issuerLabel,
  type EstimateIssuer,
  type HubEstimateRecord,
} from "@/lib/hub/estimate-shared";
import {
  HUB_VISIBILITIES,
  HUB_VISIBILITY_LABEL,
} from "@/lib/hub/document-shared";
import { canManageContent } from "@/lib/hub/roles";
import { useHubRole } from "@/components/hub/HubRoleContext";

type Props = {
  estimate: HubEstimateRecord;
  issuers: EstimateIssuer[];
  mode: "mock" | "authenticated";
};

const emptyState: EstimateFormState = {};

export function HubEstimateDetail({ estimate, issuers, mode }: Props) {
  const { role } = useHubRole();
  const canEdit = canManageContent(role) && mode === "authenticated";
  const totals = computeEstimateTotals(
    estimate.payload,
    estimate.overheadRate,
    estimate.profitRate,
    estimate.vatRate,
    estimate.discountAmount,
  );

  const [publishState, publishAction, publishPending] = useActionState(
    publishHubEstimateAction,
    emptyState,
  );
  const [cloneState, cloneAction, clonePending] = useActionState(
    cloneCompetitiveEstimateAction,
    emptyState,
  );
  const [wantCompetitive, setWantCompetitive] = useState(false);
  const competitiveChoices = issuers.filter((i) => i.id !== estimate.issuerId);

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Link
          href="/hub/estimates"
          className="text-sm text-accent transition-opacity hover:opacity-80"
        >
          ← 견적 목록
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
              {estimate.title}
            </h1>
            <p className="text-sm text-fg-muted">
              {estimate.estimateNo}
              {" · "}
              {ESTIMATE_STATUS_LABEL[estimate.status]}
              {estimate.isCompetitive ? " · 대비견적" : ""}
              {" · "}
              {HUB_VISIBILITY_LABEL[estimate.visibility]}
              {" · "}
              {estimate.updated}
            </p>
          </div>
          <p className="text-xl font-semibold tabular-nums text-accent">
            {formatWon(totals.grandTotal)}원
          </p>
        </div>
      </div>

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-fg-muted">공급자</dt>
          <dd className="text-fg">{issuerLabel(estimate.issuer)}</dd>
        </div>
        <div>
          <dt className="text-fg-muted">수신처</dt>
          <dd className="text-fg">{estimate.recipient || "—"}</dd>
        </div>
        <div>
          <dt className="text-fg-muted">행사일시</dt>
          <dd className="text-fg">{estimate.eventDates || "—"}</dd>
        </div>
        <div>
          <dt className="text-fg-muted">행사장소</dt>
          <dd className="text-fg">{estimate.eventPlace || "—"}</dd>
        </div>
      </dl>

      <section className="space-y-2">
        <h2 className="font-display text-lg font-semibold text-fg">부문 소계</h2>
        <ul className="space-y-1 text-sm">
          {(["audio", "video", "lighting"] as const).map((d) => (
            <li key={d} className="flex justify-between gap-4 border-b border-line py-1">
              <span className="text-fg-muted">{ESTIMATE_DEPT_LABEL[d]}</span>
              <span className="tabular-nums">
                {formatWon(totals.deptDirect[d])}원
              </span>
            </li>
          ))}
          <li className="flex justify-between gap-4 py-1 font-medium">
            <span>직접경비 합계</span>
            <span className="tabular-nums">
              {formatWon(totals.directTotal)}원
            </span>
          </li>
        </ul>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link
          href={`/hub/estimates/${estimate.id}/print`}
          className="rounded-md border border-accent px-3 py-1.5 text-sm text-accent"
        >
          PDF 미리보기·저장
        </Link>
        {estimate.documentId ? (
          <Link
            href={`/hub/docs/${estimate.documentId}`}
            className="rounded-md border border-line px-3 py-1.5 text-sm text-fg-muted"
          >
            발행 문서 열기
          </Link>
        ) : null}
        {canEdit ? (
          <Link
            href={`/hub/estimates/${estimate.id}/edit`}
            className="rounded-md border border-line px-3 py-1.5 text-sm text-fg-muted"
          >
            수정
          </Link>
        ) : null}
      </div>

      {canEdit ? (
        <section className="space-y-4 rounded-md border border-line p-4">
          <h2 className="font-display text-lg font-semibold text-fg">발행</h2>
          <p className="text-sm text-fg-muted">
            문서함 「견적」 분류로 등록합니다. PDF 파일을 올리면 Storage에
            저장되고, 비우면 인쇄용 페이지 링크로 등록됩니다.
          </p>
          {publishState.error ? (
            <p className="text-sm text-red-600">{publishState.error}</p>
          ) : null}
          <form action={publishAction} className="space-y-3">
            <input type="hidden" name="id" value={estimate.id} />
            <label className="block space-y-1 text-sm">
              <span className="text-fg-muted">공개 범위</span>
              <select
                name="visibility"
                defaultValue={estimate.visibility}
                className="w-full rounded-md border border-line bg-bg px-3 py-2"
              >
                {HUB_VISIBILITIES.map((v) => (
                  <option key={v} value={v}>
                    {HUB_VISIBILITY_LABEL[v]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-sm">
              <span className="text-fg-muted">PDF 파일 (선택)</span>
              <input
                type="file"
                name="pdf"
                accept="application/pdf"
                className="block w-full text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={publishPending}
              className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-bg disabled:opacity-60"
            >
              {publishPending
                ? "발행 중…"
                : estimate.status === "published"
                  ? "다시 발행"
                  : "발행"}
            </button>
          </form>
        </section>
      ) : null}

      {canEdit ? (
        <section className="space-y-4 rounded-md border border-line p-4">
          <h2 className="font-display text-lg font-semibold text-fg">
            대비견적
          </h2>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={wantCompetitive}
              onChange={(e) => setWantCompetitive(e.target.checked)}
            />
            타 사업자 견적 바로 생성
          </label>
          {wantCompetitive ? (
            <form action={cloneAction} className="space-y-3">
              <input type="hidden" name="sourceId" value={estimate.id} />
              {cloneState.error ? (
                <p className="text-sm text-red-600">{cloneState.error}</p>
              ) : null}
              <label className="block space-y-1 text-sm">
                <span className="text-fg-muted">대비 사업자</span>
                <select
                  name="issuerId"
                  required
                  defaultValue={competitiveChoices[0]?.id ?? ""}
                  className="w-full rounded-md border border-line bg-bg px-3 py-2"
                >
                  {competitiveChoices.length === 0 ? (
                    <option value="">등록된 타 사업자가 없습니다</option>
                  ) : (
                    competitiveChoices.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.displayName}
                      </option>
                    ))
                  )}
                </select>
              </label>
              <p className="text-xs text-fg-muted">
                동일 내역·요율을 복제하고 새 견적번호로 초안을 엽니다. 타
                사업자는 견적 작성 화면의 공급자 목록에서 추가할 수 있습니다.
              </p>
              <button
                type="submit"
                disabled={clonePending || competitiveChoices.length === 0}
                className="rounded-md border border-accent px-4 py-2 text-sm text-accent disabled:opacity-60"
              >
                {clonePending ? "생성 중…" : "대비견적 생성"}
              </button>
            </form>
          ) : null}
        </section>
      ) : null}

      {canEdit ? (
        <form action={deleteHubEstimateAction}>
          <input type="hidden" name="id" value={estimate.id} />
          <button
            type="submit"
            className="text-sm text-fg-muted underline-offset-2 hover:underline"
            onClick={(e) => {
              if (!confirm("이 견적을 삭제할까요?")) e.preventDefault();
            }}
          >
            견적 삭제
          </button>
        </form>
      ) : null}
    </div>
  );
}
