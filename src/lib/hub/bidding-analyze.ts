/**
 * 참여선택 공고 분석 파이프라인 (첨부 텍스트 → AI → 결과 저장).
 */

import {
  attachmentsFromNoticeSnapshot,
  extractBidAttachmentTexts,
  fetchBidAttachments,
  type BidAttachmentMeta,
} from "@/lib/hub/bidding-attachments";
import { analyzeBidWithAi } from "@/lib/hub/bidding-ai";
import {
  formatBidBudget,
  formatBidDateTime,
  type BidBizType,
} from "@/lib/hub/bidding-shared";
import {
  getBidCompanyProfile,
  getBidNoticeById,
  saveBidAnalysisResult,
  setBidAnalysisStatus,
} from "@/lib/hub/bidding";

export type AnalyzeRunResult = {
  ok: boolean;
  message: string;
};

export async function runBidAnalysis(noticeId: string): Promise<AnalyzeRunResult> {
  const notice = await getBidNoticeById(noticeId);
  if (!notice) {
    return { ok: false, message: "공고를 찾을 수 없습니다." };
  }

  await setBidAnalysisStatus(noticeId, "running");

  try {
    let attachments: BidAttachmentMeta[] = [];
    try {
      attachments = await fetchBidAttachments({
        bidNtceNo: notice.bidNtceNo,
        bidNtceOrd: notice.bidNtceOrd,
        bizType: notice.bizType as BidBizType,
      });
    } catch {
      attachments = [];
    }

    if (attachments.length === 0 && notice.rawSnapshot) {
      attachments = attachmentsFromNoticeSnapshot(notice.rawSnapshot);
    }

    const extracted = await extractBidAttachmentTexts(attachments);
    const profile = await getBidCompanyProfile();

    let ai;
    try {
      ai = await analyzeBidWithAi({
        title: notice.title,
        agency: notice.dminsttNm || notice.ntceInsttNm,
        region: notice.regionLabel,
        budgetLabel: formatBidBudget(notice.budgetAmount ?? notice.presmptPrice),
        deadline: formatBidDateTime(notice.bidClseDt),
        extractedText: extracted.text,
        extractNote: extracted.note,
        profile,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "AI 분석 실패";
      await saveBidAnalysisResult({
        noticeId,
        status: "failed",
        extractOk: extracted.ok,
        extractNote: extracted.note,
        extractedText: extracted.text,
        attachmentMeta: attachments,
        error: msg,
      });
      return { ok: false, message: msg };
    }

    await saveBidAnalysisResult({
      noticeId,
      status: "done",
      extractOk: extracted.ok,
      extractNote: extracted.note,
      extractedText: extracted.text,
      attachmentMeta: attachments,
      qualifyOk: ai.qualifyOk,
      qualifySummary: ai.qualifySummary,
      taskSummary: ai.taskSummary,
      scheduleSummary: ai.scheduleSummary,
      docsChecklist: ai.docsChecklist,
      docsChecklistMd: ai.docsChecklistMd,
      proposalOutline: ai.proposalOutline,
      proposalDraftMd: ai.proposalDraftMd,
      provider: ai.provider,
      model: ai.model,
      error: "",
    });

    return {
      ok: true,
      message: extracted.ok
        ? "분석 완료"
        : `분석 완료 (추출 주의: ${extracted.note})`,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "분석 중 오류";
    await setBidAnalysisStatus(noticeId, "failed", msg);
    return { ok: false, message: msg };
  }
}
