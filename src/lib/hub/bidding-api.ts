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

/** lookbackDays(1~7)를 단일 구간으로 (API 최대 7일) */
export function buildLookbackWindow(lookbackDays: number, now = new Date()): {
  inqryBgnDt: string;
  inqryEndDt: string;
} {
  const days = Math.min(7, Math.max(1, lookbackDays));
  const end = now;
  const start = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return {
    inqryBgnDt: formatInqryDt(start),
    inqryEndDt: formatInqryDt(end),
  };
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
  const regionFromItem =
    str(item.prtcptLmtRgnNm) ||
    str(item.jntcontrctDutyRgnNm1) ||
    str(item.rgnLmtBidLocplcJdgmBssNm);

  return {
    bidNtceNo,
    bidNtceOrd: str(item.bidNtceOrd) || "000",
    title: str(item.bidNtceNm),
    ntceInsttNm: str(item.ntceInsttNm),
    dminsttNm: str(item.dminsttNm),
    regionLabel: regionFromItem || regionHint || "전국",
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

function extractItems(payload: unknown): Record<string, unknown>[] {
  throwIfGatewayError(payload);

  const root = asRecord(payload);
  if (!root) return [];

  const response = asRecord(root.response) ?? root;
  const header = asRecord(response.header);
  const resultCode = str(header?.resultCode ?? root.resultCode);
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
 * serviceKey는 포털에서 이미 % 인코딩된 경우가 많음.
 * URLSearchParams에 넣으면 이중 인코딩되어 SERVICE KEY 오류가 납니다.
 */
function buildBidApiUrl(
  operation: string,
  key: string,
  params: Record<string, string>,
): string {
  const qs = new URLSearchParams(params);
  const encodedKey = /%[0-9A-Fa-f]{2}/.test(key)
    ? key
    : encodeURIComponent(key);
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
  const totalCount = Number(body?.totalCount ?? 0) || 0;
  const regionHint = params.prtcptLmtRgnCd
    ? regionLabelForCode(params.prtcptLmtRgnCd)
    : "";

  const items = extractItems(payload)
    .map((row) => mapApiItem(row, params.bizType, regionHint))
    .filter((x): x is BidApiItem => Boolean(x));

  return { items, totalCount, pageNo, numOfRows };
}

/** 한 조건의 전체 페이지 순회 (상한으로 폭주 방지) */
export async function fetchAllBidPpsPages(
  params: Omit<BidSearchParams, "pageNo">,
  maxPages = 20,
): Promise<BidApiItem[]> {
  const out: BidApiItem[] = [];
  let pageNo = 1;
  let totalCount = Infinity;

  while (pageNo <= maxPages && out.length < totalCount) {
    const page = await fetchBidPpsPage({ ...params, pageNo });
    totalCount = page.totalCount;
    out.push(...page.items);
    if (page.items.length === 0) break;
    if (out.length >= totalCount) break;
    pageNo += 1;
  }

  return out;
}
