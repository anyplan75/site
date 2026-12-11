/**
 * 나라장터 공고 수집 오케스트레이션.
 * 키 값은 로그·메시지에 넣지 않습니다.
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
import {
  isBidBizType,
  type BidBizType,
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
  /** 조건별 API totalCount 합(업무×지역×키워드). 배너·진단용 */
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

/**
 * 설정 기반 수집.
 * - 키 없으면 skipped=true (모의/배포 전 UI용)
 * - 지역: 코드별 요청 (응답에 지역명 없을 수 있어 요청 힌트 저장)
 * - 키워드: API bidNtceNm 부분검색 OR 로컬 필터
 * - 제외키워드: 로컬 필터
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

  const { inqryBgnDt, inqryEndDt } = buildLookbackWindow(settings.lookbackDays);
  const regions =
    settings.regions.length > 0 ? settings.regions : [""]; // "" = 전국(필터 없음)
  const keywords =
    settings.keywords.length > 0 ? settings.keywords : [""];

  const bag = new Map<string, BidApiItem>();
  let filteredOut = 0;
  let apiTotalCount = 0;

  const filterHintEarly = [
    `업무 ${bizTypes.join(",")}`,
    settings.regions.length ? `지역 ${settings.regions.length}개` : "지역 전국",
    settings.keywords.length
      ? `키워드 ${settings.keywords.length}개`
      : "키워드 없음",
  ].join(" · ");

  try {
    // 조회 시작 즉시 배너 — 타임아웃 전에 기간·필터를 남김
    await markCollectResult({
      ok: true,
      message: `수집 시작 · ${filterHintEarly} · 기간 ${inqryBgnDt}~${inqryEndDt}`,
      useServiceRole,
    });

    for (const bizType of bizTypes) {
      for (const region of regions) {
        for (const keyword of keywords) {
          // UI/cron 공통: 페이지 상한으로 함수 타임아웃 전에 totalCount·일부 저장 보장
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
            8,
          );
          apiTotalCount += page.apiTotalCount;
          await markCollectResult({
            ok: true,
            message: `수집 중 · ${bizType} API totalCount ${page.apiTotalCount} (누적 ${apiTotalCount}) · 수신 ${page.items.length} · ${filterHintEarly} · 기간 ${inqryBgnDt}~${inqryEndDt}`,
            useServiceRole,
          });

          for (const item of page.items) {
            if (matchesExclude(item.title, settings.excludeKeywords)) {
              filteredOut += 1;
              continue;
            }
            // 키워드를 API에 안 넣은 경우(빈 문자열 루프) 로컬 OR 필터
            if (
              settings.keywords.length > 0 &&
              !keyword &&
              !matchesAnyKeyword(item.title, settings.keywords)
            ) {
              filteredOut += 1;
              continue;
            }
            bag.set(dedupeKey(item), item);
          }
        }
      }
    }

    const list = [...bag.values()];
    const filterHint = [
      `업무 ${bizTypes.join(",")}`,
      settings.regions.length
        ? `지역 ${settings.regions.length}개`
        : "지역 전국",
      settings.keywords.length
        ? `키워드 ${settings.keywords.length}개(${settings.keywords.slice(0, 3).join("/")})`
        : "키워드 없음",
    ].join(" · ");

    async function remember(ok: boolean, message: string): Promise<string> {
      const marked = await markCollectResult({ ok, message, useServiceRole });
      if (!marked.ok && marked.error) {
        return `${message} · 배너기록실패: ${marked.error}`.slice(0, 1000);
      }
      return message;
    }

    // upsert 전에 배너 갱신 — 대량 저장 중 타임아웃 돼도 조회 결과는 남김
    if (list.length > 0) {
      await remember(
        true,
        `조회 완료 · API totalCount ${apiTotalCount} · 저장대상 ${list.length}건 저장 중… · ${filterHint} · 기간 ${inqryBgnDt}~${inqryEndDt}`,
      );
    }

    if (list.length === 0) {
      const tip =
        apiTotalCount > 0
          ? " API는 건수가 있으나 로컬 제외필터·매핑에서 걸러졌습니다."
          : settings.regions.length > 0
            ? " 지역 체크를 모두 해제(전국)한 뒤 설정 저장 → 다시 수집해 보세요."
            : " 조회기간(최대 7일)·키워드·제외어를 확인한 뒤 다시 수집해 보세요.";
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
      `수집 완료 · API totalCount ${apiTotalCount} · 저장대상 ${list.length}건 · 신규 ${upsert.inserted} · 변경 ${upsert.updated} · 동일 ${upsert.skipped} · 제외필터 ${filteredOut} · ${filterHint} · 기간 ${inqryBgnDt}~${inqryEndDt}`,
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
    // 키 값이 메시지에 섞이지 않도록 길이만 가드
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
