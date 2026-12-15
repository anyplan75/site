/**
 * 온비드 공매 — DB 읽기/쓰기 (Supabase RLS).
 * 나라장터 hub_bid_* 와 독립.
 */

import { createHash } from "crypto";
import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
  createServiceRoleSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/public-env";
import { isServiceRoleConfigured } from "@/lib/supabase/secret-env";
import { getHubAuthSession } from "@/lib/hub/profile";
import { canAccessOnbid, canManageOnbidCollect } from "@/lib/hub/roles";
import type { OnbidApiItem } from "@/lib/hub/onbid-api";
import { DEFAULT_ONBID_SETTINGS } from "@/lib/hub/onbid-presets.server";
import {
  buildOnbidAlertSummary,
  isOnbidSource,
  isOnbidStatus,
  type OnbidAlertSummary,
  type OnbidItemRecord,
  type OnbidSettings,
  type OnbidSource,
  type OnbidStatus,
} from "@/lib/hub/onbid-shared";

const SQL_HINT =
  "온비드 테이블이 없습니다. npm run db:push 로 마이그레이션을 적용했는지 확인해 주세요.";

const ITEM_SELECT =
  "id, cltr_mng_no, pbct_cdtn_no, source, title, category_label, org_nm, region_label, prpt_div_cd, prpt_div_nm, apsl_evl_amt, lowst_bid_prc, lowst_bid_prc_text, bid_ratio, usbd_nft, pbct_nsq, bid_begin_at, bid_end_at, pbct_stat_cd, pbct_stat_nm, detail_url, is_super_deal, status, assignee_memo, collected_at, updated_at";

type ItemRow = {
  id: string;
  cltr_mng_no: string;
  pbct_cdtn_no: string;
  source: string;
  title: string;
  category_label: string;
  org_nm: string;
  region_label: string;
  prpt_div_cd: string;
  prpt_div_nm: string;
  apsl_evl_amt: number | string | null;
  lowst_bid_prc: number | string | null;
  lowst_bid_prc_text: string | null;
  bid_ratio: number | string | null;
  usbd_nft: number | null;
  pbct_nsq: number | null;
  bid_begin_at: string | null;
  bid_end_at: string | null;
  pbct_stat_cd: string | null;
  pbct_stat_nm: string | null;
  detail_url: string | null;
  is_super_deal: boolean | null;
  status: string;
  assignee_memo: string | null;
  collected_at: string;
  updated_at: string;
};

