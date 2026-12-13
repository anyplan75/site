import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import { createHubDocument } from "@/lib/hub/documents";
import {
  isHubVisibility,
  type HubVisibility,
} from "@/lib/hub/document-shared";
import {
  ESTIMATE_DOC_CATEGORY,
  buildDefaultPayload,
  clonePayload,
  computeEstimateTotals,
  defaultRates,
  isEstimateStatus,
  nextEstimateNo,
  todayQuoteDate,
  type EstimateInput,
  type EstimateIssuer,
  type EstimatePayload,
  type EstimateStatus,
  type HubEstimateRecord,
} from "@/lib/hub/estimate-shared";

export type {
  EstimateInput,
  EstimateIssuer,
  HubEstimateRecord,
} from "@/lib/hub/estimate-shared";
export {
  ESTIMATE_DOC_CATEGORY,
  ESTIMATE_STATUS_LABEL,
  ESTIMATE_STATUSES,
  buildDefaultPayload,
  computeEstimateTotals,
  formatWon,
  getMockEstimate,
  listMockEstimates,
  listMockIssuers,
  nextEstimateNo,
  todayQuoteDate,
} from "@/lib/hub/estimate-shared";

const SQL_HINT =
  "견적 테이블이 없습니다. npm run db:push 로 마이그레이션을 적용했는지 확인해 주세요.";

const EST_SELECT = `
  id, estimate_no, title, status, visibility, issuer_id, is_competitive,
  source_estimate_id, document_id, recipient, event_name, event_dates,
  event_place, quote_date, overhead_rate, profit_rate, vat_rate,
  discount_amount, payload, notes, total_amount, published_at,
  updated_at, created_at,
  issuer:hub_estimate_issuers (
    id, code, display_name, representative, biz_no, address, biz_type,
    contact, validity_note, is_primary, sort_order
  )
`;

type IssuerRow = {
  id: string;
  code: string | null;
  display_name: string;
  representative: string | null;
  biz_no: string | null;
  address: string | null;
  biz_type: string | null;
  contact: string | null;
  validity_note: string | null;
  is_primary: boolean;
  sort_order: number;
};

type EstimateRow = {
  id: string;
  estimate_no: string;
  title: string;
  status: string;
  visibility: string;
  issuer_id: string | null;
  is_competitive: boolean;
  source_estimate_id: string | null;
  document_id: string | null;
  recipient: string | null;
  event_name: string | null;
  event_dates: string | null;
  event_place: string | null;
  quote_date: string | null;
  overhead_rate: number | string;
  profit_rate: number | string;
  vat_rate: number | string;
  discount_amount: number | string;
  payload: EstimatePayload | null;
  notes: string | null;
  total_amount: number | string;
  published_at: string | null;
  updated_at: string;
  created_at: string;
  issuer: IssuerRow | IssuerRow[] | null;
};

async function createBearerClient() {
  const cookieClient = await createServerSupabaseClient();
  const { data, error } = await cookieClient.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error(
      error?.message ||
        "로그인 세션 토큰이 없습니다. 다시 로그인해 주세요.",
    );
  }
  return createAuthedSupabaseClient(token);
}

function toDateLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function mapIssuer(row: IssuerRow | null | undefined): EstimateIssuer | null {
  if (!row) return null;
  return {
    id: row.id,
    code: row.code ?? "",
    displayName: row.display_name,
    representative: row.representative ?? "",
    bizNo: row.biz_no ?? "",
    address: row.address ?? "",
    bizType: row.biz_type ?? "",
    contact: row.contact ?? "",
    validityNote: row.validity_note ?? "",
    isPrimary: Boolean(row.is_primary),
    sortOrder: row.sort_order ?? 100,
  };
}

function unwrapIssuer(
  issuer: IssuerRow | IssuerRow[] | null,
): IssuerRow | null {
  if (!issuer) return null;
  return Array.isArray(issuer) ? (issuer[0] ?? null) : issuer;
}

