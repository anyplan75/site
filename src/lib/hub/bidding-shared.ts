/**
 * 나라장터 입찰 허브 — 타입·라벨·표시 헬퍼 (서버/클라 공용).
 * 수집 프리셋·모의 목록·전국개방 판정은 `@/lib/hub/bidding-presets.server`.
 * OpenAPI: BidPublicInfoService02 v1.3 (참고자료 1.3_261110)
 */

export const BID_STATUSES = [
  "new",
  "watch",
  "join",
  "submitted",
  "excluded",
] as const;

export type BidStatus = (typeof BID_STATUSES)[number];

export const BID_STATUS_LABEL: Record<BidStatus, string> = {
  new: "신규",
  watch: "관심",
  join: "참여선택",
  submitted: "제출완료",
  excluded: "제외",
};

export function isBidStatus(value: string): value is BidStatus {
  return (BID_STATUSES as readonly string[]).includes(value);
}

/** PPSSrch 업무구분 → 오퍼레이션 접미사 */
export const BID_BIZ_TYPES = [
  "servc",
  "thng",
  "cnstwk",
  "frgcpt",
  "etc",
] as const;

export type BidBizType = (typeof BID_BIZ_TYPES)[number];

export const BID_BIZ_LABEL: Record<BidBizType, string> = {
  servc: "용역",
  thng: "물품",
  cnstwk: "공사",
  frgcpt: "외자",
  etc: "기타",
};

/** 첨부파일 API bsnsDivCd (PR2용) */
export const BID_BIZ_BSNS_DIV_CD: Record<BidBizType, string> = {
  thng: "1",
  frgcpt: "2",
  cnstwk: "3",
  servc: "5",
  etc: "5",
};

export function isBidBizType(value: string): value is BidBizType {
  return (BID_BIZ_TYPES as readonly string[]).includes(value);
}

/** 참가제한지역코드 (prtcptLmtRgnCd) — 요청 필터 */
export const BID_REGION_OPTIONS: {
  code: string;
  label: string;
  /** 목록 탭용 짧은 이름 */
  short: string;
}[] = [
  { code: "00", label: "전국", short: "전국" },
  { code: "11", label: "서울특별시", short: "서울" },
  { code: "26", label: "부산광역시", short: "부산" },
  { code: "27", label: "대구광역시", short: "대구" },
  { code: "28", label: "인천광역시", short: "인천" },
  { code: "29", label: "광주광역시", short: "광주" },
  { code: "30", label: "대전광역시", short: "대전" },
  { code: "31", label: "울산광역시", short: "울산" },
  { code: "36", label: "세종특별자치시", short: "세종" },
  { code: "41", label: "경기도", short: "경기" },
  { code: "51", label: "강원특별자치도", short: "강원" },
  { code: "43", label: "충청북도", short: "충북" },
  { code: "44", label: "충청남도", short: "충남" },
  { code: "52", label: "전북특별자치도", short: "전북" },
  { code: "46", label: "전라남도", short: "전남" },
  { code: "47", label: "경상북도", short: "경북" },
  { code: "48", label: "경상남도", short: "경남" },
  { code: "50", label: "제주도", short: "제주" },
  { code: "12", label: "전남광주통합특별시", short: "광주전남" },
  { code: "99", label: "기타", short: "기타" },
];

export function regionLabelForCode(code: string): string {
  return (
    BID_REGION_OPTIONS.find((r) => r.code === code)?.label ?? code.trim()
  );
}

/** 지역명이 아닌 판정기준·잡음 (탭에 올리지 않음) */
const REGION_NOISE =
  /본사\s*소재지|사업장\s*소재지|주된\s*영업소|영업소\s*소재지|소재지|판정기준|제한없음|해당없음/g;

/** 시·도 탭용 — 전국/잡음은 null (「전체」에만 포함, 별도 탭 없음) */
export function regionTabKey(regionLabel: string): string | null {
  const raw = regionLabel.replace(REGION_NOISE, " ").replace(/\s+/g, " ").trim();
  if (!raw || raw === "전국" || raw === "00") return null;

  // 긴 이름 우선 (광주전남 > 광주, 충북 > …)
  const ordered = [...BID_REGION_OPTIONS]
    .filter((r) => r.short !== "전국" && r.short !== "기타")
    .sort((a, b) => b.label.length - a.label.length || b.short.length - a.short.length);

  for (const r of ordered) {
    if (
      raw === r.label ||
      raw === r.short ||
      raw.startsWith(r.short) ||
      raw.includes(r.label) ||
      raw.includes(r.short)
    ) {
      return r.short;
    }
  }

  // 약칭 보정
  if (/서울/.test(raw)) return "서울";
  if (/경기/.test(raw)) return "경기";
  if (/인천/.test(raw)) return "인천";
  if (/부산/.test(raw)) return "부산";
  if (/대구/.test(raw)) return "대구";
  if (/광주/.test(raw)) return "광주";
  if (/대전/.test(raw)) return "대전";
  if (/울산/.test(raw)) return "울산";
  if (/세종/.test(raw)) return "세종";
  if (/강원/.test(raw)) return "강원";
  if (/충북|충청북/.test(raw)) return "충북";
  if (/충남|충청남/.test(raw)) return "충남";
  if (/전북|전라북/.test(raw)) return "전북";
  if (/전남|전라남/.test(raw)) return "전남";
  if (/경북|경상북/.test(raw)) return "경북";
  if (/경남|경상남/.test(raw)) return "경남";
  if (/제주/.test(raw)) return "제주";

  return null;
}