type SettingsRow = {
  regions: string[] | null;
  keywords: string[] | null;
  exclude_keywords: string[] | null;
  sources: string[] | null;
  prpt_div_cds: string[] | null;
  pvct_trgt_yn: string | null;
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

function rowToItem(row: ItemRow): OnbidItemRecord {
  const source: OnbidSource = isOnbidSource(row.source)
    ? row.source
    : "movable";
  const status: OnbidStatus = isOnbidStatus(row.status) ? row.status : "new";
  return {
    id: row.id,
    cltrMngNo: row.cltr_mng_no,
    pbctCdtnNo: row.pbct_cdtn_no ?? "",
    source,
    title: row.title ?? "",
    categoryLabel: row.category_label ?? "",
    orgNm: row.org_nm ?? "",
    regionLabel: row.region_label ?? "",
    prptDivCd: row.prpt_div_cd ?? "",
    prptDivNm: row.prpt_div_nm ?? "",
    apslEvlAmt: toNum(row.apsl_evl_amt),
    lowstBidPrc: toNum(row.lowst_bid_prc),
    lowstBidPrcText: row.lowst_bid_prc_text ?? "",
    bidRatio: toNum(row.bid_ratio),
    usbdNft: row.usbd_nft ?? 0,
    pbctNsq: row.pbct_nsq,
    bidBeginAt: row.bid_begin_at,
    bidEndAt: row.bid_end_at,
    pbctStatCd: row.pbct_stat_cd ?? "",
    pbctStatNm: row.pbct_stat_nm ?? "",
    detailUrl: row.detail_url ?? "",
    isSuperDeal: Boolean(row.is_super_deal),
    status,
    assigneeMemo: row.assignee_memo ?? "",
    collectedAt: row.collected_at,
    updatedAt: row.updated_at,
  };
}

function rowToSettings(row: SettingsRow | null): OnbidSettings {
  if (!row) return { ...DEFAULT_ONBID_SETTINGS };
  const sources = (row.sources ?? [])
    .filter(isOnbidSource)
    .filter((v, i, a) => a.indexOf(v) === i);
  return {
    regions: row.regions ?? [],
    keywords: row.keywords ?? [],
    excludeKeywords: row.exclude_keywords ?? [],
    sources: sources.length > 0 ? sources : [...DEFAULT_ONBID_SETTINGS.sources],
    prptDivCds:
      row.prpt_div_cds && row.prpt_div_cds.length > 0
        ? row.prpt_div_cds
        : [...DEFAULT_ONBID_SETTINGS.prptDivCds],
    pvctTrgtYn: row.pvct_trgt_yn === "Y" ? "Y" : "N",
    lastCollectAt: row.last_collect_at,
    lastCollectOk: row.last_collect_ok,
    lastCollectMessage: row.last_collect_message ?? "",
  };
}

export function contentHashForOnbidItem(item: OnbidApiItem): string {
  const payload = [
    item.cltrMngNo,
    item.pbctCdtnNo,
    item.source,
    item.title,
    item.orgNm,
    item.regionLabel,
    String(item.apslEvlAmt ?? ""),
    String(item.lowstBidPrc ?? ""),
    item.lowstBidPrcText,
    String(item.usbdNft),
    String(item.pbctNsq ?? ""),
    item.bidBeginAt ?? "",
    item.bidEndAt ?? "",
    item.pbctStatCd,
    item.pbctStatNm,
  ].join("|");
  return createHash("sha256").update(payload).digest("hex").slice(0, 40);
}

export async function getOnbidSettings(): Promise<{
  settings: OnbidSettings;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { settings: { ...DEFAULT_ONBID_SETTINGS } };
  }
  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canAccessOnbid(role)) {
      return {
        settings: { ...DEFAULT_ONBID_SETTINGS },
        error: "온비드 메뉴 권한이 없습니다.",
      };
    }
    const client = await createBearerClient();
    const { data, error } = await client
      .from("hub_onbid_settings")
      .select(
        "regions, keywords, exclude_keywords, sources, prpt_div_cds, pvct_trgt_yn, last_collect_at, last_collect_ok, last_collect_message",
      )
      .eq("id", 1)
      .maybeSingle();
    if (error) {
      return {
        settings: { ...DEFAULT_ONBID_SETTINGS },
        error: error.message.includes("does not exist")
          ? SQL_HINT
          : error.message,
      };
    }
    return { settings: rowToSettings(data as SettingsRow | null) };
  } catch (e) {
    unstable_rethrow(e);
    return {
      settings: { ...DEFAULT_ONBID_SETTINGS },
      error: e instanceof Error ? e.message : "설정을 불러오지 못했습니다.",
    };
  }
}

export async function getOnbidSettingsWithServiceRole(): Promise<OnbidSettings> {
  if (!isServiceRoleConfigured()) {
    return { ...DEFAULT_ONBID_SETTINGS };
  }
  const client = createServiceRoleSupabaseClient();
  const { data } = await client
    .from("hub_onbid_settings")
    .select(
      "regions, keywords, exclude_keywords, sources, prpt_div_cds, pvct_trgt_yn, last_collect_at, last_collect_ok, last_collect_message",
    )
    .eq("id", 1)
    .maybeSingle();
  return rowToSettings(data as SettingsRow | null);
}