function asNumber(v: number | string | null | undefined, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function mapRow(row: EstimateRow): HubEstimateRecord | null {
  if (!isHubVisibility(row.visibility)) return null;
  if (!isEstimateStatus(row.status)) return null;
  const payload =
    row.payload && typeof row.payload === "object"
      ? row.payload
      : buildDefaultPayload();
  return {
    id: row.id,
    estimateNo: row.estimate_no,
    title: row.title,
    status: row.status,
    visibility: row.visibility,
    issuerId: row.issuer_id,
    issuer: mapIssuer(unwrapIssuer(row.issuer)),
    isCompetitive: Boolean(row.is_competitive),
    sourceEstimateId: row.source_estimate_id,
    documentId: row.document_id,
    recipient: row.recipient ?? "",
    eventName: row.event_name ?? "",
    eventDates: row.event_dates ?? "",
    eventPlace: row.event_place ?? "",
    quoteDate: row.quote_date ?? "",
    overheadRate: asNumber(row.overhead_rate, 0.05),
    profitRate: asNumber(row.profit_rate, 0.1),
    vatRate: asNumber(row.vat_rate, 0.1),
    discountAmount: asNumber(row.discount_amount, 0),
    payload,
    notes: row.notes ?? "",
    totalAmount: asNumber(row.total_amount, 0),
    publishedAt: row.published_at,
    updated: toDateLabel(row.updated_at),
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  };
}

function tableMissing(error: { message: string; code?: string }) {
  return (
    error.message.includes("schema cache") ||
    error.code === "42P01" ||
    error.message.includes("does not exist") ||
    error.message.includes("hub_estimates")
  );
}

function normalizeInput(input: EstimateInput): {
  ok: true;
  value: Record<string, unknown>;
  totalAmount: number;
} | { ok: false; error: string } {
  const estimateNo = input.estimateNo.trim().slice(0, 40);
  const title = input.title.trim().slice(0, 200);
  if (!estimateNo) return { ok: false, error: "견적번호를 입력해 주세요." };
  if (!title) return { ok: false, error: "건명(제목)을 입력해 주세요." };
  if (!isHubVisibility(input.visibility)) {
    return { ok: false, error: "올바른 공개 범위를 선택해 주세요." };
  }
  const overheadRate = Number(input.overheadRate);
  const profitRate = Number(input.profitRate);
  const vatRate = Number(input.vatRate);
  const discountAmount = Math.round(Number(input.discountAmount) || 0);
  if (![overheadRate, profitRate, vatRate].every((n) => Number.isFinite(n))) {
    return { ok: false, error: "요율 숫자가 올바르지 않습니다." };
  }
  const totals = computeEstimateTotals(
    input.payload,
    overheadRate,
    profitRate,
    vatRate,
    discountAmount,
  );
  return {
    ok: true,
    totalAmount: totals.grandTotal,
    value: {
      estimate_no: estimateNo,
      title,
      visibility: input.visibility,
      issuer_id: input.issuerId || null,
      is_competitive: Boolean(input.isCompetitive),
      source_estimate_id: input.sourceEstimateId || null,
      recipient: input.recipient.trim().slice(0, 200),
      event_name: input.eventName.trim().slice(0, 200),
      event_dates: input.eventDates.trim().slice(0, 200),
      event_place: input.eventPlace.trim().slice(0, 200),
      quote_date: input.quoteDate.trim().slice(0, 80),
      overhead_rate: overheadRate,
      profit_rate: profitRate,
      vat_rate: vatRate,
      discount_amount: discountAmount,
      payload: input.payload,
      notes: input.notes.trim().slice(0, 4000),
      total_amount: totals.grandTotal,
    },
  };
}

export async function listEstimateIssuers(): Promise<{
  issuers: EstimateIssuer[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { issuers: [], error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { issuers: [], error: "로그인이 필요합니다." };
  }
  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_estimate_issuers")
      .select(
        "id, code, display_name, representative, biz_no, address, biz_type, contact, validity_note, is_primary, sort_order",
      )
      .order("sort_order", { ascending: true })
      .order("display_name", { ascending: true });
    if (error) {
      return {
        issuers: [],
        error: tableMissing(error)
          ? SQL_HINT
          : `공급자 목록 실패: ${error.message}`,
      };
    }
    return {
      issuers: (data as IssuerRow[] | null)?.map((r) => mapIssuer(r)!) ?? [],
    };
  } catch (err) {
    unstable_rethrow(err);
    return {
      issuers: [],
      error: err instanceof Error ? err.message : "알 수 없는 오류",
    };
  }
}

export async function listHubEstimates(): Promise<{
  estimates: HubEstimateRecord[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { estimates: [], error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { estimates: [], error: "로그인이 필요합니다." };
  }
  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_estimates")
      .select(EST_SELECT)
      .order("updated_at", { ascending: false });
    if (error) {
      return {
        estimates: [],
        error: tableMissing(error)
          ? SQL_HINT
          : `견적 목록 실패: ${error.message}`,
      };
    }
    const rows = (data as EstimateRow[] | null) ?? [];
    return {
      estimates: rows.map(mapRow).filter((r): r is HubEstimateRecord => !!r),
    };
  } catch (err) {
    unstable_rethrow(err);
    return {
      estimates: [],
      error: err instanceof Error ? err.message : "알 수 없는 오류",
    };
  }
}

export async function getHubEstimate(id: string): Promise<{
  estimate: HubEstimateRecord | null;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { estimate: null, error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { estimate: null, error: "로그인이 필요합니다." };
  }
  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_estimates")
      .select(EST_SELECT)
      .eq("id", id)
      .maybeSingle();
    if (error) {
      return {
        estimate: null,
        error: tableMissing(error)
          ? SQL_HINT
          : `견적 조회 실패: ${error.message}`,
      };
    }
    if (!data) return { estimate: null };
    return { estimate: mapRow(data as EstimateRow) };
  } catch (err) {
    unstable_rethrow(err);
    return {
      estimate: null,
      error: err instanceof Error ? err.message : "알 수 없는 오류",
    };
  }
}

