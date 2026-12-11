/**
 * 조달청 나라장터 BidPublicInfoService02 클라이언트.
 * 참고: 조달청_OpenAPI참고자료_나라장터_입찰공고정보서비스_1.3_261110
 * Base: https://apis.data.go.kr/1230000/ad/BidPublicInfoService02
 *
 * PPSSrch 조회구분(inqryDiv): 1=공고게시일시, 2=개찰일시 (공고번호 아님)
 * 조회기간: 최대 7일 (2026-11-10~)
 */

import {
  BID_BIZ_TYPES,
  pickRegionLabel,
  regionLabelForCode,
  type BidBizType,
} from "@/lib/hub/bidding-shared";
import { getNarajangteoApiKey } from "@/lib/hub/bidding-env";

export const BID_PUBLIC_INFO_BASE =
  "https://apis.data.go.kr/1230000/ad/BidPublicInfoService02";

/** 나라장터검색조건 PPSSrch 오퍼레이션 (영문명 + 02) */
export const BID_PPS_OPERATION: Record<BidBizType, string> = {
  cnstwk: "getBidPblancListInfoCnstwkPPSSrch02",
  servc: "getBidPblancListInfoServcPPSSrch02",
  frgcpt: "getBidPblancListInfoFrgcptPPSSrch02",
  thng: "getBidPblancListInfoThngPPSSrch02",
  etc: "getBidPblancListInfoEtcPPSSrch02",
};

/** 첨부파일정보조회 (PR2) */
export const BID_ATCH_FILE_OPERATION = "getBidPblancListInfoAtchFileInfo02";

export type BidApiItem = {
  bidNtceNo: string;
  bidNtceOrd: string;
  title: string;
  ntceInsttNm: string;
  dminsttNm: string;
  regionLabel: string;
  budgetAmount: number | null;
  presmptPrice: number | null;
  bidNtceDt: string | null;
  bidClseDt: string | null;
  opengDt: string | null;
  detailUrl: string;
  noticeUrl: string;
  ntceKindNm: string;
  bidMethdNm: string;
  cntrctCnclsMthdNm: string;
  bizType: BidBizType;
  /** 제주 제한 vs 전국(제주참여가능). 수집 오케스트레이션에서 부여 */
  collectScope?: "jeju" | "nationwide_open";
  raw: Record<string, unknown>;
};

export type BidSearchParams = {
  bizType: BidBizType;
  /** YYYYMMDDHHMM */
  inqryBgnDt: string;
  /** YYYYMMDDHHMM */
  inqryEndDt: string;
  /** 1=공고게시일시, 2=개찰일시 */
  inqryDiv?: "1" | "2";
  bidNtceNm?: string;
  prtcptLmtRgnCd?: string;
  pageNo?: number;
  numOfRows?: number;
  bidClseExcpYn?: "Y" | "N";
};

function asRecord(v: unknown): Record<string, unknown> | null {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    return v as Record<string, unknown>;
  }
  return null;
}

function str(v: unknown): string {
  if (v == null) return "";
  return String(v).trim();
}

