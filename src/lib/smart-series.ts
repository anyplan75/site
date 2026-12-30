/**
 * Smart 시리즈 소개 목록.
 * 이름·한 줄 설명은 맥미니 Dev 각 프로젝트 AGENTS.md(또는 안내서 첫 절)에서 확인한 문장만 둡니다.
 * 다운로드 주소·스토어 링크는 넣지 않습니다.
 */

export type SmartSeriesApp = {
  id: string;
  name: string;
  /** 문서에서 확인된 별칭. 없으면 생략 */
  aka?: string;
  summary: string;
  /** AGENTS에 적힌 진행 상태만. 없으면 생략 */
  note?: string;
};

export const SMART_SERIES_APPS: readonly SmartSeriesApp[] = [
  {
    id: "presenter",
    name: "Smart Presenter",
    summary: "예배·공연 현장에서 자막과 배경을 송출하는 프로그램입니다.",
  },
  {
    id: "score",
    name: "Smart Score",
    aka: "ScoreForge AI",
    summary: "음원을 분석해 악보를 만들고 관리하고 사용하는 앱입니다.",
  },
  {
    id: "clip",
    name: "Smart-Clip",
    summary: "유튜브 재생목록·영상에서 핵심 구간을 골라 NAS에 저장하는 앱입니다.",
  },
  {
    id: "mix",
    name: "Smart-Mix",
    summary: "음향 콘솔 AI 허브입니다.",
  },
  {
    id: "pic",
    name: "Smart-PIC",
    summary:
      "사진과 음악을 받아 프로젝트 폴더를 만들고, 사진을 전처리한 뒤 음악에 맞춰 컷을 나누고, 최종 영상까지 만드는 도구입니다.",
    note: "화면은 아직 없습니다.",
  },
  {
    id: "switch",
    name: "Smart Switch",
    summary:
      "교회·현장용 영상 스위처(여러 화면 중 내보낼 화면을 고르는 기계)입니다.",
  },
  {
    id: "watcher",
    name: "Smart-Watcher",
    summary: "공연장 현장 감시용입니다.",
  },
  {
    id: "smartq",
    name: "SmartQ",
    summary:
      "맥 중앙 허브가 로컬망에서 쇼 큐를 통제하고, 파트 클라이언트와 주고받습니다. 인터넷 없이 동작합니다.",
  },
] as const;
