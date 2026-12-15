/**
 * 나라장터 입찰 — DB 읽기/쓰기 (Supabase RLS).
 */

import { createHash, randomBytes } from "crypto";
import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
  createServiceRoleSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/public-env";
import { isServiceRoleConfigured } from "@/lib/supabase/secret-env";
import { getHubAuthSession } from "@/lib/hub/profile";
import { canAccessBidding, canManageBiddingCollect } from "@/lib/hub/roles";
import type { BidApiItem } from "@/lib/hub/bidding-api";
import type { BidCompanyProfile, BidDocsChecklist } from "@/lib/hub/bidding-ai";
import type { BidAttachmentMeta } from "@/lib/hub/bidding-attachments";
import { DEFAULT_BID_SETTINGS } from "@/lib/hub/bidding-presets.server";
import {
  isBidBizType,
  isBidCollectScope,
  isBidStatus,
  type BidAnalysisRecord,
  type BidAnalysisStatus,
  type BidBizType,
  type BidCollectScope,
  type BidNoticeRecord,
  type BidSettings,
  type BidStatus,
} from "@/lib/hub/bidding-shared";

const SQL_HINT =
  "입찰 테이블이 없습니다. npm run db:push 로 마이그레이션을 적용했는지 확인해 주세요.";

const NOTICE_SELECT =
  "id, bid_ntce_no, bid_ntce_ord, biz_type, title, ntce_instt_nm, dminstt_nm, region_label, budget_amount, presmpt_price, bid_ntce_dt, bid_clse_dt, openg_dt, detail_url, notice_url, ntce_kind_nm, bid_methd_nm, cntrct_cncls_mthd_nm, status, collect_scope, assignee_memo, collected_at, updated_at";

type NoticeRow = {
  id: string;
  bid_ntce_no: string;
  bid_ntce_ord: string;
  biz_type: string;
  title: string;
  ntce_instt_nm: string;
  dminstt_nm: string;
  region_label: string;
  budget_amount: number | string | null;
  presmpt_price: number | string | null;
  bid_ntce_dt: string | null;
  bid_clse_dt: string | null;
  openg_dt: string | null;
  detail_url: string;
  notice_url: string;
  ntce_kind_nm: string;
  bid_methd_nm: string;
  cntrct_cncls_mthd_nm: string;
  status: string;
  collect_scope: string | null;
  assignee_memo: string;
  collected_at: string;
  updated_at: string;
};

type SettingsRow = {
  regions: string[] | null;
  keywords: string[] | null;
  exclude_keywords: string[] | null;
  biz_types: string[] | null;
  lookback_days: number | null;
  last_collect_at: string | null;
  last_collect_ok: boolean | null;
  last_collect_message: string | null;
};

async function createBearerClient() {
  const cookieClient = await createServerSupabaseClient();
  const { data, error } = await cookieClient.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error(
      error?.message || "로그인 세션 토큰이 없습니다. 다시 로그인해 주세요.",
    );
  }
  return createAuthedSupabaseClient(token);
}

function toNum(v: number | string | null): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function rowToNotice(row: NoticeRow): BidNoticeRecord {
  const biz = isBidBizType(row.biz_type) ? row.biz_type : "servc";
  const status = isBidStatus(row.status) ? row.status : "new";
  const rawScope = row.collect_scope ?? "";
  const collectScope: BidCollectScope = isBidCollectScope(rawScope)
    ? rawScope
    : "jeju";
  return {
    id: row.id,
    bidNtceNo: row.bid_ntce_no,
    bidNtceOrd: row.bid_ntce_ord,
    bizType: biz,
    title: row.title ?? "",
    ntceInsttNm: row.ntce_instt_nm ?? "",
    dminsttNm: row.dminstt_nm ?? "",
    regionLabel: row.region_label ?? "",
    budgetAmount: toNum(row.budget_amount),
    presmptPrice: toNum(row.presmpt_price),
    bidNtceDt: row.bid_ntce_dt,
    bidClseDt: row.bid_clse_dt,
    opengDt: row.openg_dt,
    detailUrl: row.detail_url ?? "",
    noticeUrl: row.notice_url ?? "",
    ntceKindNm: row.ntce_kind_nm ?? "",
    bidMethdNm: row.bid_methd_nm ?? "",
    cntrctCnclsMthdNm: row.cntrct_cncls_mthd_nm ?? "",
    status,
    collectScope,
    assigneeMemo: row.assignee_memo ?? "",
    collectedAt: row.collected_at,
    updatedAt: row.updated_at,
  };
}