function parseAmount(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** "YYYY-MM-DD HH:MM:SS" → ISO (Asia/Seoul 벽시계를 UTC로 해석하지 않고 +09:00 부여) */
export function parseG2bDateTime(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  const m = s.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/,
  );
  if (!m) {
    const t = Date.parse(s);
    return Number.isNaN(t) ? null : new Date(t).toISOString();
  }
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}+09:00`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function formatInqryDt(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  let hour = get("hour");
  // 일부 환경에서 24시 표기 → API용 00으로 보정
  if (hour === "24") hour = "00";
  return `${get("year")}${get("month")}${get("day")}${hour}${get("minute")}`;
}

/** Asia/Seoul 달력 YMD (숫자) */
export function seoulYmdParts(d: Date): { y: number; m: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  return { y: get("year"), m: get("month"), day: get("day") };
}

/**
 * lookbackDays(1~7) → 서울 달력일 기준 단일 구간.
 * docx 샘플처럼 시작 0000 · 종료 2359. (now - N×24h 는 달력 8일에 걸려 빈 결과가 나기 쉬움)
 * 예: 7일 → 오늘 포함 7개 달력일 = (오늘-6일)0000 ~ 오늘2359
 */
export function buildLookbackWindow(lookbackDays: number, now = new Date()): {
  inqryBgnDt: string;
  inqryEndDt: string;
} {
  const days = Math.min(7, Math.max(1, lookbackDays));
  const { y, m, day } = seoulYmdParts(now);
  const endUtc = Date.UTC(y, m - 1, day);
  const startUtc = Date.UTC(y, m - 1, day - (days - 1));
  const pad = (n: number) => String(n).padStart(2, "0");
  const end = new Date(endUtc);
  const start = new Date(startUtc);
  return {
    inqryBgnDt: `${start.getUTCFullYear()}${pad(start.getUTCMonth() + 1)}${pad(start.getUTCDate())}0000`,
    inqryEndDt: `${end.getUTCFullYear()}${pad(end.getUTCMonth() + 1)}${pad(end.getUTCDate())}2359`,
  };
}

/**
 * 공공데이터포털 Encoding/Decoding 키 정규화 (g2b-mcp와 동일).
 * % 인코딩된 값은 한 번 디코드한 뒤 URLSearchParams/encodeURIComponent 로 다시 1회만 인코딩.
 */
export function normalizeServiceKey(rawKey: string): string {
  const key = rawKey.trim();
  if (!key) return "";
  try {
    return /%[0-9A-Fa-f]{2}/.test(key) ? decodeURIComponent(key) : key;
  } catch {
    return key;
  }
}

export function mapApiItem(
  item: Record<string, unknown>,
  bizType: BidBizType,
  regionHint = "",
): BidApiItem | null {
  const bidNtceNo = str(item.bidNtceNo);
  if (!bidNtceNo) return null;

  const asign = parseAmount(item.asignBdgtAmt);
  const presmpt = parseAmount(item.presmptPrce);
  const ntceInsttNm = str(item.ntceInsttNm);
  const dminsttNm = str(item.dminsttNm);
  // rgnLmtBidLocplcJdgmBssNm 은 '본사소재지' 같은 판정기준이 많아 제외
  // 참가제한이 전국이어도 수요·공고기관명에서 시·도 추론
  const regionFromItem = pickRegionLabel(
    str(item.prtcptLmtRgnNm),
    str(item.jntcontrctDutyRgnNm1),
    str(item.jntcontrctDutyRgnNm2),
    regionHint,
    dminsttNm,
    ntceInsttNm,
  );

  return {
    bidNtceNo,
    bidNtceOrd: str(item.bidNtceOrd) || "000",
    title: str(item.bidNtceNm),
    ntceInsttNm,
    dminsttNm,
    regionLabel: regionFromItem || "전국",
    budgetAmount: asign ?? presmpt,
    presmptPrice: presmpt,
    bidNtceDt: parseG2bDateTime(str(item.bidNtceDt)),
    bidClseDt: parseG2bDateTime(str(item.bidClseDt)),
    opengDt: parseG2bDateTime(str(item.opengDt)),
    detailUrl: str(item.bidNtceDtlUrl) || str(item.bidNtceUrl),
    noticeUrl: str(item.bidNtceUrl) || str(item.bidNtceDtlUrl),
    ntceKindNm: str(item.ntceKindNm),
    bidMethdNm: str(item.bidMethdNm),
    cntrctCnclsMthdNm: str(item.cntrctCnclsMthdNm),
    bizType,
    raw: item,
  };
}

/** 공공데이터 GW 오류(키 미등록·트래픽 등) — 키 값은 메시지에 넣지 않음 */
function throwIfGatewayError(payload: unknown): void {
  const root = asRecord(payload);
  if (!root) return;

  const openApi = asRecord(root.OpenAPI_ServiceResponse);
  const cmm =
    asRecord(openApi?.cmmMsgHeader) ??
    asRecord(root.cmmMsgHeader) ??
    null;
  if (cmm) {
    const code = str(cmm.returnReasonCode || cmm.errMsg || cmm.returnAuthMsg);
    const msg =
      str(cmm.errMsg) ||
      str(cmm.returnAuthMsg) ||
      str(cmm.returnReasonCode) ||
      "게이트웨이 오류";
    throw new Error(`나라장터 GW 오류(${code || "?"}): ${msg}`);
  }
}

/** resultCode 03 = 조회 결과 없음(No Data) — 오류가 아니라 빈 목록 */
function isEmptyResultCode(code: string): boolean {
  return code === "03";
}

function extractResultCode(payload: unknown): string {
  const root = asRecord(payload);
  if (!root) return "";
  const response = asRecord(root.response) ?? root;
  const header = asRecord(response.header);
  return str(header?.resultCode ?? root.resultCode);
}

function extractItems(payload: unknown): Record<string, unknown>[] {
  throwIfGatewayError(payload);

  const root = asRecord(payload);
  if (!root) return [];

  const response = asRecord(root.response) ?? root;
  const header = asRecord(response.header);
  const resultCode = str(header?.resultCode ?? root.resultCode);
  if (isEmptyResultCode(resultCode)) return [];
  if (resultCode && resultCode !== "00" && resultCode !== "0") {
    const msg = str(header?.resultMsg ?? root.resultMsg) || "API 오류";
    throw new Error(`나라장터 API 오류(${resultCode}): ${msg}`);
  }

  const body = asRecord(response.body) ?? response;
  const itemsWrap = body.items ?? body.item;
  if (!itemsWrap) return [];

  if (Array.isArray(itemsWrap)) {
    return itemsWrap
      .map((x) => asRecord(x))
      .filter((x): x is Record<string, unknown> => Boolean(x));
  }

  const wrap = asRecord(itemsWrap);
  if (!wrap) return [];
  const inner = wrap.item;
  if (Array.isArray(inner)) {
    return inner
      .map((x) => asRecord(x))
      .filter((x): x is Record<string, unknown> => Boolean(x));
  }
  const one = asRecord(inner);
  return one ? [one] : [];
}

/**
 * serviceKey는 디코드 후 1회만 인코딩 (이중 인코딩 → SERVICE KEY 오류 방지).
 */
function buildBidApiUrl(
  operation: string,
  key: string,
  params: Record<string, string>,
): string {
  const qs = new URLSearchParams(params);
  const encodedKey = encodeURIComponent(normalizeServiceKey(key));
  return `${BID_PUBLIC_INFO_BASE}/${operation}?serviceKey=${encodedKey}&${qs.toString()}`;
}

export type BidApiPageResult = {
  items: BidApiItem[];
  totalCount: number;
  pageNo: number;
  numOfRows: number;
};

/**
 * PPSSrch 한 페이지 조회.
 * 키가 없으면 throw — 호출 측에서 isNarajangteoApiKeyConfigured 확인.
 */
export async function fetchBidPpsPage(
  params: BidSearchParams,
): Promise<BidApiPageResult> {
  const key = getNarajangteoApiKey();
  if (!key) {
    throw new Error(
      "NARAJANGTEO_API_KEY 가 없습니다. Vercel/Cursor Secrets 또는 .env.local 에 등록해 주세요.",
    );
  }

  if (!BID_BIZ_TYPES.includes(params.bizType)) {
    throw new Error(`지원하지 않는 업무구분: ${params.bizType}`);
  }

  const op = BID_PPS_OPERATION[params.bizType];
  const pageNo = params.pageNo ?? 1;
  const numOfRows = params.numOfRows ?? 100;
  const query: Record<string, string> = {
    type: "json",
    numOfRows: String(numOfRows),
    pageNo: String(pageNo),
    inqryDiv: params.inqryDiv ?? "1",
    inqryBgnDt: params.inqryBgnDt,
    inqryEndDt: params.inqryEndDt,
  };
  if (params.bidNtceNm) query.bidNtceNm = params.bidNtceNm;
  if (params.prtcptLmtRgnCd) query.prtcptLmtRgnCd = params.prtcptLmtRgnCd;
  // bidClseExcpYn 은 기본 미전송(과도한 0건 필터 방지). 필요 시만 호출측에서 지정.

  const url = buildBidApiUrl(op, key, query);
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
    // 공공 API 지연·행 시 함수 전체가 타임아웃 나지 않도록 요청 단위 제한
    signal: AbortSignal.timeout(20_000),
  });

  const rawText = await res.text();
  if (!res.ok) {
    const snippet = rawText.replace(/\s+/g, " ").slice(0, 180);
    throw new Error(
      `나라장터 HTTP ${res.status}${snippet ? `: ${snippet}` : ""}`.replace(
        /serviceKey=[^&\s"']+/gi,
        "serviceKey=***",
      ),
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawText) as unknown;
  } catch {
    const looksXml = rawText.trimStart().startsWith("<");
    throw new Error(
      looksXml
        ? "나라장터 응답이 XML입니다. serviceKey·오퍼레이션·type=json 을 확인하세요."
        : "나라장터 응답 JSON 파싱에 실패했습니다.",
    );
  }

  const root = asRecord(payload);
  const response = asRecord(root?.response) ?? root;
  const body = asRecord(response?.body) ?? response;
  const resultCode = extractResultCode(payload);
  const totalCount = isEmptyResultCode(resultCode)
    ? 0
    : Number(body?.totalCount ?? 0) || 0;
  const regionHint = params.prtcptLmtRgnCd
    ? regionLabelForCode(params.prtcptLmtRgnCd)
    : "";

  const rawRows = extractItems(payload);
  const items = rawRows
    .map((row) => mapApiItem(row, params.bizType, regionHint))
    .filter((x): x is BidApiItem => Boolean(x));

  // API는 건수가 있는데 매핑에서 전부 버린 경우 — 호출측에서 totalCount로 구분
  if (totalCount > 0 && rawRows.length > 0 && items.length === 0) {
    throw new Error(
      `나라장터 응답 ${totalCount}건이나 bidNtceNo 매핑 결과가 0건입니다. 응답 필드명을 확인하세요.`,
    );
  }

  return { items, totalCount, pageNo, numOfRows };
}

export type BidApiFetchAllResult = {
  items: BidApiItem[];
  /** 첫 페이지 기준 API totalCount (해당 조건 전체 건수) */
  apiTotalCount: number;
};

/** 한 조건의 전체 페이지 순회 (상한으로 폭주 방지) */
export async function fetchAllBidPpsPages(
  params: Omit<BidSearchParams, "pageNo">,
  maxPages = 20,
): Promise<BidApiFetchAllResult> {
  const out: BidApiItem[] = [];
  let pageNo = 1;
  let totalCount = Infinity;
  let apiTotalCount = 0;

  while (pageNo <= maxPages && out.length < totalCount) {
    const page = await fetchBidPpsPage({ ...params, pageNo });
    if (pageNo === 1) apiTotalCount = page.totalCount;
    totalCount = page.totalCount;
    out.push(...page.items);
    if (page.items.length === 0) break;
    if (out.length >= totalCount) break;
    pageNo += 1;
  }

  return { items: out, apiTotalCount };
}
