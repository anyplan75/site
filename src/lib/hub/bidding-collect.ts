/**
 * 나라장터 공고 수집 오케스트레이션.
 * 키 값은 로그·메시지에 넣지 않습니다.
 *
 * 두 목록을 같은 목적사업 키워드·업종으로 수집합니다.
 * - jeju: 설정 지역(기본 제주도 50)
 * - nationwide_open: 지역 조건 없이 조회 후, 제주 업체 참여 가능만 남김
 */

import {
  buildLookbackWindow,
  fetchAllBidPpsPages,
  type BidApiItem,
} from "@/lib/hub/bidding-api";
import { isNarajangteoApiKeyConfigured } from "@/lib/hub/bidding-env";
import {
  getBidSettings,
  getBidSettingsWithServiceRole,
  markCollectResult,
  upsertCollectedBidItems,
} from "@/lib/hub/bidding";
import { isNationwideOpenForJeju } from "@/lib/hub/bidding-presets.server";
import {
  BID_HQ_REGION_CODE,
  isBidBizType,
  type BidBizType,
  type BidCollectScope,
  type BidSettings,
} from "@/lib/hub/bidding-shared";

export type CollectResult = {
  ok: boolean;
  skipped: boolean;
  message: string;
  fetched: number;
  inserted: number;
  updated: number;
  unchanged: number;
  filteredOut: number;
  /** 조건별 API totalCount 합(업무×지역×키워드×범위). 배너·진단용 */
  apiTotalCount: number;
};

function matchesExclude(title: string, exclude: string[]): boolean {
  const t = title.toLowerCase();
  return exclude.some((k) => k && t.includes(k.toLowerCase()));
}

function matchesAnyKeyword(title: string, keywords: string[]): boolean {
  if (keywords.length === 0) return true;
  const t = title.toLowerCase();
  return keywords.some((k) => k && t.includes(k.toLowerCase()));
}

function dedupeKey(item: BidApiItem): string {
  return `${item.bizType}|${item.bidNtceNo}|${item.bidNtceOrd}`;
}

/** 겹치면 제주 목록을 우선 */
function preferScope(
  prev: BidCollectScope | undefined,
  next: BidCollectScope,
): BidCollectScope {
  if (prev === "jeju" || next === "jeju") return "jeju";
  return next;
}

type FetchPass = {
  scope: BidCollectScope;
  /** 빈 배열이면 지역 조건 없이 조회 */
  regions: string[];
  maxPages: number;
  /** nationwide_open만 로컬 필터 */
  requireNationwideOpen: boolean;
};

/**
 * 설정 기반 수집.
 * - 키 없으면 skipped=true (모의/배포 전 UI용)
 * - 키워드·업종은 제주·전국(제주참여가능) 공통
 * - 지역만 다름 (제주 코드 vs 전국 개방 필터)
 */
