/**
 * 문서 타입·라벨·mock 헬퍼 (서버/클라 공용).
 * next/headers·Supabase 서버 클라이언트를 여기서 import 하지 마세요.
 */

import type { HubRole } from "@/lib/hub/roles";
import { HUB_DOCS, type HubDoc as HubDocDummy } from "@/lib/hub/data";

/** 공개 범위 — DB hub_visibility 와 동일 */
export const HUB_VISIBILITIES = ["all", "internal", "partner"] as const;
export type HubVisibility = (typeof HUB_VISIBILITIES)[number];

export const HUB_VISIBILITY_LABEL: Record<HubVisibility, string> = {
  all: "전체",
  internal: "사내",
  partner: "파트너",
};

export const DOCUMENT_SOURCE_TYPES = ["link", "file"] as const;
export type DocumentSourceType = (typeof DOCUMENT_SOURCE_TYPES)[number];

export const DOCUMENT_SOURCE_LABEL: Record<DocumentSourceType, string> = {
  link: "웹 링크",
  file: "파일",
};

/**
 * 문서함 표준 분류 — DB는 자유 텍스트 `category`를 유지하고,
 * UI에서는 이 목록을 우선 탭·선택지로 씁니다. 그 외 값은 그대로 표시됩니다.
 */
export const DOCUMENT_CATEGORIES = [
  "서식",
  "증명",
  "회사양식",
  "로고",
  "견적",
  "가이드",
  "일반",
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

/** 목록에서 한눈에 보이게 살짝 강조할 분류 */
export const DOCUMENT_CATEGORY_EMPHASIS = new Set<string>([
  "서식",
  "증명",
  "로고",
  "견적",
]);

export function isDocumentCategory(value: string): value is DocumentCategory {
  return (DOCUMENT_CATEGORIES as readonly string[]).includes(value);
}

/** 표준 분류를 앞에, 그다음 데이터에만 있는 커스텀 분류(가나다) */
export function orderDocumentCategories(present: Iterable<string>): string[] {
  const set = new Set(
    [...present].map((c) => c.trim()).filter((c) => c.length > 0),
  );
  const ordered: string[] = [];
  for (const c of DOCUMENT_CATEGORIES) {
    ordered.push(c);
    set.delete(c);
  }
  const rest = [...set].sort((a, b) => a.localeCompare(b, "ko"));
  return [...ordered, ...rest];
}

export type HubDocumentRecord = {
  id: string;
  title: string;
  summary: string;
  category: string;
  visibility: HubVisibility;
  sourceType: DocumentSourceType;
  /** 외부 링크(웹·Drive 등). Storage 파일이면 보통 비움 */
  url: string;
  /** Storage 객체 경로. 있으면 상세에서 서명 URL로 연다 */
  storagePath: string;
  fileName: string;
  mimeType: string;
  byteSize: number | null;
  /**
   * 실제로 열 주소.
   * Storage면 서명 URL, 아니면 외부 url.
   */
  openUrl: string;
  /** YYYY-MM-DD (목록·홈 표시용) */
  updated: string;
  updatedAt: string;
  createdAt: string;
};

export type DocumentInput = {
  title: string;
  summary: string;
  category: string;
  visibility: HubVisibility;
  sourceType: DocumentSourceType;
  url: string;
  storagePath?: string;
  fileName?: string;
  mimeType?: string;
  byteSize?: number | null;
  /** 수정 시 기존 Storage 파일을 지울지 */
  clearStorage?: boolean;
};

export function isHubVisibility(value: string): value is HubVisibility {
  return (HUB_VISIBILITIES as readonly string[]).includes(value);
}

export function isDocumentSourceType(
  value: string,
): value is DocumentSourceType {
  return (DOCUMENT_SOURCE_TYPES as readonly string[]).includes(value);
}

function dummyToRecord(d: HubDocDummy): HubDocumentRecord {
  return {
    id: d.id,
    title: d.title,
    summary: d.summary,
    category: d.category,
    visibility: d.forPartner ? "all" : "internal",
    sourceType: "link",
    url: "",
    storagePath: "",
    fileName: "",
    mimeType: "",
    byteSize: null,
    openUrl: "",
    updated: d.updated,
    updatedAt: `${d.updated}T00:00:00.000Z`,
    createdAt: `${d.updated}T00:00:00.000Z`,
  };
}

/** mock·Auth 미설정용 더미 목록 (역할별 필터) */
export function listMockDocuments(role: HubRole): HubDocumentRecord[] {
  const all = HUB_DOCS.map(dummyToRecord);
  if (role === "partner") {
    return all.filter(
      (d) => d.visibility === "all" || d.visibility === "partner",
    );
  }
  return all;
}

export function getMockDocument(
  id: string,
  role: HubRole,
): HubDocumentRecord | null {
  return listMockDocuments(role).find((d) => d.id === id) ?? null;
}
