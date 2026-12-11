/**
 * KAMCO 차세대 온비드 OpenAPI 클라이언트.
 * 동산: OnbidMvastListSrvc2/getMvastCltrList2
 * 차량: OnbidCarListSrvc2/getCarCltrList2
 * 불용품(선택): OnbidDisuseCmdtyInfSrvc/getDisuseCmdtyInf
 *
 * 키 값은 로그·에러 메시지에 넣지 않습니다.
 */

import { getOnbidApiKey } from "@/lib/hub/onbid-env";
import {
  ONBID_SOURCE_LABEL,
  computeOnbidBidRatio,
  isOnbidSuperDeal,
  type OnbidSource,
} from "@/lib/hub/onbid-shared";

export const ONBID_MVAST_BASE =
  "https://apis.data.go.kr/B010003/OnbidMvastListSrvc2";
export const ONBID_CAR_BASE =
  "https://apis.data.go.kr/B010003/OnbidCarListSrvc2";
export const ONBID_DISUSE_BASE =
  "https://apis.data.go.kr/B010003/OnbidDisuseCmdtyInfSrvc";

export const ONBID_MVAST_OP = "getMvastCltrList2";
export const ONBID_CAR_OP = "getCarCltrList2";
export const ONBID_DISUSE_OP = "getDisuseCmdtyInf";