export async function saveOnbidSettings(input: {
  regions: string[];
  keywords: string[];
  excludeKeywords: string[];
  sources: OnbidSource[];
  prptDivCds: string[];
  pvctTrgtYn: "Y" | "N";
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase 설정이 없습니다." };
  }
  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canManageOnbidCollect(role)) {
      return { ok: false, error: "설정 저장은 관리자만 할 수 있습니다." };
    }
    const client = await createBearerClient();
    const { error } = await client.from("hub_onbid_settings").upsert(
      {
        id: 1,
        regions: input.regions,
        keywords: input.keywords,
        exclude_keywords: input.excludeKeywords,
        sources: input.sources,
        prpt_div_cds: input.prptDivCds,
        pvct_trgt_yn: input.pvctTrgtYn,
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

export async function listOnbidItems(status?: OnbidStatus | "all"): Promise<{
  items: OnbidItemRecord[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { items: [] };
  }
  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canAccessOnbid(role)) {
      return { items: [], error: "온비드 메뉴 권한이 없습니다." };
    }
    const client = await createBearerClient();
    let q = client
      .from("hub_onbid_items")
      .select(ITEM_SELECT)
      .order("bid_end_at", { ascending: true, nullsFirst: false })
      .limit(2000);
    if (status && status !== "all") {
      q = q.eq("status", status);
    }
    const { data, error } = await q;
    if (error) {
      return {
        items: [],
        error: error.message.includes("does not exist")
          ? SQL_HINT
          : error.message,
      };
    }
    const items = ((data as ItemRow[] | null)?.map(rowToItem) ?? []).filter(
      (i) => !i.cltrMngNo.startsWith("MOCK-"),
    );
    return { items };
  } catch (e) {
    unstable_rethrow(e);
    return {
      items: [],
      error: e instanceof Error ? e.message : "목록을 불러오지 못했습니다.",
    };
  }
}

export async function updateOnbidStatus(input: {
  id: string;
  status: OnbidStatus;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase 미설정" };
  }
  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canAccessOnbid(role)) {
      return { ok: false, error: "권한이 없습니다." };
    }
    const client = await createBearerClient();
    const { error } = await client
      .from("hub_onbid_items")
      .update({
        status: input.status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    return {
      ok: false,
      error: e instanceof Error ? e.message : "상태 변경 실패",
    };
  }
}

