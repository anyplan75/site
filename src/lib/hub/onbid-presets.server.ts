import "server-only";

/**
 * 온비드 기본 수집 설정·모의 픽스처 — 서버 전용.
 */

import {
  ONBID_DEFAULT_REGION,
  type OnbidItemRecord,
  type OnbidSettings,
} from "@/lib/hub/onbid-shared";

export const DEFAULT_ONBID_PRPT_DIV_CDS = [
  "0004",
  "0010",
  "0005",
  "0002",
] as const;

export const DEFAULT_ONBID_SETTINGS: OnbidSettings = {
  regions: [ONBID_DEFAULT_REGION],
  keywords: [],
  excludeKeywords: [],
  sources: ["movable", "vehicle"],
  prptDivCds: [...DEFAULT_ONBID_PRPT_DIV_CDS],
  pvctTrgtYn: "N",
  lastCollectAt: null,
  lastCollectOk: null,
  lastCollectMessage: "",
};

/** 단위 테스트·알림 요약용 픽스처. UI·수집·DB에 넣지 않음. */
export function listMockOnbidItems(): OnbidItemRecord[] {
  const now = Date.now();
  const day = 86400000;
  const samples: Omit<OnbidItemRecord, "id" | "collectedAt" | "updatedAt">[] = [
    {
      cltrMngNo: "MOCK-2026-MV-001",
      pbctCdtnNo: "10001",
      source: "movable",
      title: "[샘플] 음향장비 세트 (믹서·스피커)",
      categoryLabel: "동산",
      orgNm: "제주특별자치도청",
      regionLabel: "제주특별자치도",
      prptDivCd: "0004",
      prptDivNm: "불용품",
      apslEvlAmt: 4_000_000,
      lowstBidPrc: 1_600_000,
      lowstBidPrcText: "1600000",
      bidRatio: 0.4,
      usbdNft: 2,
      pbctNsq: 3,
      bidBeginAt: new Date(now - day).toISOString(),
      bidEndAt: new Date(now + 2 * day).toISOString(),
      pbctStatCd: "0002",
      pbctStatNm: "입찰진행중",
      detailUrl: "https://www.onbid.co.kr/",
      isSuperDeal: true,
      status: "new",
      assigneeMemo: "",
    },
    {
      cltrMngNo: "MOCK-2026-VH-001",
      pbctCdtnNo: "10002",
      source: "vehicle",
      title: "[샘플] 현대 포터 II 트럭",
      categoryLabel: "차량",
      orgNm: "서귀포시",
      regionLabel: "제주특별자치도",
      prptDivCd: "0010",
      prptDivNm: "국유재산",
      apslEvlAmt: 8_500_000,
      lowstBidPrc: 5_100_000,
      lowstBidPrcText: "5100000",
      bidRatio: 0.6,
      usbdNft: 1,
      pbctNsq: 2,
      bidBeginAt: new Date(now + day).toISOString(),
      bidEndAt: new Date(now + 5 * day).toISOString(),
      pbctStatCd: "0001",
      pbctStatNm: "입찰준비중",
      detailUrl: "https://www.onbid.co.kr/",
      isSuperDeal: false,
      status: "upcoming",
      assigneeMemo: "",
    },
  ];

  const collectedAt = new Date().toISOString();
  return samples.map((s, i) => ({
    ...s,
    id: `mock-onbid-${i + 1}`,
    collectedAt,
    updatedAt: collectedAt,
  }));
}

export function getOnbidPresetsPayload() {
  return {
    defaultRegion: ONBID_DEFAULT_REGION,
    defaultSettings: { ...DEFAULT_ONBID_SETTINGS },
    cacheTtlSeconds: 86400,
  };
}