function rowToSettings(row: SettingsRow | null): BidSettings {
  if (!row) return { ...DEFAULT_BID_SETTINGS };
  const bizTypes = (row.biz_types ?? [])
    .map((b) => b.trim())
    .filter(isBidBizType);
  return {
    regions: (row.regions ?? []).map((r) => r.trim()).filter(Boolean),
    keywords: (row.keywords ?? []).map((k) => k.trim()).filter(Boolean),
    excludeKeywords: (row.exclude_keywords ?? [])
      .map((k) => k.trim())
      .filter(Boolean),
    bizTypes: bizTypes.length > 0 ? bizTypes : [...DEFAULT_BID_SETTINGS.bizTypes],
    lookbackDays: Math.min(7, Math.max(1, row.lookback_days ?? 7)),
    lastCollectAt: row.last_collect_at,
    lastCollectOk: row.last_collect_ok,
    lastCollectMessage: row.last_collect_message ?? "",
  };
}

export function contentHashForItem(item: BidApiItem): string {
  const payload = [
    item.bidNtceNo,
    item.bidNtceOrd,
    item.bizType,
    item.collectScope ?? "jeju",
    item.title,
    item.ntceInsttNm,
    item.dminsttNm,
    item.regionLabel,
    String(item.budgetAmount ?? ""),
    String(item.presmptPrice ?? ""),
    item.bidNtceDt ?? "",
    item.bidClseDt ?? "",
    item.opengDt ?? "",
    item.detailUrl,
    item.ntceKindNm,
    item.bidMethdNm,
    item.cntrctCnclsMthdNm,
  ].join("|");
  return createHash("sha256").update(payload).digest("hex").slice(0, 40);
}

export async function getBidSettings(): Promise<{
  settings: BidSettings;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { settings: { ...DEFAULT_BID_SETTINGS } };
  }

  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canAccessBidding(role)) {
      return {
        settings: { ...DEFAULT_BID_SETTINGS },
        error: "입찰 메뉴 권한이 없습니다.",
      };
    }

    const client = await createBearerClient();
    const { data, error } = await client
      .from("hub_bid_settings")
      .select(
        "regions, keywords, exclude_keywords, biz_types, lookback_days, last_collect_at, last_collect_ok, last_collect_message",
      )
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      return {
        settings: { ...DEFAULT_BID_SETTINGS },
        error: error.message.includes("does not exist")
          ? SQL_HINT
          : error.message,
      };
    }

    return { settings: rowToSettings(data as SettingsRow | null) };
  } catch (e) {
    unstable_rethrow(e);
    return {
      settings: { ...DEFAULT_BID_SETTINGS },
      error: e instanceof Error ? e.message : "설정을 불러오지 못했습니다.",
    };
  }
}

export async function saveBidSettings(input: {
  regions: string[];
  keywords: string[];
  excludeKeywords: string[];
  bizTypes: BidBizType[];
  lookbackDays: number;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase 설정이 없습니다." };
  }

  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canManageBiddingCollect(role)) {
      return { ok: false, error: "설정 저장은 관리자만 할 수 있습니다." };
    }

    const client = await createBearerClient();
    const { error } = await client.from("hub_bid_settings").upsert(
      {
        id: 1,
        regions: input.regions,
        keywords: input.keywords,
        exclude_keywords: input.excludeKeywords,
        biz_types: input.bizTypes,
        lookback_days: Math.min(7, Math.max(1, input.lookbackDays)),
        updated_at: new Date().toISOString(),
        updated_by: session.userId,
      },
      { onConflict: "id" },
    );

    if (error) {
      return {
        ok: false,
        error: error.message.includes("does not exist")
          ? SQL_HINT
          : error.message,
      };
    }
    return { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    return {
      ok: false,
      error: e instanceof Error ? e.message : "설정 저장에 실패했습니다.",
    };
  }
}