export async function runBidCollect(options?: {
  settings?: BidSettings;
  useServiceRole?: boolean;
}): Promise<CollectResult> {
  const useServiceRole = Boolean(options?.useServiceRole);

  if (!isNarajangteoApiKeyConfigured()) {
    const message =
      "NARAJANGTEO_API_KEY 미설정 — 실수집을 건너뛰었습니다. Vercel Production / Cursor Secrets / .env.local 에 같은 이름으로 등록하세요.";
    await markCollectResult({
      ok: false,
      message,
      useServiceRole,
    });
    return {
      ok: false,
      skipped: true,
      message,
      fetched: 0,
      inserted: 0,
      updated: 0,
      unchanged: 0,
      filteredOut: 0,
      apiTotalCount: 0,
    };
  }

  const settings =
    options?.settings ??
    (useServiceRole
      ? await getBidSettingsWithServiceRole()
      : (await getBidSettings()).settings);

  const bizTypes: BidBizType[] = settings.bizTypes.filter(isBidBizType);
  if (bizTypes.length === 0) {
    const message = "수집할 업무구분(용역·물품 등)이 설정에 없습니다.";
    await markCollectResult({ ok: false, message, useServiceRole });
    return {
      ok: false,
      skipped: false,
      message,
      fetched: 0,
      inserted: 0,
      updated: 0,
      unchanged: 0,
      filteredOut: 0,
      apiTotalCount: 0,
    };
  }

  // 목적사업 키워드 필수 — 빈 키워드로 전국 무제한 수집 금지
  if (settings.keywords.length === 0) {
    const message =
      "목적사업 키워드가 없습니다. 수집 설정에서 키워드를 넣은 뒤 다시 수집해 주세요.";
    await markCollectResult({ ok: false, message, useServiceRole });
    return {
      ok: false,
      skipped: false,
      message,
      fetched: 0,
      inserted: 0,
      updated: 0,
      unchanged: 0,
      filteredOut: 0,
      apiTotalCount: 0,
    };
  }

  const { inqryBgnDt, inqryEndDt } = buildLookbackWindow(settings.lookbackDays);
  // 제주 목록: 지역 미설정이면 본점 권역(제주도 전체)으로 강제
  const jejuRegions =
    settings.regions.length > 0 ? settings.regions : [BID_HQ_REGION_CODE];
  const keywords = settings.keywords;

  const bag = new Map<string, BidApiItem>();
  let filteredOut = 0;
  let apiTotalCount = 0;

  const filterHintEarly = [
    `업무 ${bizTypes.join(",")}`,
    `제주지역 ${jejuRegions.join(",")}`,
    `키워드 ${keywords.length}개`,
    "제주+전국(제주참여가능)",
  ].join(" · ");

  const passes: FetchPass[] = [
    {
      scope: "jeju",
      regions: jejuRegions,
      maxPages: 6,
      requireNationwideOpen: false,
    },
    {
      scope: "nationwide_open",
      regions: [],
      // 키워드×업종만으로도 페이지가 많아 타임아웃 방지
      maxPages: 4,
      requireNationwideOpen: true,
    },
  ];

  try {
    await markCollectResult({
      ok: true,
      message: `수집 시작 · ${filterHintEarly} · 기간 ${inqryBgnDt}~${inqryEndDt}`,
      useServiceRole,
    });

    for (const pass of passes) {
      const regionLoop =
        pass.regions.length > 0 ? pass.regions : [""];

      for (const bizType of bizTypes) {
        for (const region of regionLoop) {
          for (const keyword of keywords) {
            const page = await fetchAllBidPpsPages(
              {
                bizType,
                inqryBgnDt,
                inqryEndDt,
                inqryDiv: "1",
                bidNtceNm: keyword || undefined,
                prtcptLmtRgnCd: region || undefined,
                numOfRows: 100,
              },
              pass.maxPages,
            );
            apiTotalCount += page.apiTotalCount;
            await markCollectResult({
              ok: true,
              message: `수집 중 · ${pass.scope}/${bizType} API totalCount ${page.apiTotalCount} (누적 ${apiTotalCount}) · 수신 ${page.items.length} · ${filterHintEarly} · 기간 ${inqryBgnDt}~${inqryEndDt}`,
              useServiceRole,
            });

            for (const item of page.items) {
              if (matchesExclude(item.title, settings.excludeKeywords)) {
                filteredOut += 1;
                continue;
              }
              if (!matchesAnyKeyword(item.title, keywords)) {
                filteredOut += 1;
                continue;
              }
              if (
                pass.requireNationwideOpen &&
                !isNationwideOpenForJeju({
                  regionLabel: item.regionLabel,
                  dminsttNm: item.dminsttNm,
                  ntceInsttNm: item.ntceInsttNm,
                  raw: item.raw,
                })
              ) {
                filteredOut += 1;
                continue;
              }

              const key = dedupeKey(item);
              const prev = bag.get(key);
              const scope = preferScope(prev?.collectScope, pass.scope);
              bag.set(key, { ...item, collectScope: scope });
            }
          }
        }
      }
    }

    const list = [...bag.values()];
    const jejuCount = list.filter((x) => x.collectScope === "jeju").length;
    const openCount = list.filter(
      (x) => x.collectScope === "nationwide_open",
    ).length;
    const filterHint = [
      `업무 ${bizTypes.join(",")}`,
      `제주지역 ${jejuRegions.length}개`,
      `키워드 ${keywords.length}개(${keywords.slice(0, 3).join("/")})`,
      `제주 ${jejuCount}·전국개방 ${openCount}`,
    ].join(" · ");

    async function remember(ok: boolean, message: string): Promise<string> {
      const marked = await markCollectResult({ ok, message, useServiceRole });
      if (!marked.ok && marked.error) {
        return `${message} · 배너기록실패: ${marked.error}`.slice(0, 1000);
      }
      return message;
    }

    if (list.length > 0) {
      await remember(
        true,
        `조회 완료 · API totalCount ${apiTotalCount} · 저장대상 ${list.length}건 저장 중… · ${filterHint} · 기간 ${inqryBgnDt}~${inqryEndDt}`,
      );
    }

    if (list.length === 0) {
      const tip =
        apiTotalCount > 0
          ? " API는 건수가 있으나 로컬 제외필터·제주참여가능 판별·매핑에서 걸러졌습니다."
          : " 조회기간(최대 7일)·목적사업 키워드·제외어를 확인한 뒤 다시 수집해 보세요.";
      const message = await remember(
        true,
        `수집 0건 · API totalCount ${apiTotalCount} · ${filterHint} · 기간 ${inqryBgnDt}~${inqryEndDt} · 제외필터 ${filteredOut}.${tip} (API 키는 등록됨)`,
      );
      return {
        ok: true,
        skipped: false,
        message,
        fetched: 0,
        inserted: 0,
        updated: 0,
        unchanged: 0,
        filteredOut,
        apiTotalCount,
      };
    }

    const upsert = await upsertCollectedBidItems(list, { useServiceRole });
    if (upsert.error) {
      const message = await remember(
        false,
        `수집 저장 실패: ${upsert.error} · API totalCount ${apiTotalCount}`,
      );
      return {
        ok: false,
        skipped: false,
        message,
        fetched: list.length,
        inserted: upsert.inserted,
        updated: upsert.updated,
        unchanged: upsert.skipped,
        filteredOut,
        apiTotalCount,
      };
    }

    const message = await remember(
      true,
      `수집 완료 · API totalCount ${apiTotalCount} · 저장대상 ${list.length}건(제주 ${jejuCount}·전국개방 ${openCount}) · 신규 ${upsert.inserted} · 변경 ${upsert.updated} · 동일 ${upsert.skipped} · 제외필터 ${filteredOut} · ${filterHint} · 기간 ${inqryBgnDt}~${inqryEndDt}`,
    );
    return {
      ok: true,
      skipped: false,
      message,
      fetched: list.length,
      inserted: upsert.inserted,
      updated: upsert.updated,
      unchanged: upsert.skipped,
      filteredOut,
      apiTotalCount,
    };
  } catch (e) {
    const message =
      e instanceof Error ? e.message : "나라장터 수집 중 오류가 발생했습니다.";
    const safe = message.replace(/serviceKey=[^&\s]+/gi, "serviceKey=***");
    const remembered = await markCollectResult({
      ok: false,
      message: safe,
      useServiceRole,
    });
    const finalMsg =
      !remembered.ok && remembered.error
        ? `${safe} · 배너기록실패: ${remembered.error}`.slice(0, 1000)
        : safe;
    return {
      ok: false,
      skipped: false,
      message: finalMsg,
      fetched: 0,
      inserted: 0,
      updated: 0,
      unchanged: 0,
      filteredOut,
      apiTotalCount,
    };
  }
}
