/**
 * 공지 타입·라벨·mock 헬퍼 (서버/클라 공용).
 * next/headers·Supabase 서버 클라이언트를 여기서 import 하지 마세요.
 */

import type { HubRole } from "@/lib/hub/roles";
import { HUB_NOTICES, type HubNotice as HubNoticeDummy } from "@/lib/hub/data";

/** 공지 공개 대상 — DB notice_audience 와 동일 */
export const NOTICE_AUDIENCES = ["all", "internal", "partner"] as const;
export type NoticeAudience = (typeof NOTICE_AUDIENCES)[number];

export const NOTICE_AUDIENCE_LABEL: Record<NoticeAudience, string> = {
  all: "전체",
  internal: "사내",
  partner: "파트너",
};

export type HubNoticeRecord = {
  id: string;
  title: string;
  body: string;
  audience: NoticeAudience;
  pinned: boolean;
  /** YYYY-MM-DD (목록·홈 표시용) */
  date: string;
  publishedAt: string;
  updatedAt: string | null;
};

export type NoticeInput = {
  title: string;
  body: string;
  audience: NoticeAudience;
  pinned: boolean;
  publishedAt?: string | null;
};

export function isNoticeAudience(value: string): value is NoticeAudience {
  return (NOTICE_AUDIENCES as readonly string[]).includes(value);
}

/**
 * AI 초안·URL 쿼리 등에서 공개 대상 힌트를 해석합니다.
 * 코드값(all/internal/partner)과 한글 라벨(전체/사내/파트너)을 모두 받습니다.
 */
export function parseNoticeAudienceHint(
  raw: string | null | undefined,
): NoticeAudience | null {
  const text = (raw ?? "").trim().toLowerCase();
  if (!text) return null;
  if (isNoticeAudience(text)) return text;

  const ko = (raw ?? "").trim();
  if (/^(전체|모두|전원|all\b)/i.test(ko) || ko.includes("전체")) return "all";
  if (
    /^(사내|내부|멤버|직원|internal\b)/i.test(ko) ||
    ko.includes("사내") ||
    ko.includes("내부")
  ) {
    return "internal";
  }
  if (/^(파트너|partner\b)/i.test(ko) || ko.includes("파트너")) {
    return "partner";
  }
  return null;
}

function dummyToRecord(n: HubNoticeDummy): HubNoticeRecord {
  return {
    id: n.id,
    title: n.title,
    body: n.body,
    audience: n.audience,
    pinned: Boolean(n.pinned),
    date: n.date,
    publishedAt: `${n.date}T00:00:00.000Z`,
    updatedAt: null,
  };
}

/** mock·Auth 미설정용 더미 목록 (역할별 필터) */
export function listMockNotices(role: HubRole): HubNoticeRecord[] {
  const all = HUB_NOTICES.map(dummyToRecord);
  if (role === "partner") {
    return all.filter(
      (n) => n.audience === "all" || n.audience === "partner",
    );
  }
  return all;
}

export function getMockNotice(
  id: string,
  role: HubRole,
): HubNoticeRecord | null {
  return listMockNotices(role).find((n) => n.id === id) ?? null;
}