export async function listBidNotices(status?: BidStatus | "all"): Promise<{
  notices: BidNoticeRecord[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { notices: [] };
  }

  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canAccessBidding(role)) {
      return { notices: [], error: "입찰 메뉴 권한이 없습니다." };
    }

    const client = await createBearerClient();
    let q = client
      .from("hub_bid_notices")
      .select(NOTICE_SELECT)
      .order("bid_clse_dt", { ascending: true, nullsFirst: false });

    if (status && status !== "all") {
      q = q.eq("status", status);
    }

    const { data, error } = await q;
    if (error) {
      return {
        notices: [],
        error: error.message.includes("does not exist")
          ? SQL_HINT
          : error.message,
      };
    }

    return {
      notices: ((data ?? []) as NoticeRow[]).map(rowToNotice),
    };
  } catch (e) {
    unstable_rethrow(e);
    return {
      notices: [],
      error: e instanceof Error ? e.message : "공고 목록을 불러오지 못했습니다.",
    };
  }
}

export async function updateBidNoticeStatus(input: {
  id: string;
  status: BidStatus;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase 설정이 없습니다." };
  }

  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canAccessBidding(role)) {
      return { ok: false, error: "권한이 없습니다." };
    }

    const client = await createBearerClient();
    const { error } = await client
      .from("hub_bid_notices")
      .update({
        status: input.status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.id);

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    return {
      ok: false,
      error: e instanceof Error ? e.message : "상태 변경에 실패했습니다.",
    };
  }
}

export async function updateBidNoticeMemo(input: {
  id: string;
  memo: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase 설정이 없습니다." };
  }

  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canAccessBidding(role)) {
      return { ok: false, error: "권한이 없습니다." };
    }

    const client = await createBearerClient();
    const { error } = await client
      .from("hub_bid_notices")
      .update({
        assignee_memo: input.memo.slice(0, 2000),
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.id);

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    return {
      ok: false,
      error: e instanceof Error ? e.message : "메모 저장에 실패했습니다.",
    };
  }
}

