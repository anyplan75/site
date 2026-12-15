import { NextResponse } from "next/server";
import { resolveBidExportToken } from "@/lib/hub/bidding";
import { buildBidLocalPackage } from "@/lib/hub/bidding-package";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/secret-env";
import {
  isBidBizType,
  isBidCollectScope,
  isBidStatus,
  type BidAnalysisRecord,
  type BidNoticeRecord,
} from "@/lib/hub/bidding-shared";

const NOTICE_SELECT =
  "id, bid_ntce_no, bid_ntce_ord, biz_type, title, ntce_instt_nm, dminstt_nm, region_label, budget_amount, presmpt_price, bid_ntce_dt, bid_clse_dt, openg_dt, detail_url, notice_url, ntce_kind_nm, bid_methd_nm, cntrct_cncls_mthd_nm, status, collect_scope, assignee_memo, collected_at, updated_at";

/**
 * 로컬 assembler용 패키지 API.
 * ?token=… (단기 토큰, SERVICE_ROLE로 검증)
 * 응답에 고정서류 파일·시크릿 값 없음.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token")?.trim() ?? "";
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "token 쿼리가 필요합니다." },
      { status: 400 },
    );
  }

  if (!isServiceRoleConfigured()) {
    return NextResponse.json(
      { ok: false, error: "서버 내보내기 설정이 없습니다." },
      { status: 503 },
    );
  }

  const noticeId = await resolveBidExportToken(token);
  if (!noticeId) {
    return NextResponse.json(
      { ok: false, error: "토큰이 유효하지 않거나 만료되었습니다." },
      { status: 401 },
    );
  }

  const client = createServiceRoleSupabaseClient();
  const { data: noticeRow } = await client
    .from("hub_bid_notices")
    .select(NOTICE_SELECT)
    .eq("id", noticeId)
    .maybeSingle();

  if (!noticeRow) {
    return NextResponse.json(
      { ok: false, error: "공고를 찾을 수 없습니다." },
      { status: 404 },
    );
  }

  const row = noticeRow as Record<string, unknown>;
  const bizType = String(row.biz_type);
  const status = String(row.status);
  const notice: BidNoticeRecord = {
    id: String(row.id),
    bidNtceNo: String(row.bid_ntce_no),
    bidNtceOrd: String(row.bid_ntce_ord),
    bizType: isBidBizType(bizType) ? bizType : "servc",
    title: String(row.title ?? ""),
    ntceInsttNm: String(row.ntce_instt_nm ?? ""),
    dminsttNm: String(row.dminstt_nm ?? ""),
    regionLabel: String(row.region_label ?? ""),
    budgetAmount:
      row.budget_amount == null ? null : Number(row.budget_amount),
    presmptPrice:
      row.presmpt_price == null ? null : Number(row.presmpt_price),
    bidNtceDt: (row.bid_ntce_dt as string | null) ?? null,
    bidClseDt: (row.bid_clse_dt as string | null) ?? null,
    opengDt: (row.openg_dt as string | null) ?? null,
    detailUrl: String(row.detail_url ?? ""),
    noticeUrl: String(row.notice_url ?? ""),
    ntceKindNm: String(row.ntce_kind_nm ?? ""),
    bidMethdNm: String(row.bid_methd_nm ?? ""),
    cntrctCnclsMthdNm: String(row.cntrct_cncls_mthd_nm ?? ""),
    status: isBidStatus(status) ? status : "new",
    collectScope: isBidCollectScope(String(row.collect_scope ?? ""))
      ? (row.collect_scope as "jeju" | "nationwide_open")
      : "jeju",
    assigneeMemo: String(row.assignee_memo ?? ""),
    collectedAt: String(row.collected_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };

  const { data: analysisRow } = await client
    .from("hub_bid_analyses")
    .select(
      "notice_id, status, extract_ok, extract_note, extracted_text, attachment_meta, qualify_ok, qualify_summary, task_summary, schedule_summary, docs_checklist, docs_checklist_md, proposal_outline, proposal_draft_md, provider, model, error, updated_at",
    )
    .eq("notice_id", noticeId)
    .maybeSingle();

  let analysis: BidAnalysisRecord | null = null;
  if (analysisRow) {
    const a = analysisRow as Record<string, unknown>;
    analysis = {
      noticeId: String(a.notice_id),
      status: a.status as BidAnalysisRecord["status"],
      extractOk: Boolean(a.extract_ok),
      extractNote: String(a.extract_note ?? ""),
      extractedText: String(a.extracted_text ?? ""),
      attachmentMeta: Array.isArray(a.attachment_meta) ? a.attachment_meta : [],
      qualifyOk: a.qualify_ok == null ? null : Boolean(a.qualify_ok),
      qualifySummary: String(a.qualify_summary ?? ""),
      taskSummary: String(a.task_summary ?? ""),
      scheduleSummary: String(a.schedule_summary ?? ""),
      docsChecklist: a.docs_checklist ?? {},
      docsChecklistMd: String(a.docs_checklist_md ?? ""),
      proposalOutline: String(a.proposal_outline ?? ""),
      proposalDraftMd: String(a.proposal_draft_md ?? ""),
      provider: String(a.provider ?? ""),
      model: String(a.model ?? ""),
      error: String(a.error ?? ""),
      updatedAt: String(a.updated_at ?? ""),
    };
  }

  const pkg = buildBidLocalPackage(notice, analysis);
  return NextResponse.json({ ok: true, package: pkg });
}
