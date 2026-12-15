/**
 * 온비드 공매·불용품 — 타입·라벨·표시 헬퍼 (서버/클라 공용).
 * 기본 설정·모의 픽스처는 `@/lib/hub/onbid-presets.server`.
 * OpenAPI: KAMCO 차세대 온비드 (동산·차량·정부재산 불용품)
 */

export const ONBID_STATUSES = [
  "new",
  "watch",
  "upcoming",
  "excluded",
] as const;

export type OnbidStatus = (typeof ONBID_STATUSES)[number];

export const ONBID_STATUS_LABEL: Record<OnbidStatus, string> = {
  new: "신규",
  watch: "관심",
  upcoming: "입찰예정",
  excluded: "제외",
};

export function isOnbidStatus(value: string): value is OnbidStatus {
  return (ONBID_STATUSES as readonly string[]).includes(value);
}

export const ONBID_SOURCES = ["movable", "vehicle", "disuse"] as const;

export type OnbidSource = (typeof ONBID_SOURCES)[number];

export const ONBID_SOURCE_LABEL: Record<OnbidSource, string> = {
  movable: "동산",
  vehicle: "차량",
  disuse: "불용품",
};

export function isOnbidSource(value: string): value is OnbidSource {
  return (ONBID_SOURCES as readonly string[]).includes(value);
}

/** 기본 지역 — API lctnSdnm */
export const ONBID_DEFAULT_REGION = "제주특별자치도";

export const ONBID_REGION_OPTIONS: { label: string; short: string }[] = [
  { label: "제주특별자치도", short: "제주" },
  { label: "서울특별시", short: "서울" },
  { label: "부산광역시", short: "부산" },
  { label: "대구광역시", short: "대구" },
  { label: "인천광역시", short: "인천" },
  { label: "광주광역시", short: "광주" },
  { label: "대전광역시", short: "대전" },
  { label: "울산광역시", short: "울산" },
  { label: "세종특별자치시", short: "세종" },
  { label: "경기도", short: "경기" },
  { label: "강원특별자치도", short: "강원" },
  { label: "충청북도", short: "충북" },
  { label: "충청남도", short: "충남" },
  { label: "전북특별자치도", short: "전북" },
  { label: "전라남도", short: "전남" },
  { label: "경상북도", short: "경북" },
  { label: "경상남도", short: "경남" },
];

/** 재산유형 코드 (동산·차량 공통) */
export const ONBID_PRPT_DIV_OPTIONS: { code: string; label: string }[] = [
  { code: "0004", label: "불용품" },
  { code: "0010", label: "국유재산" },
  { code: "0002", label: "공유재산" },
  { code: "0005", label: "기타일반재산" },
  { code: "0007", label: "압류재산" },
  { code: "0003", label: "금융기관담보" },
];

/** 초특가: 감정가 대비 최저가 ≤50% 또는 유찰 2회+ */
export function isOnbidSuperDeal(input: {
  bidRatio: number | null;
  usbdNft: number;
}): boolean {
  if (input.usbdNft >= 2) return true;
  if (input.bidRatio != null && Number.isFinite(input.bidRatio)) {
    return input.bidRatio <= 0.5;
  }
  return false;
}

export function computeOnbidBidRatio(
  lowstBidPrc: number | null,
  apslEvlAmt: number | null,
): number | null {
  if (
    lowstBidPrc == null ||
    apslEvlAmt == null ||
    !Number.isFinite(lowstBidPrc) ||
    !Number.isFinite(apslEvlAmt) ||
    apslEvlAmt <= 0
  ) {
    return null;
  }
  return lowstBidPrc / apslEvlAmt;
}

export type OnbidSettings = {
  regions: string[];
  keywords: string[];
  excludeKeywords: string[];
  sources: OnbidSource[];
  prptDivCds: string[];
  pvctTrgtYn: "Y" | "N";
  lastCollectAt: string | null;
  lastCollectOk: boolean | null;
  lastCollectMessage: string;
};

