"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import {
  createHubEstimateAction,
  updateHubEstimateAction,
  type EstimateFormState,
} from "@/app/hub/estimates/actions";
import {
  ESTIMATE_DEPTS,
  ESTIMATE_DEPT_LABEL,
  computeEstimateTotals,
  formatWon,
  lineAmount,
  sectionSubtotal,
  type EstimateDept,
  type EstimateIssuer,
  type EstimatePayload,
  type HubEstimateRecord,
} from "@/lib/hub/estimate-shared";
import {
  HUB_VISIBILITIES,
  HUB_VISIBILITY_LABEL,
} from "@/lib/hub/document-shared";

type Props = {
  mode: "create" | "edit";
  estimate?: HubEstimateRecord | null;
  issuers: EstimateIssuer[];
  initialPayload: EstimatePayload;
  initialEstimateNo: string;
  initialQuoteDate: string;
  initialOverheadRate: number;
  initialProfitRate: number;
  initialVatRate: number;
};

const initialState: EstimateFormState = {};

export function HubEstimateForm({
  mode,
  estimate,
  issuers,
  initialPayload,
  initialEstimateNo,
  initialQuoteDate,
  initialOverheadRate,
  initialProfitRate,
  initialVatRate,
}: Props) {
  const action =
    mode === "edit" ? updateHubEstimateAction : createHubEstimateAction;
  const [state, formAction, pending] = useActionState(action, initialState);
  const [, startTransition] = useTransition();

  const primary = issuers.find((i) => i.isPrimary) ?? issuers[0] ?? null;

  const [estimateNo, setEstimateNo] = useState(
    estimate?.estimateNo ?? initialEstimateNo,
  );
  const [title, setTitle] = useState(estimate?.title ?? "");
  const [recipient, setRecipient] = useState(estimate?.recipient ?? "");
  const [eventName, setEventName] = useState(estimate?.eventName ?? "");
  const [eventDates, setEventDates] = useState(estimate?.eventDates ?? "");
  const [eventPlace, setEventPlace] = useState(estimate?.eventPlace ?? "");
  const [quoteDate, setQuoteDate] = useState(
    estimate?.quoteDate ?? initialQuoteDate,
  );
  const [issuerId, setIssuerId] = useState(
    estimate?.issuerId ?? primary?.id ?? "",
  );
  const [isCompetitive, setIsCompetitive] = useState(
    estimate?.isCompetitive ?? false,
  );
  const [visibility, setVisibility] = useState(
    estimate?.visibility ?? "internal",
  );
  const [overheadRate, setOverheadRate] = useState(
    estimate?.overheadRate ?? initialOverheadRate,
  );
  const [profitRate, setProfitRate] = useState(
    estimate?.profitRate ?? initialProfitRate,
  );
  const [vatRate, setVatRate] = useState(estimate?.vatRate ?? initialVatRate);
  const [discountAmount, setDiscountAmount] = useState(
    estimate?.discountAmount ?? 0,
  );
  const [notes, setNotes] = useState(estimate?.notes ?? "");
  const [payload, setPayload] = useState<EstimatePayload>(
    estimate?.payload ?? initialPayload,
  );
  const [activeDept, setActiveDept] = useState<EstimateDept>("audio");

  const totals = useMemo(
    () =>
      computeEstimateTotals(
        payload,
        overheadRate,
        profitRate,
        vatRate,
        discountAmount,
      ),
    [payload, overheadRate, profitRate, vatRate, discountAmount],
  );

  function updateLine(
    dept: EstimateDept,
    sectionId: string,
    lineId: string,
    patch: Partial<{
      qty: number;
      days: number;
      unitPrice: number;
      note: string;
      enabled: boolean;
    }>,
  ) {
    startTransition(() => {
      setPayload((prev) => {
        const next = structuredClone(prev);
        const section = next.departments[dept].sections.find(
          (s) => s.id === sectionId,
        );
        const line = section?.items.find((i) => i.id === lineId);
        if (line) Object.assign(line, patch);
        return next;
      });
    });
  }

  return (
    <form action={formAction} className="space-y-8">
      {mode === "edit" && estimate ? (
        <input type="hidden" name="id" value={estimate.id} />
      ) : null}
      {estimate?.sourceEstimateId ? (
        <input
          type="hidden"
          name="sourceEstimateId"
          value={estimate.sourceEstimateId}
        />
      ) : null}
      <input type="hidden" name="payloadJson" value={JSON.stringify(payload)} />
      <input type="hidden" name="isCompetitive" value={isCompetitive ? "1" : "0"} />

      {state.error ? (
        <p className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-fg">
          {state.error}
        </p>
      ) : null}

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-fg">기본 정보</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1 text-sm">
            <span className="text-fg-muted">견적번호</span>
            <input
              name="estimateNo"
              value={estimateNo}
              onChange={(e) => setEstimateNo(e.target.value)}
              required
              className="w-full rounded-md border border-line bg-bg px-3 py-2 text-fg"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-fg-muted">견적일자</span>
            <input
              name="quoteDate"
              value={quoteDate}
              onChange={(e) => setQuoteDate(e.target.value)}
              className="w-full rounded-md border border-line bg-bg px-3 py-2 text-fg"
            />
          </label>
          <label className="block space-y-1 text-sm sm:col-span-2">
            <span className="text-fg-muted">건명 (제목)</span>
            <input
              name="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="행사명 및 용역명"
              className="w-full rounded-md border border-line bg-bg px-3 py-2 text-fg"
            />
          </label>
          <label className="block space-y-1 text-sm sm:col-span-2">
            <span className="text-fg-muted">수신처</span>
            <input
              name="recipient"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="발주처 / 기관명"
              className="w-full rounded-md border border-line bg-bg px-3 py-2 text-fg"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-fg-muted">행사명</span>
            <input
              name="eventName"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              className="w-full rounded-md border border-line bg-bg px-3 py-2 text-fg"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-fg-muted">행사일시</span>
            <input
              name="eventDates"
              value={eventDates}
              onChange={(e) => setEventDates(e.target.value)}
              placeholder="2026. . . ~ 2026. . . (셋업 포함)"
              className="w-full rounded-md border border-line bg-bg px-3 py-2 text-fg"
            />
          </label>
          <label className="block space-y-1 text-sm sm:col-span-2">
            <span className="text-fg-muted">행사장소</span>
            <input
              name="eventPlace"
              value={eventPlace}
              onChange={(e) => setEventPlace(e.target.value)}
              className="w-full rounded-md border border-line bg-bg px-3 py-2 text-fg"
            />
          </label>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-fg">공급자</h2>
        <label className="block space-y-1 text-sm">
          <span className="text-fg-muted">발행 사업자</span>
          <select
            name="issuerId"
            value={issuerId}
            onChange={(e) => {
              setIssuerId(e.target.value);
              const selected = issuers.find((i) => i.id === e.target.value);
              if (selected && !selected.isPrimary) setIsCompetitive(true);
            }}
            className="w-full rounded-md border border-line bg-bg px-3 py-2 text-fg"
          >
            <option value="">선택</option>
            {issuers.map((i) => (
              <option key={i.id} value={i.id}>
                {i.displayName}
                {i.isPrimary ? " (본사)" : " (대비견적용)"}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-fg">
          <input
            type="checkbox"
            checked={isCompetitive}
            onChange={(e) => setIsCompetitive(e.target.checked)}
          />
          대비견적 (타 사업자 발행본으로 표시)
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-fg-muted">공개 범위</span>
          <select
            name="visibility"
            value={visibility}
            onChange={(e) =>
              setVisibility(e.target.value as typeof visibility)
            }
            className="w-full rounded-md border border-line bg-bg px-3 py-2 text-fg"
          >
            {HUB_VISIBILITIES.map((v) => (
              <option key={v} value={v}>
                {HUB_VISIBILITY_LABEL[v]}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-xl font-semibold text-fg">
            부문별 내역
          </h2>
          <p className="text-sm tabular-nums text-fg-muted">
            직접경비 합계 {formatWon(totals.directTotal)}원
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {ESTIMATE_DEPTS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setActiveDept(d)}
              className={
                activeDept === d
                  ? "rounded-md bg-accent/15 px-3 py-1.5 text-sm font-medium text-accent"
                  : "rounded-md border border-line px-3 py-1.5 text-sm text-fg-muted"
              }
            >
              {ESTIMATE_DEPT_LABEL[d]}{" "}
              <span className="tabular-nums">
                ({formatWon(totals.deptDirect[d])})
              </span>
            </button>
          ))}
        </div>

        <div className="space-y-6">
          {payload.departments[activeDept].sections.map((section) => (
            <div key={section.id} className="space-y-2">
              <h3 className="text-sm font-medium text-fg">{section.title}</h3>
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-xs sm:text-sm">
                  <thead className="text-fg-muted">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-2 font-medium">품명</th>
                      <th className="py-2 pr-2 font-medium">수량</th>
                      <th className="py-2 pr-2 font-medium">일수</th>
                      <th className="py-2 pr-2 font-medium">단가</th>
                      <th className="py-2 pr-2 font-medium">금액</th>
                      <th className="py-2 font-medium">사용</th>
                    </tr>
                  </thead>
                  <tbody>
                    {section.items.map((line) => (
                      <tr key={line.id} className="border-b border-line/60">
                        <td className="max-w-[14rem] py-2 pr-2 align-top">
                          <div className="font-medium text-fg">{line.name}</div>
                          <div className="text-[11px] text-fg-muted line-clamp-2">
                            {line.spec}
                          </div>
                        </td>
                        <td className="py-2 pr-2 align-top">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={line.qty}
                            onChange={(e) =>
                              updateLine(activeDept, section.id, line.id, {
                                qty: Number(e.target.value) || 0,
                              })
                            }
                            className="w-16 rounded border border-line bg-bg px-1 py-1 tabular-nums"
                          />
                        </td>
                        <td className="py-2 pr-2 align-top">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={line.days}
                            onChange={(e) =>
                              updateLine(activeDept, section.id, line.id, {
                                days: Number(e.target.value) || 0,
                              })
                            }
                            className="w-16 rounded border border-line bg-bg px-1 py-1 tabular-nums"
                          />
                        </td>
                        <td className="py-2 pr-2 align-top">
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            value={line.unitPrice}
                            onChange={(e) =>
                              updateLine(activeDept, section.id, line.id, {
                                unitPrice: Number(e.target.value) || 0,
                              })
                            }
                            className="w-28 rounded border border-line bg-bg px-1 py-1 tabular-nums"
                          />
                        </td>
                        <td className="py-2 pr-2 align-top tabular-nums text-fg">
                          {formatWon(lineAmount(line))}
                        </td>
                        <td className="py-2 align-top">
                          <input
                            type="checkbox"
                            checked={line.enabled}
                            onChange={(e) =>
                              updateLine(activeDept, section.id, line.id, {
                                enabled: e.target.checked,
                              })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={4} className="py-2 text-right text-fg-muted">
                        소계
                      </td>
                      <td className="py-2 tabular-nums font-medium text-fg">
                        {formatWon(sectionSubtotal(section))}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-fg">요율·합계</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block space-y-1 text-sm">
            <span className="text-fg-muted">일반관리비 요율</span>
            <input
              name="overheadRate"
              type="number"
              step={0.01}
              min={0}
              value={overheadRate}
              onChange={(e) => setOverheadRate(Number(e.target.value) || 0)}
              className="w-full rounded-md border border-line bg-bg px-3 py-2 tabular-nums text-fg"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-fg-muted">기업이윤 요율</span>
            <input
              name="profitRate"
              type="number"
              step={0.01}
              min={0}
              value={profitRate}
              onChange={(e) => setProfitRate(Number(e.target.value) || 0)}
              className="w-full rounded-md border border-line bg-bg px-3 py-2 tabular-nums text-fg"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-fg-muted">VAT 요율</span>
            <input
              name="vatRate"
              type="number"
              step={0.01}
              min={0}
              value={vatRate}
              onChange={(e) => setVatRate(Number(e.target.value) || 0)}
              className="w-full rounded-md border border-line bg-bg px-3 py-2 tabular-nums text-fg"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-fg-muted">절사/할인 (음수 가능)</span>
            <input
              name="discountAmount"
              type="number"
              step={1}
              value={discountAmount}
              onChange={(e) => setDiscountAmount(Number(e.target.value) || 0)}
              className="w-full rounded-md border border-line bg-bg px-3 py-2 tabular-nums text-fg"
            />
          </label>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-4 border-b border-line py-1">
            <dt className="text-fg-muted">직접경비</dt>
            <dd className="tabular-nums">{formatWon(totals.directTotal)}원</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-line py-1">
            <dt className="text-fg-muted">일반관리비</dt>
            <dd className="tabular-nums">{formatWon(totals.overhead)}원</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-line py-1">
            <dt className="text-fg-muted">기업이윤</dt>
            <dd className="tabular-nums">{formatWon(totals.profit)}원</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-line py-1">
            <dt className="text-fg-muted">공급가액</dt>
            <dd className="tabular-nums">{formatWon(totals.supply)}원</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-line py-1">
            <dt className="text-fg-muted">부가가치세</dt>
            <dd className="tabular-nums">{formatWon(totals.vat)}원</dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-line py-1 font-semibold">
            <dt>최종 견적총액 (VAT 포함)</dt>
            <dd className="tabular-nums text-accent">
              {formatWon(totals.grandTotal)}원
            </dd>
          </div>
        </dl>
      </section>

      <label className="block space-y-1 text-sm">
        <span className="text-fg-muted">특기사항</span>
        <textarea
          name="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={4}
          className="w-full rounded-md border border-line bg-bg px-3 py-2 text-fg"
        />
      </label>

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-bg disabled:opacity-60"
        >
          {pending ? "저장 중…" : mode === "edit" ? "견적 저장" : "견적 만들기"}
        </button>
      </div>
    </form>
  );
}
