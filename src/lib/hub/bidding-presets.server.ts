import "server-only";

/**
 * 나라장터 수집 프리셋·모의 데이터 — 서버 전용.
 * 클라에는 페이지 props /api/hub/bidding/presets 로만 필요한 조각만 내림.
 */

import {
  BID_HQ_REGION_CODE,
  regionTabKey,
  type BidNoticeRecord,
  type BidSettings,
} from "@/lib/hub/bidding-shared";

/** 회사 목적사업 전문 (준님 원문) */
export const BID_PURPOSE_BUSINESS_TEXT =
  "행사/축제/공연 기획·대행, 음향·영상·조명·무대 임대·운영, 실시간 중계·영상 제작·편집, 영화·비디오물 제작, 사진 촬영·보정, 무대·전시 설치, 광고·시각도안, 전자상거래, 앱·소프트웨어 개발·유지보수, SW연동 하드웨어, 방송·음향·영상 설비 설계·구축·컨설팅 및 부대.";

/** 목적사업 → 나라장터 bidNtceNm 부분검색용 키워드 프리셋 */
export const BID_PURPOSE_KEYWORDS_PRESET: string[] = [
  "행사",
  "축제",
  "공연",
  "음향",
  "영상",
  "조명",
  "무대",
  "중계",
  "영화",
  "비디오",
  "사진",
  "전시",
  "광고",
  "전자상거래",
  "소프트웨어",
  "앱",
  "방송",
  "미디어",
  "LED",
  "렌탈",
];

/** 기본 수집 설정 — 제주도 전체 + 목적사업 키워드 (무제한 전국 수집 금지) */
export const DEFAULT_BID_SETTINGS: BidSettings = {
  regions: [BID_HQ_REGION_CODE],
  keywords: [...BID_PURPOSE_KEYWORDS_PRESET],
  excludeKeywords: [],
  bizTypes: ["servc", "thng"],
  lookbackDays: 7,
  lastCollectAt: null,
  lastCollectOk: null,
  lastCollectMessage: "",
};

/**
 * 제주 업체가 참여 가능한 전국·개방 공고인지.
 */
export function isNationwideOpenForJeju(input: {
  regionLabel: string;
  dminsttNm?: string;
  ntceInsttNm?: string;
  raw?: Record<string, unknown>;
}): boolean {
  const label = (input.regionLabel || "").trim();
  const rawNm =
    input.raw && typeof input.raw.prtcptLmtRgnNm === "string"
      ? input.raw.prtcptLmtRgnNm.trim()
      : "";
  const blob = `${label} ${rawNm}`;

  if (!label || label === "전국" || label === "00" || /전국/.test(blob)) {
    return true;
  }
  if (/제주/.test(blob)) return true;

  const key = regionTabKey(label);
  if (key && key !== "제주") return false;

  return !key;
}

/** Auth·DB 없을 때 UI 미리보기용 (고정 시각 — 프리렌더 안전) */
export function listMockBidNotices(): BidNoticeRecord[] {
  return [
    {
      id: "mock-bid-1",
      bidNtceNo: "R26BK00000001",
      bidNtceOrd: "000",
      bizType: "servc",
      title: "[모의] 행사 영상·음향 통합 용역",
      ntceInsttNm: "○○문화재단",
      dminsttNm: "○○문화재단",
      regionLabel: "서울특별시",
      budgetAmount: 85_000_000,
      presmptPrice: 77_272_727,
      bidNtceDt: "2026-12-09T01:00:00.000Z",
      bidClseDt: "2026-12-14T01:00:00.000Z",
      opengDt: "2026-12-14T02:00:00.000Z",
      detailUrl: "https://www.g2b.go.kr/",
      noticeUrl: "https://www.g2b.go.kr/",
      ntceKindNm: "등록공고",
      bidMethdNm: "전자입찰",
      cntrctCnclsMthdNm: "제한경쟁",
      status: "new",
      collectScope: "nationwide_open",
      assigneeMemo: "",
      collectedAt: "2026-12-10T01:00:00.000Z",
      updatedAt: "2026-12-10T01:00:00.000Z",
    },
    {
      id: "mock-bid-2",
      bidNtceNo: "R26BK00000002",
      bidNtceOrd: "000",
      bizType: "thng",
      title: "[모의] LED 디스플레이 구매",
      ntceInsttNm: "제주특별자치도청",
      dminsttNm: "제주특별자치도청",
      regionLabel: "제주특별자치도",
      budgetAmount: 120_000_000,
      presmptPrice: 109_090_909,
      bidNtceDt: "2026-12-06T01:00:00.000Z",
      bidClseDt: "2026-12-21T01:00:00.000Z",
      opengDt: "2026-12-21T02:00:00.000Z",
      detailUrl: "https://www.g2b.go.kr/",
      noticeUrl: "https://www.g2b.go.kr/",
      ntceKindNm: "등록공고",
      bidMethdNm: "전자입찰",
      cntrctCnclsMthdNm: "일반경쟁",
      status: "watch",
      collectScope: "jeju",
      assigneeMemo: "관심 — 렌탈 가능 여부 확인",
      collectedAt: "2026-12-07T01:00:00.000Z",
      updatedAt: "2026-12-10T01:00:00.000Z",
    },
    {
      id: "mock-bid-3",
      bidNtceNo: "R26BK00000003",
      bidNtceOrd: "001",
      bizType: "servc",
      title: "[모의] 미디어 콘텐츠 제작 용역 (변경)",
      ntceInsttNm: "□□공사",
      dminsttNm: "□□공사",
      regionLabel: "전국",
      budgetAmount: 45_000_000,
      presmptPrice: 40_909_091,
      bidNtceDt: "2026-12-10T01:00:00.000Z",
      bidClseDt: "2026-12-12T01:00:00.000Z",
      opengDt: "2026-12-12T03:00:00.000Z",
      detailUrl: "https://www.g2b.go.kr/",
      noticeUrl: "https://www.g2b.go.kr/",
      ntceKindNm: "변경공고",
      bidMethdNm: "전자입찰",
      cntrctCnclsMthdNm: "협상에의한계약",
      status: "join",
      collectScope: "nationwide_open",
      assigneeMemo: "참여선택 — 제안서 초안 대기",
      collectedAt: "2026-12-10T01:00:00.000Z",
      updatedAt: "2026-12-11T01:00:00.000Z",
    },
  ];
}

/** API/오프라인 캐시용 공개 가능 조각 (프롬프트·비밀 없음) */
export function getBidPresetsPayload() {
  return {
    purposeBusinessText: BID_PURPOSE_BUSINESS_TEXT,
    purposeKeywordsPreset: [...BID_PURPOSE_KEYWORDS_PRESET],
    hqRegionCode: BID_HQ_REGION_CODE,
    defaultSettings: { ...DEFAULT_BID_SETTINGS },
    cacheTtlSeconds: 86400,
  };
}
