/**
 * 견적서 타입·합계·카탈로그 (서버/클라 공용).
 * next/headers·Supabase 서버 클라이언트를 여기서 import 하지 마세요.
 */

import catalogJson from "@/lib/hub/estimate-catalog.json";
import type { HubVisibility } from "@/lib/hub/document-shared";

export const ESTIMATE_DEPTS = ["audio", "video", "lighting"] as const;
export type EstimateDept = (typeof ESTIMATE_DEPTS)[number];

export const ESTIMATE_DEPT_LABEL: Record<EstimateDept, string> = {
  audio: "음향",
  video: "영상",
  lighting: "조명",
};

export const ESTIMATE_STATUSES = ["draft", "published"] as const;
export type EstimateStatus = (typeof ESTIMATE_STATUSES)[number];

export const ESTIMATE_STATUS_LABEL: Record<EstimateStatus, string> = {
  draft: "작성중",
  published: "발행",
};

/** 문서함 분류 — 발행 PDF·링크가 여기에 올라감 */
export const ESTIMATE_DOC_CATEGORY = "견적";

export type EstimateLine = {
  id: string;
  group: string;
  name: string;
  spec: string;
  unit: string;
  qty: number;
  days: number;
  unitPrice: number;
  note: string;
  /** false면 금액·합계에서 제외(수량 0과 동일 취급 가능) */
  enabled: boolean;
};

export type EstimateSection = {
  id: string;
  title: string;
  items: EstimateLine[];
};

export type EstimateDeptPayload = {
  sections: EstimateSection[];
};

export type EstimatePayload = {
  departments: Record<EstimateDept, EstimateDeptPayload>;
};

export type EstimateIssuer = {
  id: string;
  code: string;
  displayName: string;
  representative: string;
  bizNo: string;
  address: string;
  bizType: string;
  contact: string;
  validityNote: string;
  isPrimary: boolean;
  sortOrder: number;
};

export type EstimateTotals = {
  deptDirect: Record<EstimateDept, number>;
  directTotal: number;
  overhead: number;
  profit: number;
  supply: number;
  vat: number;
  discount: number;
  grandTotal: number;
};

export type HubEstimateRecord = {
  id: string;
  estimateNo: string;
  title: string;
  status: EstimateStatus;
  visibility: HubVisibility;
  issuerId: string | null;
  issuer: EstimateIssuer | null;
  isCompetitive: boolean;
  sourceEstimateId: string | null;
  documentId: string | null;
  recipient: string;
  eventName: string;
  eventDates: string;
  eventPlace: string;
  quoteDate: string;
  overheadRate: number;
  profitRate: number;
  vatRate: number;
  discountAmount: number;
  payload: EstimatePayload;
  notes: string;
  totalAmount: number;
  publishedAt: string | null;
  updated: string;
  updatedAt: string;
  createdAt: string;
};

export type EstimateInput = {
  estimateNo: string;
  title: string;
  visibility: HubVisibility;
  issuerId: string | null;
  isCompetitive: boolean;
  sourceEstimateId?: string | null;
  recipient: string;
  eventName: string;
  eventDates: string;
  eventPlace: string;
  quoteDate: string;
  overheadRate: number;
  profitRate: number;
  vatRate: number;
  discountAmount: number;
  payload: EstimatePayload;
  notes: string;
};

type CatalogItem = {
  group: string;
  name: string;
  spec: string;
  unit: string;
  qty: number;
  days: number;
  unitPrice: number | null;
  note: string;
};

type CatalogSection = {
  title: string;
  items: CatalogItem[];
};

const CATALOG = catalogJson as {
  rates: { overhead: number; profit: number; vat: number };
  departments: Record<EstimateDept, CatalogSection[]>;
};