/** 수집 upsert — service role( cron ) 또는 관리자 세션 (청크 단위, N+1 제거) */
export async function upsertCollectedBidItems(
  items: BidApiItem[],
  options?: { useServiceRole?: boolean },
): Promise<{ inserted: number; updated: number; skipped: number; error?: string }> {
  if (items.length === 0) {
    return { inserted: 0, updated: 0, skipped: 0 };
  }

  try {
    const client = options?.useServiceRole
      ? createServiceRoleSupabaseClient()
      : await createBearerClient();

    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const now = new Date().toISOString();
    const CHUNK = 80;

    for (let i = 0; i < items.length; i += CHUNK) {
      const chunk = items.slice(i, i + CHUNK);

      // 공고번호 목록으로 좁힌 뒤 메모리에서 (번호·차수·업무) 매칭
      const nos = [...new Set(chunk.map((x) => x.bidNtceNo))];
      const { data: existingRows, error: selErr } = await client
        .from("hub_bid_notices")
        .select("id, bid_ntce_no, bid_ntce_ord, biz_type, content_hash, status")
        .in("bid_ntce_no", nos);
      if (selErr) {
        return { inserted, updated, skipped, error: selErr.message };
      }

      const existingMap = new Map<
        string,
        { id: string; content_hash: string | null }
      >();
      for (const row of existingRows ?? []) {
        const r = row as {
          id: string;
          bid_ntce_no: string;
          bid_ntce_ord: string;
          biz_type: string;
          content_hash: string | null;
        };
        existingMap.set(
          `${r.biz_type}|${r.bid_ntce_no}|${r.bid_ntce_ord}`,
          { id: r.id, content_hash: r.content_hash },
        );
      }

      const toInsert: Record<string, unknown>[] = [];
      const toUpdate: { id: string; row: Record<string, unknown> }[] = [];

      for (const item of chunk) {
        const hash = contentHashForItem(item);
        const key = `${item.bizType}|${item.bidNtceNo}|${item.bidNtceOrd}`;
        const row = {
          bid_ntce_no: item.bidNtceNo,
          bid_ntce_ord: item.bidNtceOrd,
          biz_type: item.bizType,
          title: item.title,
          ntce_instt_nm: item.ntceInsttNm,
          dminstt_nm: item.dminsttNm,
          region_label: item.regionLabel,
          budget_amount: item.budgetAmount,
          presmpt_price: item.presmptPrice,
          bid_ntce_dt: item.bidNtceDt,
          bid_clse_dt: item.bidClseDt,
          openg_dt: item.opengDt,
          detail_url: item.detailUrl,
          notice_url: item.noticeUrl,
          ntce_kind_nm: item.ntceKindNm,
          bid_methd_nm: item.bidMethdNm,
          cntrct_cncls_mthd_nm: item.cntrctCnclsMthdNm,
          collect_scope: item.collectScope ?? "jeju",
          content_hash: hash,
          raw_snapshot: item.raw,
          collected_at: now,
          updated_at: now,
        };
        const existing = existingMap.get(key);
        if (existing) {
          if (existing.content_hash === hash) {
            skipped += 1;
            continue;
          }
          toUpdate.push({ id: existing.id, row });
        } else {
          toInsert.push({ ...row, status: "new" });
        }
      }

      if (toInsert.length > 0) {
        const { error } = await client.from("hub_bid_notices").insert(toInsert);
        if (error) {
          return { inserted, updated, skipped, error: error.message };
        }
        inserted += toInsert.length;
      }

      for (const u of toUpdate) {
        const { error } = await client
          .from("hub_bid_notices")
          .update(u.row)
          .eq("id", u.id);
        if (error) {
          return { inserted, updated, skipped, error: error.message };
        }
        updated += 1;
      }
    }

    return { inserted, updated, skipped };
  } catch (e) {
    unstable_rethrow(e);
    return {
      inserted: 0,
      updated: 0,
      skipped: 0,
      error: e instanceof Error ? e.message : "저장에 실패했습니다.",
    };
  }
}