export type OnbidItemRecord = {
  id: string;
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
  status: OnbidStatus;
  assigneeMemo: string;
  collectedAt: string;
  updatedAt: string;
};

export function formatOnbidMoney(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("ko-KR").format(Math.round(n)) + "원";
}

export function formatOnbidRatio(ratio: number | null): string {
  if (ratio == null || !Number.isFinite(ratio)) return "—";
  return `${Math.round(ratio * 1000) / 10}%`;
}

export function formatOnbidDateTime(iso: string | null): string {
  if (!iso) return "—";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(t));
}

export function isOnbidDeadlineSoon(iso: string | null, hours = 48): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return false;
  const now = Date.now();
  return t >= now && t - now <= hours * 3600 * 1000;
}

export function isOnbidDeadlinePassed(iso: string | null): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return false;
  return t < Date.now();
}

/** 최근 수집 배너용 — 부분성공(동산 OK·차량 등 일부 실패) 구분 */
export function onbidCollectOutcome(settings: {
  lastCollectOk: boolean | null;
  lastCollectMessage: string;
}): "none" | "success" | "partial" | "failure" {
  if (settings.lastCollectOk == null) return "none";
  if (settings.lastCollectOk === false) return "failure";
  if (
    /부분성공|부분오류/.test(settings.lastCollectMessage || "")
  ) {
    return "partial";
  }
  return "success";
}

export function onbidCollectOutcomeLabel(
  outcome: ReturnType<typeof onbidCollectOutcome>,
): string {
  switch (outcome) {
    case "success":
      return "성공";
    case "partial":
      return "부분성공";
    case "failure":
      return "실패";
    default:
      return "";
  }
}

/** 입찰예정: 시작 시각이 미래이거나 상태가 입찰준비중 */
export function isOnbidUpcoming(item: {
  bidBeginAt: string | null;
  pbctStatNm: string;
  status: OnbidStatus;
}): boolean {
  if (item.status === "upcoming") return true;
  if (/입찰\s*준비|예정/.test(item.pbctStatNm)) return true;
  if (!item.bidBeginAt) return false;
  const t = Date.parse(item.bidBeginAt);
  if (Number.isNaN(t)) return false;
  return t > Date.now();
}

export type OnbidAlertSummary = {
  keywordHits: { title: string; keyword: string; cltrMngNo: string }[];
  superDeals: { title: string; ratioLabel: string; usbdNft: number; cltrMngNo: string }[];
  message: string;
};

/** 키워드·초특가 요약 (나라장터 알림과 분리) */
export function buildOnbidAlertSummary(
  items: OnbidItemRecord[],
  keywords: string[],
): OnbidAlertSummary {
  const keywordHits: OnbidAlertSummary["keywordHits"] = [];
  const kw = keywords.map((k) => k.trim()).filter(Boolean);
  for (const item of items) {
    if (item.status === "excluded") continue;
    const titleLower = item.title.toLowerCase();
    for (const k of kw) {
      if (titleLower.includes(k.toLowerCase())) {
        keywordHits.push({
          title: item.title,
          keyword: k,
          cltrMngNo: item.cltrMngNo,
        });
        break;
      }
    }
  }

  const superDeals = items
    .filter((i) => i.isSuperDeal && i.status !== "excluded")
    .map((i) => ({
      title: i.title,
      ratioLabel: formatOnbidRatio(i.bidRatio),
      usbdNft: i.usbdNft,
      cltrMngNo: i.cltrMngNo,
    }));

  const parts: string[] = [];
  if (keywordHits.length > 0) {
    parts.push(`관심키워드 ${keywordHits.length}건`);
  }
  if (superDeals.length > 0) {
    parts.push(`초특가 ${superDeals.length}건`);
  }
  const message =
    parts.length > 0
      ? `온비드 알림: ${parts.join(" · ")}`
      : "온비드 알림: 관심키워드·초특가 해당 없음";

  return { keywordHits, superDeals, message };
}