function slugId(prefix: string, seed: string): string {
  const safe = seed
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${prefix}-${safe || "x"}`;
}

export function lineAmount(line: EstimateLine): number {
  if (!line.enabled) return 0;
  const qty = Number(line.qty) || 0;
  const days = Number(line.days) || 0;
  const price = Number(line.unitPrice) || 0;
  if (qty <= 0 || days <= 0 || price <= 0) return 0;
  return Math.round(qty * days * price);
}

export function sectionSubtotal(section: EstimateSection): number {
  return section.items.reduce((sum, line) => sum + lineAmount(line), 0);
}

/** 부문 직접경비: 장비·인력·운반 섹션 전부 합 (서식과 동일) */
export function deptDirectTotal(dept: EstimateDeptPayload): number {
  return dept.sections.reduce((sum, s) => sum + sectionSubtotal(s), 0);
}

export function computeEstimateTotals(
  payload: EstimatePayload,
  overheadRate: number,
  profitRate: number,
  vatRate: number,
  discountAmount: number,
): EstimateTotals {
  const deptDirect = {
    audio: deptDirectTotal(payload.departments.audio),
    video: deptDirectTotal(payload.departments.video),
    lighting: deptDirectTotal(payload.departments.lighting),
  };
  const directTotal = deptDirect.audio + deptDirect.video + deptDirect.lighting;
  const overhead = Math.round(directTotal * (Number(overheadRate) || 0));
  const profit = Math.round((directTotal + overhead) * (Number(profitRate) || 0));
  const supply = directTotal + overhead + profit;
  const vat = Math.round(supply * (Number(vatRate) || 0));
  const discount = Math.round(Number(discountAmount) || 0);
  const grandTotal = supply + vat + discount;
  return {
    deptDirect,
    directTotal,
    overhead,
    profit,
    supply,
    vat,
    discount,
    grandTotal,
  };
}

export function formatWon(n: number): string {
  return new Intl.NumberFormat("ko-KR").format(Math.round(n || 0));
}

export function buildDefaultPayload(): EstimatePayload {
  const departments = {} as Record<EstimateDept, EstimateDeptPayload>;
  for (const dept of ESTIMATE_DEPTS) {
    const sections = (CATALOG.departments[dept] || []).map((sec, si) => ({
      id: slugId(dept, `s${si}-${sec.title}`),
      title: sec.title,
      items: sec.items.map((item, ii) => ({
        id: slugId(dept, `i${si}-${ii}-${item.name}`),
        group: item.group || "",
        name: item.name,
        spec: item.spec || "",
        unit: item.unit || "식",
        qty: typeof item.qty === "number" ? item.qty : 0,
        days: typeof item.days === "number" ? item.days : 1,
        unitPrice:
          typeof item.unitPrice === "number" && item.unitPrice != null
            ? item.unitPrice
            : 0,
        note: item.note || "",
        enabled: true,
      })),
    }));
    departments[dept] = { sections };
  }
  return { departments };
}

export function defaultRates() {
  return {
    overheadRate: CATALOG.rates.overhead,
    profitRate: CATALOG.rates.profit,
    vatRate: CATALOG.rates.vat,
  };
}

export function nextEstimateNo(now = new Date()): string {
  const y = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
  }).format(now);
  const stamp = Date.now().toString().slice(-4);
  return `AP-${y}-${stamp}`;
}

export function todayQuoteDate(now = new Date()): string {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(now);
}

export function issuerLabel(issuer: EstimateIssuer | null | undefined): string {
  if (!issuer) return "공급자 미지정";
  const rep = issuer.representative.trim();
  return rep
    ? `${issuer.displayName}  |  대표: ${rep} (인)`
    : issuer.displayName;
}

export function isEstimateStatus(v: string): v is EstimateStatus {
  return (ESTIMATE_STATUSES as readonly string[]).includes(v);
}

/** mock — Auth 없을 때 목록/상세용 (프리렌더 시 Date 금지) */
export function listMockEstimates(): HubEstimateRecord[] {
  const payload = buildDefaultPayload();
  // 데모용 단가 일부 채움
  const first = payload.departments.audio.sections[0]?.items[0];
  if (first) first.unitPrice = 150000;
  const totals = computeEstimateTotals(payload, 0.05, 0.1, 0.1, 0);
  const issuer: EstimateIssuer = {
    id: "mock-anyplan",
    code: "anyplan",
    displayName: "주식회사 에니플랜",
    representative: "조연우",
    bizNo: "",
    address: "제주특별자치도 서귀포시 중정로 91번길 23-2",
    bizType: "사업지원·임대·정보통신 / 행사대행·장비임대·영상제작",
    contact: "010-3800-3335  |  이메일: anyplan@me.com",
    validityNote: "견적일로부터 30일  |  결제조건: 협의",
    isPrimary: true,
    sortOrder: 0,
  };
  const fixedIso = "2026-12-13T00:00:00.000Z";
  return [
    {
      id: "mock-est-1",
      estimateNo: "AP-2026-0001",
      title: "샘플 통합 견적 (음향·영상·조명)",
      status: "draft",
      visibility: "internal",
      issuerId: issuer.id,
      issuer,
      isCompetitive: false,
      sourceEstimateId: null,
      documentId: null,
      recipient: "(발주처 / 기관명 입력)",
      eventName: "(행사명 및 용역명 입력)",
      eventDates: "2026.   .   . ~ 2026.   .   . (셋업 포함)",
      eventPlace: "(행사장소 입력)",
      quoteDate: "2026년 12월 13일",
      overheadRate: 0.05,
      profitRate: 0.1,
      vatRate: 0.1,
      discountAmount: 0,
      payload,
      notes: "",
      totalAmount: totals.grandTotal,
      publishedAt: null,
      updated: "2026-12-13",
      updatedAt: fixedIso,
      createdAt: fixedIso,
    },
  ];
}

export function getMockEstimate(id: string): HubEstimateRecord | null {
  return listMockEstimates().find((e) => e.id === id) ?? null;
}

export function listMockIssuers(): EstimateIssuer[] {
  const est = listMockEstimates()[0];
  const primary = est?.issuer;
  const alt: EstimateIssuer = {
    id: "mock-competitor",
    code: "competitor",
    displayName: "(대비견적) 타 사업자",
    representative: "",
    bizNo: "",
    address: "",
    bizType: "",
    contact: "",
    validityNote: "견적일로부터 30일  |  결제조건: 협의",
    isPrimary: false,
    sortOrder: 10,
  };
  return primary ? [primary, alt] : [alt];
}

export function clonePayload(payload: EstimatePayload): EstimatePayload {
  return JSON.parse(JSON.stringify(payload)) as EstimatePayload;
}
