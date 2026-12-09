/** 시뮬 카테고리·라벨 — 서버/클라이언트 공용 */

export const HUB_SIM_CATEGORIES = [
  "stage",
  "audio",
  "light",
  "led",
  "power",
  "other",
  "cable",
] as const;

export type HubSimCategory = (typeof HUB_SIM_CATEGORIES)[number];

export const HUB_SIM_CATEGORY_LABEL: Record<HubSimCategory, string> = {
  stage: "무대",
  audio: "음향",
  light: "조명",
  led: "LED",
  power: "전원",
  other: "기타",
  cable: "케이블",
};

export function isHubSimCategory(value: string): value is HubSimCategory {
  return (HUB_SIM_CATEGORIES as readonly string[]).includes(value);
}