export async function markCollectResult(input: {
  ok: boolean;
  message: string;
  useServiceRole?: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const client = input.useServiceRole
      ? createServiceRoleSupabaseClient()
      : await createBearerClient();
    const { error } = await client.from("hub_bid_settings").upsert(
      {
        id: 1,
        last_collect_at: new Date().toISOString(),
        last_collect_ok: input.ok,
        last_collect_message: input.message.slice(0, 1000),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "수집 결과 기록 실패",
    };
  }
}

export function canUseServiceRoleForCollect(): boolean {
  return isServiceRoleConfigured();
}

/**
 * 지난 공고 삭제: 마감 지남 · 취소공고.
 * (분석·내보내기 토큰은 notice cascade)
 */
export async function deletePastBidNotices(): Promise<{
  ok: boolean;
  deleted: number;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { ok: false, deleted: 0, error: "Supabase 미설정" };
  }
  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canManageBiddingCollect(role)) {
      return { ok: false, deleted: 0, error: "관리자만 삭제할 수 있습니다." };
    }

    const client = await createBearerClient();
    const nowIso = new Date().toISOString();

    const { data: pastRows, error: pastErr } = await client
      .from("hub_bid_notices")
      .select("id")
      .lt("bid_clse_dt", nowIso);
    if (pastErr) {
      return {
        ok: false,
        deleted: 0,
        error: pastErr.message.includes("does not exist")
          ? SQL_HINT
          : pastErr.message,
      };
    }

    const { data: cancelRows, error: cancelErr } = await client
      .from("hub_bid_notices")
      .select("id, title, ntce_kind_nm");
    if (cancelErr) {
      return { ok: false, deleted: 0, error: cancelErr.message };
    }

    const idSet = new Set<string>((pastRows ?? []).map((r) => String(r.id)));
    for (const r of cancelRows ?? []) {
      const title = String(r.title ?? "");
      const kind = String(r.ntce_kind_nm ?? "");
      if (title.includes("취소") || kind.includes("취소")) {
        idSet.add(String(r.id));
      }
    }

    const ids = [...idSet];
    if (ids.length === 0) {
      return { ok: true, deleted: 0 };
    }

    // PostgREST in() 한도 대비 청크 삭제
    let deleted = 0;
    const CHUNK = 200;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const chunk = ids.slice(i, i + CHUNK);
      const { error, count } = await client
        .from("hub_bid_notices")
        .delete({ count: "exact" })
        .in("id", chunk);
      if (error) {
        return {
          ok: false,
          deleted,
          error: error.message.includes("permission")
            ? `${error.message} (db:push 로 delete 권한 마이그레이션 적용 여부 확인)`
            : error.message,
        };
      }
      deleted += count ?? chunk.length;
    }

    return { ok: true, deleted };
  } catch (e) {
    unstable_rethrow(e);
    return {
      ok: false,
      deleted: 0,
      error: e instanceof Error ? e.message : "삭제 실패",
    };
  }
}

/** 수집 목록 전체 삭제 (관리자) — 스모크·초기화용 */
export async function deleteAllBidNotices(): Promise<{
  ok: boolean;
  deleted: number;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { ok: false, deleted: 0, error: "Supabase 미설정" };
  }
  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canManageBiddingCollect(role)) {
      return { ok: false, deleted: 0, error: "관리자만 삭제할 수 있습니다." };
    }

    const client = await createBearerClient();
    const { data: rows, error: selErr } = await client
      .from("hub_bid_notices")
      .select("id");
    if (selErr) {
      return {
        ok: false,
        deleted: 0,
        error: selErr.message.includes("does not exist")
          ? SQL_HINT
          : selErr.message,
      };
    }
    const ids = (rows ?? []).map((r) => String(r.id));
    if (ids.length === 0) return { ok: true, deleted: 0 };

    let deleted = 0;
    const CHUNK = 200;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const chunk = ids.slice(i, i + CHUNK);
      const { error, count } = await client
        .from("hub_bid_notices")
        .delete({ count: "exact" })
        .in("id", chunk);
      if (error) {
        return {
          ok: false,
          deleted,
          error: error.message.includes("permission")
            ? `${error.message} (db:push 로 delete 권한 마이그레이션 적용 여부 확인)`
            : error.message,
        };
      }
      deleted += count ?? chunk.length;
    }
    return { ok: true, deleted };
  } catch (e) {
    unstable_rethrow(e);
    return {
      ok: false,
      deleted: 0,
      error: e instanceof Error ? e.message : "삭제 실패",
    };
  }
}

/** cron 등 세션 없이 설정 읽기 */
export async function getBidSettingsWithServiceRole(): Promise<BidSettings> {
  if (!isServiceRoleConfigured()) {
    return { ...DEFAULT_BID_SETTINGS };
  }
  const client = createServiceRoleSupabaseClient();
  const { data } = await client
    .from("hub_bid_settings")
    .select(
      "regions, keywords, exclude_keywords, biz_types, lookback_days, last_collect_at, last_collect_ok, last_collect_message",
    )
    .eq("id", 1)
    .maybeSingle();
  return rowToSettings(data as SettingsRow | null);
}

