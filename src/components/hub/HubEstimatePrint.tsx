"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import {
  ESTIMATE_DEPTS,
  ESTIMATE_DEPT_LABEL,
  computeEstimateTotals,
  formatWon,
  issuerLabel,
  lineAmount,
  sectionSubtotal,
  type HubEstimateRecord,
} from "@/lib/hub/estimate-shared";

type Props = {
  estimate: HubEstimateRecord;
};

export function HubEstimatePrint({ estimate }: Props) {
  const printRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const totals = computeEstimateTotals(
    estimate.payload,
    estimate.overheadRate,
    estimate.profitRate,
    estimate.vatRate,
    estimate.discountAmount,
  );

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  const handleDownloadPdf = useCallback(async () => {
    const el = printRef.current;
    if (!el) return;
    setBusy(true);
    try {
      const html2canvas = (await import("html2canvas")).default;
      const { jsPDF } = await import("jspdf");
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        windowWidth: 900,
      });
      const img = canvas.toDataURL("image/jpeg", 0.92);
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const imgWidth = pageWidth;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;
      pdf.addImage(img, "JPEG", 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(img, "JPEG", 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }
      const name = `${estimate.estimateNo || "estimate"}.pdf`;
      pdf.save(name);
    } catch (err) {
      console.error(err);
      alert(
        "PDF 생성에 실패했습니다. 브라우저 인쇄(PDF로 저장)를 이용해 주세요.",
      );
    } finally {
      setBusy(false);
    }
  }, [estimate.estimateNo]);

  const issuer = estimate.issuer;

  return (
    <div className="space-y-4">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/hub/estimates/${estimate.id}`}
          className="text-sm text-accent"
        >
          ← 견적 상세
        </Link>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={busy}
            className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-bg disabled:opacity-60"
          >
            {busy ? "PDF 만드는 중…" : "PDF 다운로드"}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="rounded-md border border-line px-3 py-1.5 text-sm text-fg-muted"
          >
            인쇄 / PDF로 저장
          </button>
        </div>
      </div>

      <div
        ref={printRef}
        className="mx-auto max-w-[900px] bg-white p-6 text-black shadow-sm print:shadow-none sm:p-8"
      >
        <header className="space-y-1 border-b border-black pb-4 text-center">
          <h1 className="text-2xl font-bold tracking-widest">
            총 괄 &nbsp; 견 적 서
          </h1>
          <p className="text-xs text-neutral-600">
            INTEGRATED AV &amp; LIGHTING PRODUCTION QUOTATION (음향 · 영상 ·
            조명 통합)
          </p>
          {estimate.isCompetitive ? (
            <p className="text-xs font-medium text-neutral-800">※ 대비견적</p>
          ) : null}
        </header>

        <div className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <th className="w-24 border border-neutral-300 bg-neutral-50 px-2 py-1 text-left font-medium">
                  견적번호
                </th>
                <td className="border border-neutral-300 px-2 py-1">
                  {estimate.estimateNo}
                </td>
              </tr>
              <tr>
                <th className="border border-neutral-300 bg-neutral-50 px-2 py-1 text-left font-medium">
                  견적일자
                </th>
                <td className="border border-neutral-300 px-2 py-1">
                  {estimate.quoteDate}
                </td>
              </tr>
              <tr>
                <th className="border border-neutral-300 bg-neutral-50 px-2 py-1 text-left font-medium">
                  수신처
                </th>
                <td className="border border-neutral-300 px-2 py-1">
                  {estimate.recipient}
                </td>
              </tr>
              <tr>
                <th className="border border-neutral-300 bg-neutral-50 px-2 py-1 text-left font-medium">
                  건명
                </th>
                <td className="border border-neutral-300 px-2 py-1">
                  {estimate.title}
                </td>
              </tr>
              <tr>
                <th className="border border-neutral-300 bg-neutral-50 px-2 py-1 text-left font-medium">
                  행사일시
                </th>
                <td className="border border-neutral-300 px-2 py-1">
                  {estimate.eventDates}
                </td>
              </tr>
              <tr>
                <th className="border border-neutral-300 bg-neutral-50 px-2 py-1 text-left font-medium">
                  행사장소
                </th>
                <td className="border border-neutral-300 px-2 py-1">
                  {estimate.eventPlace}
                </td>
              </tr>
            </tbody>
          </table>

          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <th className="w-24 border border-neutral-300 bg-neutral-50 px-2 py-1 text-left font-medium">
                  등록번호
                </th>
                <td className="border border-neutral-300 px-2 py-1">
                  {issuer?.bizNo || "(사업자등록번호)"}
                </td>
              </tr>
              <tr>
                <th className="border border-neutral-300 bg-neutral-50 px-2 py-1 text-left font-medium">
                  상호
                </th>
                <td className="border border-neutral-300 px-2 py-1">
                  {issuerLabel(issuer)}
                </td>
              </tr>
              <tr>
                <th className="border border-neutral-300 bg-neutral-50 px-2 py-1 text-left font-medium">
                  사업장
                </th>
                <td className="border border-neutral-300 px-2 py-1">
                  {issuer?.address}
                </td>
              </tr>
              <tr>
                <th className="border border-neutral-300 bg-neutral-50 px-2 py-1 text-left font-medium">
                  업태/종목
                </th>
                <td className="border border-neutral-300 px-2 py-1">
                  {issuer?.bizType}
                </td>
              </tr>
              <tr>
                <th className="border border-neutral-300 bg-neutral-50 px-2 py-1 text-left font-medium">
                  연락처
                </th>
                <td className="border border-neutral-300 px-2 py-1">
                  {issuer?.contact}
                </td>
              </tr>
              <tr>
                <th className="border border-neutral-300 bg-neutral-50 px-2 py-1 text-left font-medium">
                  유효/결제
                </th>
                <td className="border border-neutral-300 px-2 py-1">
                  {issuer?.validityNote}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="mt-4 border border-black px-3 py-2 text-sm font-semibold">
          총 견적금액 (부가가치세 포함):{" "}
          <span className="tabular-nums">{formatWon(totals.grandTotal)}원</span>
        </p>

        <table className="mt-4 w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-neutral-100">
              <th className="border border-neutral-300 px-1 py-1">구분</th>
              <th className="border border-neutral-300 px-1 py-1">부문 및 내역</th>
              <th className="border border-neutral-300 px-1 py-1">금액 (원)</th>
            </tr>
          </thead>
          <tbody>
            {ESTIMATE_DEPTS.map((dept) => (
              <tr key={dept}>
                <td className="border border-neutral-300 px-1 py-1">
                  {ESTIMATE_DEPT_LABEL[dept]}
                </td>
                <td className="border border-neutral-300 px-1 py-1">
                  {ESTIMATE_DEPT_LABEL[dept]} 부문 직접경비
                </td>
                <td className="border border-neutral-300 px-1 py-1 text-right tabular-nums">
                  {formatWon(totals.deptDirect[dept])}
                </td>
              </tr>
            ))}
            <tr>
              <td colSpan={2} className="border border-neutral-300 px-1 py-1">
                직접경비 총계
              </td>
              <td className="border border-neutral-300 px-1 py-1 text-right tabular-nums">
                {formatWon(totals.directTotal)}
              </td>
            </tr>
            <tr>
              <td colSpan={2} className="border border-neutral-300 px-1 py-1">
                일반관리비 ({Math.round(estimate.overheadRate * 1000) / 10}%)
              </td>
              <td className="border border-neutral-300 px-1 py-1 text-right tabular-nums">
                {formatWon(totals.overhead)}
              </td>
            </tr>
            <tr>
              <td colSpan={2} className="border border-neutral-300 px-1 py-1">
                기업이윤 ({Math.round(estimate.profitRate * 1000) / 10}%)
              </td>
              <td className="border border-neutral-300 px-1 py-1 text-right tabular-nums">
                {formatWon(totals.profit)}
              </td>
            </tr>
            <tr>
              <td colSpan={2} className="border border-neutral-300 px-1 py-1">
                공급가액 합계 (VAT 별도)
              </td>
              <td className="border border-neutral-300 px-1 py-1 text-right tabular-nums">
                {formatWon(totals.supply)}
              </td>
            </tr>
            <tr>
              <td colSpan={2} className="border border-neutral-300 px-1 py-1">
                부가가치세 (VAT)
              </td>
              <td className="border border-neutral-300 px-1 py-1 text-right tabular-nums">
                {formatWon(totals.vat)}
              </td>
            </tr>
            <tr>
              <td colSpan={2} className="border border-neutral-300 px-1 py-1">
                원단위 절사 / 특별 할인
              </td>
              <td className="border border-neutral-300 px-1 py-1 text-right tabular-nums">
                {formatWon(totals.discount)}
              </td>
            </tr>
            <tr className="font-semibold">
              <td colSpan={2} className="border border-neutral-300 px-1 py-1">
                최종 견적총액 (부가가치세 포함)
              </td>
              <td className="border border-neutral-300 px-1 py-1 text-right tabular-nums">
                {formatWon(totals.grandTotal)}
              </td>
            </tr>
          </tbody>
        </table>

        {ESTIMATE_DEPTS.map((dept) => (
          <section key={dept} className="mt-8 break-inside-avoid">
            <h2 className="mb-2 border-b border-black pb-1 text-sm font-bold">
              {ESTIMATE_DEPT_LABEL[dept]} 상세
            </h2>
            {estimate.payload.departments[dept].sections.map((section) => {
              const activeItems = section.items.filter(
                (i) => i.enabled && lineAmount(i) > 0,
              );
              if (activeItems.length === 0) return null;
              return (
                <div key={section.id} className="mb-3">
                  <h3 className="mb-1 text-[11px] font-semibold">
                    {section.title}
                  </h3>
                  <table className="w-full border-collapse text-[10px]">
                    <thead>
                      <tr className="bg-neutral-50">
                        <th className="border border-neutral-300 px-1 py-0.5 text-left">
                          품명
                        </th>
                        <th className="border border-neutral-300 px-1 py-0.5">
                          단위
                        </th>
                        <th className="border border-neutral-300 px-1 py-0.5">
                          수량
                        </th>
                        <th className="border border-neutral-300 px-1 py-0.5">
                          일수
                        </th>
                        <th className="border border-neutral-300 px-1 py-0.5">
                          단가
                        </th>
                        <th className="border border-neutral-300 px-1 py-0.5">
                          금액
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeItems.map((line) => (
                        <tr key={line.id}>
                          <td className="border border-neutral-300 px-1 py-0.5">
                            {line.name}
                          </td>
                          <td className="border border-neutral-300 px-1 py-0.5 text-center">
                            {line.unit}
                          </td>
                          <td className="border border-neutral-300 px-1 py-0.5 text-right tabular-nums">
                            {line.qty}
                          </td>
                          <td className="border border-neutral-300 px-1 py-0.5 text-right tabular-nums">
                            {line.days}
                          </td>
                          <td className="border border-neutral-300 px-1 py-0.5 text-right tabular-nums">
                            {formatWon(line.unitPrice)}
                          </td>
                          <td className="border border-neutral-300 px-1 py-0.5 text-right tabular-nums">
                            {formatWon(lineAmount(line))}
                          </td>
                        </tr>
                      ))}
                      <tr>
                        <td
                          colSpan={5}
                          className="border border-neutral-300 px-1 py-0.5 text-right"
                        >
                          소계
                        </td>
                        <td className="border border-neutral-300 px-1 py-0.5 text-right tabular-nums font-medium">
                          {formatWon(sectionSubtotal(section))}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              );
            })}
          </section>
        ))}

        {estimate.notes ? (
          <section className="mt-6 text-xs">
            <h2 className="mb-1 font-semibold">특기사항</h2>
            <p className="whitespace-pre-wrap">{estimate.notes}</p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
