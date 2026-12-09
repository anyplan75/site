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
  file: "파일 링크",
};

export type HubDocumentRecord = {
  id: string;
  title: string;
  summary: string;
  category: string;
  visibility: HubVisibility;
  sourceType: DocumentSourceType;
  url: string;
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