/** 목록 표시용 짧은 지역 (전국·미상은 '전국') */
export function shortRegionLabel(regionLabel: string): string {
  return regionTabKey(regionLabel) ?? "전국";
}

/**
 * 탭/표시용 시·도 키.
 * 참가제한이 전국이어도 수요·공고기관명에 시·도가 있으면 그걸 씀.
 */
export function noticeRegionTabKey(n: {
  regionLabel: string;
  dminsttNm?: string;
  ntceInsttNm?: string;
}): string | null {
  return (
    regionTabKey(n.regionLabel) ??
    regionTabKey(n.dminsttNm ?? "") ??
    regionTabKey(n.ntceInsttNm ?? "")
  );
}

export function noticeShortRegion(n: {
  regionLabel: string;
  dminsttNm?: string;
  ntceInsttNm?: string;
}): string {
  return noticeRegionTabKey(n) ?? "전국";
}

/** API 지역 문자열 후보 — 판정기준 문구(본사소재지 등)는 버림 */
export function pickRegionLabel(...candidates: string[]): string {
  for (const c of candidates) {
    const t = c.trim();
    if (!t) continue;
    // 시·도로 해석되면 채택
    const key = regionTabKey(t);
    if (key) {
      return (
        BID_REGION_OPTIONS.find((r) => r.short === key)?.label ?? key
      );
    }
    // 전국만 명시된 경우
    if (t === "전국" || t === "00") return "전국";
    // 본사소재지 같은 판정기준만 있으면 스킵
    if (/본사|사업장|판정기준|소재지|제한없음|해당없음/.test(t)) continue;
  }
  return "전국";
}

export type BidSettings = {
  regions: string[];
  keywords: string[];
  excludeKeywords: string[];
  bizTypes: BidBizType[];
  lookbackDays: number;
  lastCollectAt: string | null;
  lastCollectOk: boolean | null;
  lastCollectMessage: string;
};

export type BidNoticeRecord = {
  id: string;
  bidNtceNo: string;
  bidNtceOrd: string;
  bizType: BidBizType;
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
  status: BidStatus;
  /** 제주 제한 vs 전국(제주참여가능) */
  collectScope: BidCollectScope;
  assigneeMemo: string;
  collectedAt: string;
  updatedAt: string;
  /** 상세·분석용 (목록에서는 생략 가능) */
  rawSnapshot?: Record<string, unknown>;
};

export type BidAnalysisStatus = "pending" | "running" | "done" | "failed";

export type BidAnalysisRecord = {
  noticeId: string;
  status: BidAnalysisStatus;
  extractOk: boolean;
  extractNote: string;
  extractedText: string;
  attachmentMeta: unknown[];
  qualifyOk: boolean | null;
  qualifySummary: string;
  taskSummary: string;
  scheduleSummary: string;
  docsChecklist: unknown;
  docsChecklistMd: string;
  proposalOutline: string;
  proposalDraftMd: string;
  provider: string;
  model: string;
  error: string;
  updatedAt: string;
};

/** 본점 권역 — 제주특별자치도 전체(제주·서귀포). API 코드 50 */
export const BID_HQ_REGION_CODE = "50";
export const BID_HQ_REGION_LABEL = "제주도";

/** 수집 목록 구분 */
export const BID_COLLECT_SCOPES = ["jeju", "nationwide_open"] as const;
export type BidCollectScope = (typeof BID_COLLECT_SCOPES)[number];

export const BID_COLLECT_SCOPE_LABEL: Record<BidCollectScope, string> = {
  jeju: "제주",
  nationwide_open: "전국(제주참여가능)",
};

export function isBidCollectScope(v: string): v is BidCollectScope {
  return (BID_COLLECT_SCOPES as readonly string[]).includes(v);
}

export function formatBidBudget(amount: number | null): string {
  if (amount == null || Number.isNaN(amount)) return "—";
  return new Intl.NumberFormat("ko-KR", {
    style: "currency",
    currency: "KRW",
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Asia/Seoul 기준 표시 */
export function formatBidDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** 마감 임박: 72시간 이내 */
export function isBidDeadlineSoon(iso: string | null, now = Date.now()): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  const diff = t - now;
  return diff >= 0 && diff <= 72 * 60 * 60 * 1000;
}

export function isBidDeadlinePassed(iso: string | null, now = Date.now()): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  return t < now;
}
