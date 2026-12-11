/**
 * 온비드 공매 수집 오케스트레이션.
 * 키 값은 로그·메시지에 넣지 않습니다.
 *
 * - 키 없음 → skipped (샘플 upsert 없음)
 * - 키 있음 → 실 API만 · 잔여 MOCK-* 행 삭제
 * - 동산·차량 목록 + (설정에 있으면) 불용품
 */

import {
  fetchAllOnbidListPages,
  fetchDisusePages,
  type OnbidApiItem,
} from "@/lib/hub/onbid-api";
import { isOnbidApiKeyConfigured } from "@/lib/hub/onbid-env";
import {
  deleteMockOnbidItems,
  getOnbidSettings,
  getOnbidSettingsWithServiceRole,
  markOnbidCollectResult,
  upsertCollectedOnbidItems,
} from "@/lib/hub/onbid";
import type { OnbidSettings, OnbidSource } from "@/lib/hub/onbid-shared";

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
  mockDeleted: number;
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

export async function runOnbidCollect(options?: {
  settings?: OnbidSettings;
  useServiceRole?: boolean;
}): Promise<OnbidCollectResult> {
  const useServiceRole = Boolean(options?.useServiceRole);

  if (!isOnbidApiKeyConfigured()) {
    const message =
      "ONBID_API_KEY 미설정 — 실수집을 건너뛰었습니다. Vercel Production / Cursor Secrets / .env.local 에 등록하세요. (샘플 목록은 넣지 않습니다)";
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
      mockDeleted: 0,
    };
  }

  // 키가 있으면 잔여 샘플 행 제거
  const mockCleanup = await deleteMockOnbidItems({ useServiceRole });
  const mockDeleted = mockCleanup.deleted;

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
      mockDeleted,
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
      mockDeleted,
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
  if (mockDeleted > 0) {
    parts.push(`샘플삭제 ${mockDeleted}`);
  }
  if (errors.length > 0) {
    parts.push(`부분오류 ${errors.slice(0, 3).join("; ")}`);
  }
  if (up.error) {
    parts.push(`저장오류 ${up.error}`);
  }

  // 일부 소스(예: 차량 403)만 실패해도 동산 등 수신 건이 있으면 전체 실패로 치지 않음
  const partialOk = errors.length > 0 && list.length > 0 && !up.error;
  const ok = !up.error && (errors.length === 0 || list.length > 0);
  const prefix = partialOk ? "온비드 부분성공" : "온비드 수집";
  const message = `${prefix}: ${parts.join(" · ")}`;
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
    mockDeleted,
  };
}
