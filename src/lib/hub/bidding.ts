/**
 * 나라장터 입찰 — DB 읽기/쓰기 (Supabase RLS).
 */

import { createHash } from "crypto";
import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
  createServiceRoleSupabaseClient,
} from "@/lib/supabase/server";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import { canAccessBidding, canManageBiddingCollect } from "@/lib/hub/roles";
import type { BidApiItem } from "@/lib/hub/bidding-api";
import {
  DEFAULT_BID_SETTINGS,
  isBidBizType,
  isBidStatus,
  type BidBizType,
  type BidNoticeRecord,
  type BidSettings,
  type BidStatus,
} from "@/lib/hub/bidding-shared";

const SQL_HINT =
  "입찰 테이블이 없습니다. npm run db:push 로 마이그레이션을 적용했는지 확인해 주세요.";

const NOTICE_SELECT =
  "id, bid_ntce_no, bid_ntce_ord, biz_type, title, ntce_instt_nm, dminstt_nm, region_label, budget_amount, presmpt_price, bid_ntce_dt, bid_clse_dt, openg_dt, detail_url, notice_url, ntce_kind_nm, bid_methd_nm, cntrct_cncls_mthd_nm, status, assignee_memo, collected_at, updated_at";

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

/** 수집 upsert — service role( cron ) 또는 관리자 세션 */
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

    for (const item of items) {
      const hash = contentHashForItem(item);
      const { data: existing } = await client
        .from("hub_bid_notices")
        .select("id, content_hash, status")
        .eq("bid_ntce_no", item.bidNtceNo)
        .eq("bid_ntce_ord", item.bidNtceOrd)
        .eq("biz_type", item.bizType)
        .maybeSingle();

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
        content_hash: hash,
        raw_snapshot: item.raw,
        collected_at: now,
        updated_at: now,
      };

      if (existing?.id) {
        if (existing.content_hash === hash) {
          skipped += 1;
          continue;
        }
        const { error } = await client
          .from("hub_bid_notices")
          .update(row)
          .eq("id", existing.id);
        if (error) {
          return {
            inserted,
            updated,
            skipped,
            error: error.message,
          };
        }
        updated += 1;
      } else {
        const { error } = await client.from("hub_bid_notices").insert({
          ...row,
          status: "new",
        });
        if (error) {
          return {
            inserted,
            updated,
            skipped,
            error: error.message,
          };
        }
        inserted += 1;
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
}): Promise<void> {
  try {
    const client = input.useServiceRole
      ? createServiceRoleSupabaseClient()
      : await createBearerClient();
    await client.from("hub_bid_settings").upsert(
      {
        id: 1,
        last_collect_at: new Date().toISOString(),
        last_collect_ok: input.ok,
        last_collect_message: input.message.slice(0, 1000),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );
  } catch {
    // 수집 결과 기록 실패는 본 수집 오류와 별개 — 무시
  }
}

export function canUseServiceRoleForCollect(): boolean {
  return isServiceRoleConfigured();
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
