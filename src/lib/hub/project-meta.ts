/** 프로젝트 상태·라벨 — 서버/클라이언트 공용 (서버 전용 import 금지) */

export const HUB_PROJECT_STATUSES = ["active", "paused", "done"] as const;
export type HubProjectStatus = (typeof HUB_PROJECT_STATUSES)[number];

export const HUB_PROJECT_STATUS_LABEL: Record<HubProjectStatus, string> = {
  active: "진행",
  paused: "일시중지",
  done: "완료",
};

export function isHubProjectStatus(value: string): value is HubProjectStatus {
  return (HUB_PROJECT_STATUSES as readonly string[]).includes(value);
}