export async function getBidNoticeById(
  id: string,
): Promise<(BidNoticeRecord & { rawSnapshot: Record<string, unknown> }) | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canAccessBidding(role)) return null;

    const client = await createBearerClient();
    const { data, error } = await client
      .from("hub_bid_notices")
      .select(`${NOTICE_SELECT}, raw_snapshot`)
      .eq("id", id)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as NoticeRow & { raw_snapshot?: Record<string, unknown> };
    return {
      ...rowToNotice(row),
      rawSnapshot: row.raw_snapshot ?? {},
    };
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}

const DEFAULT_PROFILE: BidCompanyProfile = {
  companyName: "(주)에니플랜",
  capabilities: "행사·홍보 영상, 미디어 사진, 음향·조명·LED 렌탈 및 설치",
  licenses: "",
  regions: "",
  notes: "",
};

export async function getBidCompanyProfile(): Promise<BidCompanyProfile> {
  if (!isSupabaseConfigured()) return { ...DEFAULT_PROFILE };
  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canAccessBidding(role)) {
      return { ...DEFAULT_PROFILE };
    }
    const client = await createBearerClient();
    const { data } = await client
      .from("hub_bid_company_profile")
      .select("company_name, capabilities, licenses, regions, notes")
      .eq("id", 1)
      .maybeSingle();
    if (!data) return { ...DEFAULT_PROFILE };
    const row = data as {
      company_name: string;
      capabilities: string;
      licenses: string;
      regions: string;
      notes: string;
    };
    return {
      companyName: row.company_name || DEFAULT_PROFILE.companyName,
      capabilities: row.capabilities ?? "",
      licenses: row.licenses ?? "",
      regions: row.regions ?? "",
      notes: row.notes ?? "",
    };
  } catch (e) {
    unstable_rethrow(e);
    return { ...DEFAULT_PROFILE };
  }
}

export async function saveBidCompanyProfile(
  profile: BidCompanyProfile,
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase 설정이 없습니다." };
  }
  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canManageBiddingCollect(role)) {
      return { ok: false, error: "자격 프로필은 관리자만 수정할 수 있습니다." };
    }
    const client = await createBearerClient();
    const { error } = await client.from("hub_bid_company_profile").upsert(
      {
        id: 1,
        company_name: profile.companyName.slice(0, 200),
        capabilities: profile.capabilities.slice(0, 4000),
        licenses: profile.licenses.slice(0, 4000),
        regions: profile.regions.slice(0, 2000),
        notes: profile.notes.slice(0, 4000),
        updated_at: new Date().toISOString(),
        updated_by: session.userId,
      },
      { onConflict: "id" },
    );
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    return {
      ok: false,
      error: e instanceof Error ? e.message : "저장 실패",
    };
  }
}

export async function getBidAnalysis(
  noticeId: string,
): Promise<BidAnalysisRecord | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canAccessBidding(role)) return null;
    const client = await createBearerClient();
    const { data } = await client
      .from("hub_bid_analyses")
      .select(
        "notice_id, status, extract_ok, extract_note, extracted_text, attachment_meta, qualify_ok, qualify_summary, task_summary, schedule_summary, docs_checklist, docs_checklist_md, proposal_outline, proposal_draft_md, provider, model, error, updated_at",
      )
      .eq("notice_id", noticeId)
      .maybeSingle();
    if (!data) return null;
    const row = data as Record<string, unknown>;
    return {
      noticeId: String(row.notice_id),
      status: row.status as BidAnalysisStatus,
      extractOk: Boolean(row.extract_ok),
      extractNote: String(row.extract_note ?? ""),
      extractedText: String(row.extracted_text ?? ""),
      attachmentMeta: Array.isArray(row.attachment_meta)
        ? row.attachment_meta
        : [],
      qualifyOk:
        row.qualify_ok == null ? null : Boolean(row.qualify_ok),
      qualifySummary: String(row.qualify_summary ?? ""),
      taskSummary: String(row.task_summary ?? ""),
      scheduleSummary: String(row.schedule_summary ?? ""),
      docsChecklist: row.docs_checklist ?? {},
      docsChecklistMd: String(row.docs_checklist_md ?? ""),
      proposalOutline: String(row.proposal_outline ?? ""),
      proposalDraftMd: String(row.proposal_draft_md ?? ""),
      provider: String(row.provider ?? ""),
      model: String(row.model ?? ""),
      error: String(row.error ?? ""),
      updatedAt: String(row.updated_at ?? ""),
    };
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}

