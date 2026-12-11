/**
 * 온비드 공매 수집 오케스트레이션.
 * 키 값은 로그·메시지에 넣지 않습니다.
 *
 * - ONBID_MOCK_MODE=true → 샘플 5건 upsert (실 API 없음)
 * - 키 없고 mock 아님 → skipped
 * - 동산·차량 목록 + (설정에 있으면) 불용품
 */

import {
  fetchAllOnbidListPages,
  fetchDisusePages,
  type OnbidApiItem,
} from "@/lib/hub/onbid-api";
import {
  isOnbidApiKeyConfigured,
  isOnbidMockMode,
} from "@/lib/hub/onbid-env";
import {
  getOnbidSettings,
  getOnbidSettingsWithServiceRole,
  markOnbidCollectResult,
  upsertCollectedOnbidItems,
} from "@/lib/hub/onbid";
import {
  listMockOnbidItems,
  type OnbidSettings,
  type OnbidSource,
} from "@/lib/hub/onbid-shared";

export type OnbidCollectResult = {
  ok: boolean;
  skipped: boolean;
  mock: boolean;
  message: string;
  fetched: number;
  inserted: number;
  updated: number;
  unchanged: number;
  filteredOut: number;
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

function dedupeKey(item: OnbidApiItem): string {
  return `${item.cltrMngNo}|${item.pbctCdtnNo}`;
}

function mockItemsToApi(): OnbidApiItem[] {
  return listMockOnbidItems().map((m) => ({
    cltrMngNo: m.cltrMngNo,
    pbctCdtnNo: m.pbctCdtnNo,
    source: m.source,
    title: m.title,
    categoryLabel: m.categoryLabel,
    orgNm: m.orgNm,
    regionLabel: m.regionLabel,
    prptDivCd: m.prptDivCd,
    prptDivNm: m.prptDivNm,
    apslEvlAmt: m.apslEvlAmt,
    lowstBidPrc: m.lowstBidPrc,
    lowstBidPrcText: m.lowstBidPrcText,
    bidRatio: m.bidRatio,
    usbdNft: m.usbdNft,
    pbctNsq: m.pbctNsq,
    bidBeginAt: m.bidBeginAt,
    bidEndAt: m.bidEndAt,
    pbctStatCd: m.pbctStatCd,
    pbctStatNm: m.pbctStatNm,
    detailUrl: m.detailUrl,
    isSuperDeal: m.isSuperDeal,
    suggestUpcoming: m.status === "upcoming",
    raw: { mock: true, cltrMngNo: m.cltrMngNo },
  }));
}

export async function runOnbidCollect(options?: {
  settings?: OnbidSettings;
  useServiceRole?: boolean;
}): Promise<OnbidCollectResult> {
  const useServiceRole = Boolean(options?.useServiceRole);
  const mockMode = isOnbidMockMode();

  if (mockMode) {
    const items = mockItemsToApi();
    const up = await upsertCollectedOnbidItems(items, { useServiceRole });
    const message = up.error
      ? `mock 저장 실패: ${up.error}`
      : `ONBID_MOCK_MODE — 샘플 ${items.length}건 (추가 ${up.inserted} · 갱신 ${up.updated} · 동일 ${up.skipped})`;
    await markOnbidCollectResult({
      ok: !up.error,
      message,
      useServiceRole,
    });
    return {
      ok: !up.error,
      skipped: false,
      mock: true,
      message,
      fetched: items.length,
      inserted: up.inserted,
      updated: up.updated,
      unchanged: up.skipped,
      filteredOut: 0,
      apiTotalCount: items.length,
    };
  }

  if (!isOnbidApiKeyConfigured()) {
    const message =
      "ONBID_API_KEY 미설정 — 실수집을 건너뛰었습니다. 키 전 개발은 ONBID_MOCK_MODE=true 를 쓰거나 Vercel/Cursor Secrets / .env.local 에 ONBID_API_KEY 를 등록하세요.";
    await markOnbidCollectResult({ ok: false, message, useServiceRole });
    return {
      ok: false,
      skipped: true,
      mock: false,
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
      ? await getOnbidSettingsWithServiceRole()
      : (await getOnbidSettings()).settings);

  const sources: OnbidSource[] = settings.sources;
  if (sources.length === 0) {
    const message = "수집 소스(동산·차량·불용품)가 설정에 없습니다.";
    await markOnbidCollectResult({ ok: false, message, useServiceRole });
    return {
      ok: false,
      skipped: false,
      mock: false,
      message,
      fetched: 0,
      inserted: 0,
      updated: 0,
      unchanged: 0,
      filteredOut: 0,
      apiTotalCount: 0,
    };
  }

  const regions =
    settings.regions.length > 0 ? settings.regions : [""]; // 빈 문자열 = 전국(지역 파라미터 생략)
  const prptCds =
    settings.prptDivCds.length > 0
      ? settings.prptDivCds
      : ["0004", "0010", "0005", "0002"];
  // API는 콤마로 복수 prptDivCd 허용
  const prptJoined = prptCds.join(",");

  const bag = new Map<string, OnbidApiItem>();
  let apiTotalCount = 0;
  let filteredOut = 0;
  const errors: string[] = [];

  try {
    for (const source of sources) {
      if (source === "disuse") {
        try {
          const { items, totalCount } = await fetchDisusePages({
            maxPages: 3,
          });
          apiTotalCount += totalCount;
          for (const item of items) {
            if (matchesExclude(item.title, settings.excludeKeywords)) {
              filteredOut += 1;
              continue;
            }
            if (!matchesAnyKeyword(item.title, settings.keywords)) {
              filteredOut += 1;
              continue;
            }
            bag.set(dedupeKey(item), item);
          }
        } catch (e) {
          errors.push(
            `불용품: ${e instanceof Error ? e.message : "조회 실패"}`,
          );
        }
        continue;
      }

      for (const region of regions) {
        try {
          const { items, totalCount } = await fetchAllOnbidListPages({
            source,
            prptDivCd: prptJoined,
            pvctTrgtYn: settings.pvctTrgtYn,
            lctnSdnm: region || undefined,
            numOfRows: 100,
            maxPages: region ? 10 : 5,
          });
          apiTotalCount += totalCount;
          for (const item of items) {
            if (matchesExclude(item.title, settings.excludeKeywords)) {
              filteredOut += 1;
              continue;
            }
            if (!matchesAnyKeyword(item.title, settings.keywords)) {
              filteredOut += 1;
              continue;
            }
            bag.set(dedupeKey(item), item);
          }
        } catch (e) {
          errors.push(
            `${source}${region ? `/${region}` : ""}: ${e instanceof Error ? e.message : "조회 실패"}`,
          );
        }
      }
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : "온비드 수집 실패";
    await markOnbidCollectResult({ ok: false, message, useServiceRole });
    return {
      ok: false,
      skipped: false,
      mock: false,
      message,
      fetched: 0,
      inserted: 0,
      updated: 0,
      unchanged: 0,
      filteredOut,
      apiTotalCount,
    };
  }

  const list = [...bag.values()];
  const up = await upsertCollectedOnbidItems(list, { useServiceRole });

  const parts = [
    `수신 ${list.length}`,
    `추가 ${up.inserted}`,
    `갱신 ${up.updated}`,
    `동일 ${up.skipped}`,
    `필터제외 ${filteredOut}`,
    `API total ${apiTotalCount}`,
  ];
  if (errors.length > 0) {
    parts.push(`부분오류 ${errors.slice(0, 3).join("; ")}`);
  }
  if (up.error) {
    parts.push(`저장오류 ${up.error}`);
  }

  const ok = !up.error && errors.length === 0;
  const message = `온비드 수집: ${parts.join(" · ")}`;
  await markOnbidCollectResult({ ok, message, useServiceRole });

  return {
    ok,
    skipped: false,
    mock: false,
    message,
    fetched: list.length,
    inserted: up.inserted,
    updated: up.updated,
    unchanged: up.skipped,
    filteredOut,
    apiTotalCount,
  };
}