export async function createHubEstimate(input: EstimateInput): Promise<{
  ok: boolean;
  id?: string;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn || session.role !== "admin") {
    return { ok: false, error: "관리자만 견적을 작성할 수 있습니다." };
  }
  const normalized = normalizeInput(input);
  if (!normalized.ok) return { ok: false, error: normalized.error };

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_estimates")
      .insert({
        ...normalized.value,
        status: "draft" satisfies EstimateStatus,
        created_by: session.userId,
        updated_by: session.userId,
      })
      .select("id")
      .maybeSingle();
    if (error) {
      return {
        ok: false,
        error: tableMissing(error)
          ? SQL_HINT
          : error.code === "42501" || error.message.includes("policy")
            ? "견적 등록이 거부되었습니다. 관리자 역할과 RLS를 확인해 주세요."
            : `견적 등록 실패: ${error.message}`,
      };
    }
    if (!data?.id) return { ok: false, error: "견적이 저장되지 않았습니다." };
    return { ok: true, id: data.id as string };
  } catch (err) {
    unstable_rethrow(err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : "알 수 없는 오류",
    };
  }
}

export async function updateHubEstimate(
  id: string,
  input: EstimateInput,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn || session.role !== "admin") {
    return { ok: false, error: "관리자만 견적을 수정할 수 있습니다." };
  }
  const normalized = normalizeInput(input);
  if (!normalized.ok) return { ok: false, error: normalized.error };

  try {
    const supabase = await createBearerClient();
    const { error } = await supabase
      .from("hub_estimates")
      .update({
        ...normalized.value,
        updated_by: session.userId,
      })
      .eq("id", id);
    if (error) {
      return {
        ok: false,
        error: tableMissing(error)
          ? SQL_HINT
          : `견적 수정 실패: ${error.message}`,
      };
    }
    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : "알 수 없는 오류",
    };
  }
}

export async function deleteHubEstimate(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn || session.role !== "admin") {
    return { ok: false, error: "관리자만 견적을 삭제할 수 있습니다." };
  }
  try {
    const supabase = await createBearerClient();
    const { error } = await supabase.from("hub_estimates").delete().eq("id", id);
    if (error) {
      return {
        ok: false,
        error: tableMissing(error)
          ? SQL_HINT
          : `견적 삭제 실패: ${error.message}`,
      };
    }
    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : "알 수 없는 오류",
    };
  }
}

/**
 * 대비견적: 동일 내역을 타 사업자(issuer)로 복제해 새 초안을 만듭니다.
 */
export async function cloneCompetitiveEstimate(
  sourceId: string,
  issuerId: string,
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const { estimate, error } = await getHubEstimate(sourceId);
  if (!estimate) {
    return { ok: false, error: error ?? "원본 견적을 찾을 수 없습니다." };
  }
  if (!issuerId.trim()) {
    return { ok: false, error: "대비견적 사업자를 선택해 주세요." };
  }
  if (estimate.issuerId && estimate.issuerId === issuerId) {
    return {
      ok: false,
      error: "원본과 같은 사업자입니다. 다른 공급자를 골라 주세요.",
    };
  }

  const rates = defaultRates();
  return createHubEstimate({
    estimateNo: nextEstimateNo(),
    title: `[대비] ${estimate.title}`.slice(0, 200),
    visibility: estimate.visibility,
    issuerId,
    isCompetitive: true,
    sourceEstimateId: estimate.id,
    recipient: estimate.recipient,
    eventName: estimate.eventName,
    eventDates: estimate.eventDates,
    eventPlace: estimate.eventPlace,
    quoteDate: todayQuoteDate(),
    overheadRate: estimate.overheadRate || rates.overheadRate,
    profitRate: estimate.profitRate || rates.profitRate,
    vatRate: estimate.vatRate || rates.vatRate,
    discountAmount: estimate.discountAmount,
    payload: clonePayload(estimate.payload),
    notes: estimate.notes,
  });
}

