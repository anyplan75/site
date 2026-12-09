/** 일정·업무·공개대상 — 서버/클라이언트 공용 (서버 전용 import 금지) */

export const HUB_SHARE_KINDS = ["schedule", "task"] as const;
export type HubShareKind = (typeof HUB_SHARE_KINDS)[number];

export const HUB_SHARE_KIND_LABEL: Record<HubShareKind, string> = {
  schedule: "일정",
  task: "업무",
};

export const HUB_SHARE_STATUSES = ["예정", "진행", "완료", "보류"] as const;
export type HubShareStatus = (typeof HUB_SHARE_STATUSES)[number];

export const HUB_AUDIENCE_TYPES = ["profile", "project"] as const;
export type HubAudienceType = (typeof HUB_AUDIENCE_TYPES)[number];

export const HUB_AUDIENCE_TYPE_LABEL: Record<HubAudienceType, string> = {
  profile: "인원",
  project: "프로젝트 그룹",
};

export function isHubShareKind(value: string): value is HubShareKind {
  return (HUB_SHARE_KINDS as readonly string[]).includes(value);
}

export function isHubShareStatus(value: string): value is HubShareStatus {
  return (HUB_SHARE_STATUSES as readonly string[]).includes(value);
}

export function isHubAudienceType(value: string): value is HubAudienceType {
  return (HUB_AUDIENCE_TYPES as readonly string[]).includes(value);
}
