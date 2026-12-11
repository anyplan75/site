/**
 * 로컬 조립용 패키지(JSON+MD). 고정서류 파일은 포함하지 않음.
 */

import type { BidAnalysisRecord, BidNoticeRecord } from "@/lib/hub/bidding-shared";
import { BID_BIZ_LABEL, formatBidBudget, formatBidDateTime } from "@/lib/hub/bidding-shared";

export type BidLocalPackage = {
  version: 1;
  generatedAt: string;
  notice: {
    id: string;
    bidNtceNo: string;
    bidNtceOrd: string;
    bizType: string;
    bizLabel: string;
    title: string;
    agency: string;
    region: string;
    budget: string;
    deadline: string;
    detailUrl: string;
  };
  analysis: {
    status: string;
    qualifyOk: boolean | null;
    qualifySummary: string;
    taskSummary: string;
    scheduleSummary: string;
    docsChecklist: unknown;
    extractNote: string;
  };
  files: {
    path: string;
    content: string;
  }[];
};

export function buildBidLocalPackage(
  notice: BidNoticeRecord,
  analysis: BidAnalysisRecord | null,
): BidLocalPackage {
  const deadline = formatBidDateTime(notice.bidClseDt);
  const folderHint = `${(notice.bidClseDt ?? "").slice(0, 10) || "마감미정"}_${notice.title.slice(0, 40)}`;

  const checklistMd =
    analysis?.docsChecklistMd ||
    `# 제출 서류 점검표\n\n(분석 결과 없음)\n`;
  const proposalMd =
    analysis?.proposalDraftMd ||
    `# 제안서 초안\n\n(분석 결과 없음)\n`;
  const outline = analysis?.proposalOutline || "(목차 없음)";
  const summaryMd = [
    `# ${notice.title}`,
    "",
    `- 공고번호: ${notice.bidNtceNo}-${notice.bidNtceOrd}`,
    `- 업무: ${BID_BIZ_LABEL[notice.bizType]}`,
    `- 기관: ${notice.dminsttNm || notice.ntceInsttNm}`,
    `- 지역: ${notice.regionLabel}`,
    `- 예산: ${formatBidBudget(notice.budgetAmount ?? notice.presmptPrice)}`,
    `- 마감: ${deadline}`,
    `- 원문: ${notice.detailUrl || notice.noticeUrl}`,
    "",
    "## 자격",
    analysis?.qualifySummary || "(없음)",
    "",
    "## 과업 5줄",
    analysis?.taskSummary || "(없음)",
    "",
    "## 일정",
    analysis?.scheduleSummary || "(없음)",
    "",
    "## 첨부 추출",
    analysis?.extractNote || "(없음)",
    "",
    "> 고정서류(사업자등록증 등)는 이 패키지에 없습니다. 로컬 FIXED_DOCS_DIR에서 조립하세요.",
  ].join("\n");

  const meta = {
    folderHint,
    noticeId: notice.id,
    bidNtceNo: notice.bidNtceNo,
    bidNtceOrd: notice.bidNtceOrd,
  };

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    notice: {
      id: notice.id,
      bidNtceNo: notice.bidNtceNo,
      bidNtceOrd: notice.bidNtceOrd,
      bizType: notice.bizType,
      bizLabel: BID_BIZ_LABEL[notice.bizType],
      title: notice.title,
      agency: notice.dminsttNm || notice.ntceInsttNm,
      region: notice.regionLabel,
      budget: formatBidBudget(notice.budgetAmount ?? notice.presmptPrice),
      deadline,
      detailUrl: notice.detailUrl || notice.noticeUrl,
    },
    analysis: {
      status: analysis?.status ?? "none",
      qualifyOk: analysis?.qualifyOk ?? null,
      qualifySummary: analysis?.qualifySummary ?? "",
      taskSummary: analysis?.taskSummary ?? "",
      scheduleSummary: analysis?.scheduleSummary ?? "",
      docsChecklist: analysis?.docsChecklist ?? {},
      extractNote: analysis?.extractNote ?? "",
    },
    files: [
      { path: "00_meta.json", content: JSON.stringify(meta, null, 2) },
      { path: "01_점검표.md", content: checklistMd },
      { path: "01_점검표.json", content: JSON.stringify(analysis?.docsChecklist ?? {}, null, 2) },
      { path: "03_제안서_목차.txt", content: outline },
      { path: "03_제안서_초안.md", content: proposalMd },
      { path: "README.md", content: summaryMd },
      {
        path: "99_원본_링크.txt",
        content: `${notice.detailUrl || notice.noticeUrl}\n`,
      },
    ],
  };
}

export function packageToTextBundle(pkg: BidLocalPackage): string {
  const parts = [
    JSON.stringify(
      {
        version: pkg.version,
        generatedAt: pkg.generatedAt,
        notice: pkg.notice,
        analysis: pkg.analysis,
      },
      null,
      2,
    ),
    "",
    ...pkg.files.map((f) => `\n===== FILE: ${f.path} =====\n${f.content}`),
  ];
  return parts.join("\n");
}