/**
 * 발행: 상태 published + hub_documents(분류 견적)에 PDF(또는 링크) 등록.
 */
export async function publishHubEstimate(
  id: string,
  opts: {
    visibility?: HubVisibility;
    pdfFile?: File | null;
  } = {},
): Promise<{ ok: boolean; documentId?: string; error?: string }> {
  const session = await getHubAuthSession();
  if (!session.signedIn || session.role !== "admin") {
    return { ok: false, error: "관리자만 견적을 발행할 수 있습니다." };
  }

  const { estimate, error } = await getHubEstimate(id);
  if (!estimate) {
    return { ok: false, error: error ?? "견적을 찾을 수 없습니다." };
  }

  const visibility = opts.visibility ?? estimate.visibility;
  const issuerName = estimate.issuer?.displayName ?? "공급자";
  const summary = [
    estimate.estimateNo,
    estimate.eventName || estimate.title,
    `합계 ${estimate.totalAmount.toLocaleString("ko-KR")}원(VAT포함)`,
    estimate.isCompetitive ? "대비견적" : "",
    issuerName,
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 500);

  const pdfFile = opts.pdfFile ?? null;
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://anyplan.me").replace(
    /\/$/,
    "",
  );
  const printUrl = `${siteUrl}/hub/estimates/${id}/print`;

  const docResult = await createHubDocument(
    {
      title: `${estimate.estimateNo} ${estimate.title}`.slice(0, 200),
      summary,
      category: ESTIMATE_DOC_CATEGORY,
      visibility,
      sourceType: pdfFile ? "file" : "link",
      url: pdfFile ? "" : printUrl,
    },
    pdfFile,
  );

  if (!docResult.ok || !docResult.id) {
    return {
      ok: false,
      error: docResult.error ?? "문서함 등록에 실패했습니다.",
    };
  }

  try {
    const supabase = await createBearerClient();
    const { error: updErr } = await supabase
      .from("hub_estimates")
      .update({
        status: "published" satisfies EstimateStatus,
        document_id: docResult.id,
        visibility,
        published_at: new Date().toISOString(),
        updated_by: session.userId,
      })
      .eq("id", id);

    if (updErr) {
      return {
        ok: false,
        error: `문서는 등록됐지만 견적 상태 갱신 실패: ${updErr.message}`,
        documentId: docResult.id,
      };
    }
    return { ok: true, documentId: docResult.id };
  } catch (err) {
    unstable_rethrow(err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : "알 수 없는 오류",
      documentId: docResult.id,
    };
  }
}

export async function upsertEstimateIssuer(input: {
  id?: string;
  displayName: string;
  representative?: string;
  bizNo?: string;
  address?: string;
  bizType?: string;
  contact?: string;
  validityNote?: string;
  code?: string;
  isPrimary?: boolean;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const session = await getHubAuthSession();
  if (!session.signedIn || session.role !== "admin") {
    return { ok: false, error: "관리자만 공급자를 저장할 수 있습니다." };
  }
  const displayName = input.displayName.trim().slice(0, 120);
  if (!displayName) return { ok: false, error: "상호를 입력해 주세요." };

  const row = {
    display_name: displayName,
    representative: (input.representative ?? "").trim().slice(0, 80),
    biz_no: (input.bizNo ?? "").trim().slice(0, 40),
    address: (input.address ?? "").trim().slice(0, 200),
    biz_type: (input.bizType ?? "").trim().slice(0, 200),
    contact: (input.contact ?? "").trim().slice(0, 200),
    validity_note: (input.validityNote ?? "견적일로부터 30일  |  결제조건: 협의")
      .trim()
      .slice(0, 200),
    code: (input.code ?? "").trim().slice(0, 40),
    is_primary: Boolean(input.isPrimary),
  };

  try {
    const supabase = await createBearerClient();
    if (input.id) {
      const { error } = await supabase
        .from("hub_estimate_issuers")
        .update(row)
        .eq("id", input.id);
      if (error) return { ok: false, error: error.message };
      return { ok: true, id: input.id };
    }
    const { data, error } = await supabase
      .from("hub_estimate_issuers")
      .insert(row)
      .select("id")
      .maybeSingle();
    if (error) return { ok: false, error: error.message };
    return { ok: true, id: data?.id as string };
  } catch (err) {
    unstable_rethrow(err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : "알 수 없는 오류",
    };
  }
}