export async function updateOnbidMemo(input: {
  id: string;
  memo: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase 미설정" };
  }
  try {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canAccessOnbid(role)) {
      return { ok: false, error: "권한이 없습니다." };
    }
    const client = await createBearerClient();
    const { error } = await client
      .from("hub_onbid_items")
      .update({
        assignee_memo: input.memo.slice(0, 2000),
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    return {
      ok: false,
      error: e instanceof Error ? e.message : "메모 저장 실패",
    };
  }
}

export async function upsertCollectedOnbidItems(
  items: OnbidApiItem[],
  options?: { useServiceRole?: boolean },
): Promise<{
  inserted: number;
  updated: number;
  skipped: number;
  error?: string;
}> {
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
      const nos = [...new Set(chunk.map((x) => x.cltrMngNo))];
      const { data: existingRows, error: selErr } = await client
        .from("hub_onbid_items")
        .select("id, cltr_mng_no, pbct_cdtn_no, content_hash, status")
        .in("cltr_mng_no", nos);
      if (selErr) {
        return { inserted, updated, skipped, error: selErr.message };
      }

      const existingMap = new Map<
        string,
        { id: string; content_hash: string | null; status: string }
      >();
      for (const row of existingRows ?? []) {
        const r = row as {
          id: string;
          cltr_mng_no: string;
          pbct_cdtn_no: string;
          content_hash: string | null;
          status: string;
        };
        existingMap.set(`${r.cltr_mng_no}|${r.pbct_cdtn_no ?? ""}`, {
          id: r.id,
          content_hash: r.content_hash,
          status: r.status,
        });
      }

      const toInsert: Record<string, unknown>[] = [];
      const toUpdate: { id: string; row: Record<string, unknown> }[] = [];

      for (const item of chunk) {
        const hash = contentHashForOnbidItem(item);
        const key = `${item.cltrMngNo}|${item.pbctCdtnNo}`;
        const initialStatus: OnbidStatus = item.suggestUpcoming
          ? "upcoming"
          : "new";
        const row = {
          cltr_mng_no: item.cltrMngNo,
          pbct_cdtn_no: item.pbctCdtnNo,
          source: item.source,
          title: item.title,
          category_label: item.categoryLabel,
          org_nm: item.orgNm,
          region_label: item.regionLabel,
          prpt_div_cd: item.prptDivCd,
          prpt_div_nm: item.prptDivNm,
          apsl_evl_amt: item.apslEvlAmt,
          lowst_bid_prc: item.lowstBidPrc,
          lowst_bid_prc_text: item.lowstBidPrcText,
          bid_ratio: item.bidRatio,
          usbd_nft: item.usbdNft,
          pbct_nsq: item.pbctNsq,
          bid_begin_at: item.bidBeginAt,
          bid_end_at: item.bidEndAt,
          pbct_stat_cd: item.pbctStatCd,
          pbct_stat_nm: item.pbctStatNm,
          detail_url: item.detailUrl,
          is_super_deal: item.isSuperDeal,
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
          // 유찰·최저가·회차 등 변경 시 업데이트 (사용자 status 유지)
          toUpdate.push({ id: existing.id, row });
        } else {
          toInsert.push({ ...row, status: initialStatus });
        }
      }

      if (toInsert.length > 0) {
        const { error } = await client.from("hub_onbid_items").insert(toInsert);
        if (error) {
          return { inserted, updated, skipped, error: error.message };
        }
        inserted += toInsert.length;
      }

      for (const u of toUpdate) {
        const { error } = await client
          .from("hub_onbid_items")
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

/** MOCK- 샘플·raw.mock 잔여 행 삭제 (키가 있을 때 수집 전·핫픽스) */
export async function deleteMockOnbidItems(options?: {
  useServiceRole?: boolean;
}): Promise<{ deleted: number; error?: string }> {
  try {
    const client = options?.useServiceRole
      ? createServiceRoleSupabaseClient()
      : await createBearerClient();

    const { data: byPrefix, error: e1 } = await client
      .from("hub_onbid_items")
      .delete()
      .like("cltr_mng_no", "MOCK-%")
      .select("id");
    if (e1) return { deleted: 0, error: e1.message };

    // raw_snapshot.mock = true (접두가 다른 경우 대비)
    const { data: byFlag, error: e2 } = await client
      .from("hub_onbid_items")
      .delete()
      .contains("raw_snapshot", { mock: true })
      .select("id");
    if (e2) {
      // contains 미지원 환경이면 접두 삭제분만 반환
      return { deleted: byPrefix?.length ?? 0 };
    }

    const ids = new Set([
      ...(byPrefix ?? []).map((r: { id: string }) => r.id),
      ...(byFlag ?? []).map((r: { id: string }) => r.id),
    ]);
    return { deleted: ids.size };
  } catch (e) {
    unstable_rethrow(e);
    return {
      deleted: 0,
      error: e instanceof Error ? e.message : "샘플 삭제 실패",
    };
  }
}

export async function markOnbidCollectResult(input: {
  ok: boolean;
  message: string;
  useServiceRole?: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const client = input.useServiceRole
      ? createServiceRoleSupabaseClient()
      : await createBearerClient();
    const { error } = await client.from("hub_onbid_settings").upsert(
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

export function canUseServiceRoleForOnbidCollect(): boolean {
  return isServiceRoleConfigured();
}

/**
 * 나라장터 알림과 분리된 온비드 키워드·초특가 요약.
 * (요구: build_onbid_alert_summary)
 */
export async function build_onbid_alert_summary(options?: {
  useServiceRole?: boolean;
}): Promise<OnbidAlertSummary> {
  try {
    const client = options?.useServiceRole
      ? createServiceRoleSupabaseClient()
      : await createBearerClient();

    const [{ data: settingsRow }, { data: itemRows }] = await Promise.all([
      client
        .from("hub_onbid_settings")
        .select("keywords")
        .eq("id", 1)
        .maybeSingle(),
      client
        .from("hub_onbid_items")
        .select(ITEM_SELECT)
        .neq("status", "excluded")
        .order("collected_at", { ascending: false })
        .limit(500),
    ]);

    const keywords =
      (settingsRow as { keywords: string[] | null } | null)?.keywords ?? [];
    const items =
      (itemRows as ItemRow[] | null)?.map(rowToItem) ?? [];
    return buildOnbidAlertSummary(items, keywords);
  } catch {
    return {
      keywordHits: [],
      superDeals: [],
      message: "온비드 알림: 요약을 만들지 못했습니다.",
    };
  }
}