export type OnbidApiItem = {
  cltrMngNo: string;
  pbctCdtnNo: string;
  source: OnbidSource;
  title: string;
  categoryLabel: string;
  orgNm: string;
  regionLabel: string;
  prptDivCd: string;
  prptDivNm: string;
  apslEvlAmt: number | null;
  lowstBidPrc: number | null;
  lowstBidPrcText: string;
  bidRatio: number | null;
  usbdNft: number;
  pbctNsq: number | null;
  bidBeginAt: string | null;
  bidEndAt: string | null;
  pbctStatCd: string;
  pbctStatNm: string;
  detailUrl: string;
  isSuperDeal: boolean;
  /** 입찰준비중이면 upcoming 힌트 */
  suggestUpcoming: boolean;
  raw: Record<string, unknown>;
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
  const s = String(v).replace(/,/g, "").trim();
  if (!s || /비공개|협의|별도/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseIntSafe(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

/**
 * 온비드 시각: YYYYMMDDHHmm 또는 YYYYMMDDHHmmss
 * Asia/Seoul 벽시계로 해석.
 */
export function parseOnbidDateTime(raw: string): string | null {
  const s = raw.trim();
  if (!s || s.startsWith("2999")) return null;
  const m = s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?/);
  if (!m) {
    const t = Date.parse(s);
    return Number.isNaN(t) ? null : new Date(t).toISOString();
  }
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}+09:00`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Encoding/Decoding 키 정규화 */
export function normalizeOnbidServiceKey(rawKey: string): string {
  const key = rawKey.trim();
  if (!key) return "";
  try {
    return /%[0-9A-Fa-f]{2}/.test(key) ? decodeURIComponent(key) : key;
  } catch {
    return key;
  }
}

function throwIfGatewayError(payload: unknown): void {
  const root = asRecord(payload);
  if (!root) return;
  const openApi = asRecord(root.OpenAPI_ServiceResponse);
  const cmm =
    asRecord(openApi?.cmmMsgHeader) ?? asRecord(root.cmmMsgHeader) ?? null;
  if (cmm) {
    const code = str(cmm.returnReasonCode || cmm.errMsg || cmm.returnAuthMsg);
    const msg =
      str(cmm.errMsg) ||
      str(cmm.returnAuthMsg) ||
      str(cmm.returnReasonCode) ||
      "게이트웨이 오류";
    throw new Error(`온비드 GW 오류(${code || "?"}): ${msg}`);
  }
}

function extractResultCode(payload: unknown): string {
  const root = asRecord(payload);
  if (!root) return "";
  const response = asRecord(root.response) ?? root;
  const header = asRecord(response.header);
  return str(header?.resultCode ?? root.resultCode);
}

function extractTotalCount(payload: unknown): number {
  const root = asRecord(payload);
  if (!root) return 0;
  const response = asRecord(root.response) ?? root;
  const body = asRecord(response.body);
  const n = Number(body?.totalCount ?? root.totalCount ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function extractItems(payload: unknown): Record<string, unknown>[] {
  const root = asRecord(payload);
  if (!root) return [];
  const response = asRecord(root.response) ?? root;
  const body = asRecord(response.body);
  const itemsNode = body?.items ?? root.items;
  if (Array.isArray(itemsNode)) {
    return itemsNode.filter((x) => asRecord(x)) as Record<string, unknown>[];
  }
  const itemsRec = asRecord(itemsNode);
  if (!itemsRec) return [];
  const item = itemsRec.item;
  if (Array.isArray(item)) {
    return item.filter((x) => asRecord(x)) as Record<string, unknown>[];
  }
  const one = asRecord(item);
  return one ? [one] : [];
}

function onbidDetailUrl(cltrMngNo: string): string {
  if (!cltrMngNo) return "https://www.onbid.co.kr/";
  return `https://www.onbid.co.kr/op/cta/cltr/CltrDetail.do?cltrMngNo=${encodeURIComponent(cltrMngNo)}`;
}

export function mapListItem(
  item: Record<string, unknown>,
  source: "movable" | "vehicle",
): OnbidApiItem | null {
  const cltrMngNo = str(item.cltrMngNo);
  const pbctCdtnNo = str(item.pbctCdtnNo);
  if (!cltrMngNo || !pbctCdtnNo) return null;

  const apsl = parseAmount(item.apslEvlAmt);
  const lowstText = str(item.lowstBidPrcIndctCont ?? item.lowstBidPrc);
  const lowst = parseAmount(lowstText || item.lowstBidPrc);
  const ratio = computeOnbidBidRatio(lowst, apsl);
  const usbdNft = parseIntSafe(item.usbdNft) ?? 0;
  const pbctStatNm = str(item.pbctStatNm);
  const bidBeginAt = parseOnbidDateTime(str(item.cltrBidBgngDt));
  const suggestUpcoming =
    /입찰\s*준비|예정/.test(pbctStatNm) ||
    (bidBeginAt != null && Date.parse(bidBeginAt) > Date.now());

  return {
    cltrMngNo,
    pbctCdtnNo,
    source,
    title: str(item.onbidCltrNm || item.cltrNm),
    categoryLabel: ONBID_SOURCE_LABEL[source],
    orgNm: str(item.orgNm || item.rqstOrgNm),
    regionLabel: [str(item.lctnSdnm), str(item.lctnSggnm)]
      .filter(Boolean)
      .join(" "),
    prptDivCd: str(item.prptDivCd),
    prptDivNm: str(item.prptDivNm),
    apslEvlAmt: apsl,
    lowstBidPrc: lowst,
    lowstBidPrcText: lowstText,
    bidRatio: ratio,
    usbdNft,
    pbctNsq: parseIntSafe(item.pbctNsq),
    bidBeginAt,
    bidEndAt: parseOnbidDateTime(str(item.cltrBidEndDt)),
    pbctStatCd: str(item.pbctStatCd),
    pbctStatNm,
    detailUrl: onbidDetailUrl(cltrMngNo),
    isSuperDeal: isOnbidSuperDeal({ bidRatio: ratio, usbdNft }),
    suggestUpcoming,
    raw: item,
  };
}

export function mapDisuseItem(
  item: Record<string, unknown>,
): OnbidApiItem | null {
  const astNo = str(item.astNo);
  if (!astNo) return null;
  const apsl = parseAmount(item.ldgrAmt);
  return {
    cltrMngNo: astNo,
    pbctCdtnNo: "",
    source: "disuse",
    title: str(item.astNm),
    categoryLabel: ONBID_SOURCE_LABEL.disuse,
    orgNm: "",
    regionLabel: "",
    prptDivCd: "0004",
    prptDivNm: "불용품",
    apslEvlAmt: apsl,
    lowstBidPrc: null,
    lowstBidPrcText: "",
    bidRatio: null,
    usbdNft: 0,
    pbctNsq: null,
    bidBeginAt: null,
    bidEndAt: null,
    pbctStatCd: "",
    pbctStatNm: str(item.cmdtyStatCont) || "불용공개",
    detailUrl: "https://www.onbid.co.kr/",
    isSuperDeal: false,
    suggestUpcoming: false,
    raw: item,
  };
}

export type OnbidListFetchParams = {
  source: "movable" | "vehicle";
  prptDivCd: string;
  pvctTrgtYn: "Y" | "N";
  lctnSdnm?: string;
  pageNo?: number;
  numOfRows?: number;
};

export type OnbidPageResult = {
  items: OnbidApiItem[];
  totalCount: number;
  pageNo: number;
};

async function fetchJson(url: string): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45_000);
  try {
    const res = await fetch(url, {
      method: "GET",
      signal: ctrl.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`온비드 HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchOnbidListPage(
  params: OnbidListFetchParams,
): Promise<OnbidPageResult> {
  const key = getOnbidApiKey();
  if (!key) {
    throw new Error("ONBID_API_KEY 미설정");
  }

  const pageNo = params.pageNo ?? 1;
  const numOfRows = params.numOfRows ?? 100;
  const base =
    params.source === "movable" ? ONBID_MVAST_BASE : ONBID_CAR_BASE;
  const op = params.source === "movable" ? ONBID_MVAST_OP : ONBID_CAR_OP;

  const qs = new URLSearchParams();
  qs.set("serviceKey", normalizeOnbidServiceKey(key));
  qs.set("pageNo", String(pageNo));
  qs.set("numOfRows", String(numOfRows));
  qs.set("resultType", "json");
  qs.set("prptDivCd", params.prptDivCd);
  qs.set("pvctTrgtYn", params.pvctTrgtYn);
  if (params.lctnSdnm) qs.set("lctnSdnm", params.lctnSdnm);

  const url = `${base}/${op}?${qs.toString()}`;
  const payload = await fetchJson(url);
  throwIfGatewayError(payload);

  const code = extractResultCode(payload);
  if (code && code !== "00" && code !== "03" && code !== "0") {
    throw new Error(`온비드 API resultCode=${code}`);
  }

  const rawItems = code === "03" ? [] : extractItems(payload);
  const items = rawItems
    .map((r) => mapListItem(r, params.source))
    .filter((x): x is OnbidApiItem => Boolean(x));

  return {
    items,
    totalCount: extractTotalCount(payload),
    pageNo,
  };
}

export async function fetchAllOnbidListPages(
  params: Omit<OnbidListFetchParams, "pageNo"> & { maxPages?: number },
): Promise<{ items: OnbidApiItem[]; totalCount: number }> {
  const maxPages = params.maxPages ?? 20;
  const first = await fetchOnbidListPage({ ...params, pageNo: 1 });
  const all = [...first.items];
  const pageSize = params.numOfRows ?? 100;
  const totalPages = Math.min(
    maxPages,
    Math.max(1, Math.ceil(first.totalCount / pageSize)),
  );

  for (let p = 2; p <= totalPages; p += 1) {
    const page = await fetchOnbidListPage({ ...params, pageNo: p });
    all.push(...page.items);
    if (page.items.length === 0) break;
  }

  return { items: all, totalCount: first.totalCount };
}

export async function fetchDisusePages(options?: {
  pageNo?: number;
  numOfRows?: number;
  maxPages?: number;
}): Promise<{ items: OnbidApiItem[]; totalCount: number }> {
  const key = getOnbidApiKey();
  if (!key) throw new Error("ONBID_API_KEY 미설정");

  const numOfRows = options?.numOfRows ?? 100;
  const maxPages = options?.maxPages ?? 5;
  const all: OnbidApiItem[] = [];
  let totalCount = 0;

  for (let pageNo = 1; pageNo <= maxPages; pageNo += 1) {
    const qs = new URLSearchParams();
    qs.set("serviceKey", normalizeOnbidServiceKey(key));
    qs.set("pageNo", String(pageNo));
    qs.set("numOfRows", String(numOfRows));
    qs.set("resultType", "json");
    const url = `${ONBID_DISUSE_BASE}/${ONBID_DISUSE_OP}?${qs.toString()}`;
    const payload = await fetchJson(url);
    throwIfGatewayError(payload);
    const code = extractResultCode(payload);
    if (code && code !== "00" && code !== "03" && code !== "0") {
      throw new Error(`온비드 불용품 API resultCode=${code}`);
    }
    if (pageNo === 1) totalCount = extractTotalCount(payload);
    const raw = code === "03" ? [] : extractItems(payload);
    const mapped = raw
      .map(mapDisuseItem)
      .filter((x): x is OnbidApiItem => Boolean(x));
    all.push(...mapped);
    if (mapped.length === 0) break;
  }

  return { items: all, totalCount };
}