export async function setBidAnalysisStatus(
  noticeId: string,
  status: BidAnalysisStatus,
  error = "",
): Promise<void> {
  const client = await createBearerClient();
  await client.from("hub_bid_analyses").upsert(
    {
      notice_id: noticeId,
      status,
      error: error.slice(0, 1000),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "notice_id" },
  );
}

export async function saveBidAnalysisResult(input: {
  noticeId: string;
  status: BidAnalysisStatus;
  extractOk: boolean;
  extractNote: string;
  extractedText: string;
  attachmentMeta: BidAttachmentMeta[];
  qualifyOk?: boolean;
  qualifySummary?: string;
  taskSummary?: string;
  scheduleSummary?: string;
  docsChecklist?: BidDocsChecklist;
  docsChecklistMd?: string;
  proposalOutline?: string;
  proposalDraftMd?: string;
  provider?: string;
  model?: string;
  error?: string;
}): Promise<void> {
  const client = await createBearerClient();
  await client.from("hub_bid_analyses").upsert(
    {
      notice_id: input.noticeId,
      status: input.status,
      extract_ok: input.extractOk,
      extract_note: input.extractNote.slice(0, 2000),
      extracted_text: input.extractedText.slice(0, 200_000),
      attachment_meta: input.attachmentMeta,
      qualify_ok: input.qualifyOk ?? null,
      qualify_summary: (input.qualifySummary ?? "").slice(0, 4000),
      task_summary: (input.taskSummary ?? "").slice(0, 4000),
      schedule_summary: (input.scheduleSummary ?? "").slice(0, 4000),
      docs_checklist: input.docsChecklist ?? {},
      docs_checklist_md: (input.docsChecklistMd ?? "").slice(0, 50_000),
      proposal_outline: (input.proposalOutline ?? "").slice(0, 10_000),
      proposal_draft_md: (input.proposalDraftMd ?? "").slice(0, 100_000),
      provider: input.provider ?? "",
      model: input.model ?? "",
      error: (input.error ?? "").slice(0, 1000),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "notice_id" },
  );
}

export async function createBidExportToken(
  noticeId: string,
): Promise<{ ok: true; token: string; expiresAt: string } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase 설정이 없습니다." };
  }
  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canAccessBidding(role)) {
      return { ok: false, error: "권한이 없습니다." };
    }
    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000,
    ).toISOString();
    const client = await createBearerClient();
    const { error } = await client.from("hub_bid_export_tokens").insert({
      notice_id: noticeId,
      token_hash: tokenHash,
      expires_at: expiresAt,
      created_by: session.userId,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, token, expiresAt };
  } catch (e) {
    unstable_rethrow(e);
    return {
      ok: false,
      error: e instanceof Error ? e.message : "토큰 발급 실패",
    };
  }
}

/** 서비스 롤로 토큰 검증 (로컬 assembler API) */
export async function resolveBidExportToken(token: string): Promise<string | null> {
  if (!token || !isServiceRoleConfigured()) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const client = createServiceRoleSupabaseClient();
  const { data } = await client
    .from("hub_bid_export_tokens")
    .select("notice_id, expires_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (!data) return null;
  const row = data as { notice_id: string; expires_at: string };
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  await client
    .from("hub_bid_export_tokens")
    .update({ used_at: new Date().toISOString() })
    .eq("token_hash", tokenHash);
  return row.notice_id;
}
