/**
 * Phase 2용 더미 공지·문서·일정·멤버.
 * 공지는 Auth 연결 시 DB(`notices`)로 읽·쓰고, Auth 미설정(mock)일 때만 HUB_NOTICES를 씁니다.
 */

import type { HubRole } from "@/lib/hub/roles";
import type { HubSimCategory } from "@/lib/hub/sim-meta";

/** mock 모드 관리 화면용 멤버 (DB 없음) */
export type HubMockMember = {
  id: string;
  email: string;
  displayName: string;
  role: HubRole;
};

export const HUB_MOCK_MEMBERS: HubMockMember[] = [
  {
    id: "mock-admin",
    email: "anyplan@me.com",
    displayName: "에니플랜 관리",
    role: "admin",
  },
  {
    id: "mock-exec",
    email: "director@anyplan.me",
    displayName: "김임원",
    role: "executive",
  },
  {
    id: "mock-staff-1",
    email: "staff@anyplan.me",
    displayName: "이사원",
    role: "staff",
  },
  {
    id: "mock-staff-2",
    email: "field@anyplan.me",
    displayName: "박현장",
    role: "staff",
  },
  {
    id: "mock-partner",
    email: "partner@example.com",
    displayName: "협력 담당",
    role: "partner",
  },
];

export type HubNotice = {
  id: string;
  title: string;
  body: string;
  date: string;
  audience: "all" | "internal" | "partner";
  pinned?: boolean;
};

export type HubDoc = {
  id: string;
  title: string;
  summary: string;
  category: string;
  updated: string;
  /** partner에게도 보이는 문서 */
  forPartner?: boolean;
};

export type HubScheduleItem = {
  id: string;
  title: string;
  when: string;
  place: string;
  status: "예정" | "진행" | "완료";
  note: string;
  /** partner에게도 보이는 일정 */
  forPartner?: boolean;
};

export const HUB_NOTICES: HubNotice[] = [
  {
    id: "n1",
    title: "12월 현장 일정 공유 방식 안내",
    body: "현장 일정은 허브 일정 메뉴에 먼저 올리고, 변경이 생기면 같은 글에 이어서 적어 주세요. 메일은 보조 수단입니다.",
    date: "2026-12-08",
    audience: "all",
    pinned: true,
  },
  {
    id: "n2",
    title: "에니플랜 로고·명함 파일 위치",
    body: "공식 로고와 명함 시안은 문서 메뉴의 「브랜드 가이드」에서 내려받을 수 있습니다. 임의 변형은 피해주세요.",
    date: "2026-12-05",
    audience: "internal",
  },
  {
    id: "n3",
    title: "협력 업체 출입증·주차 안내",
    body: "현장 입장은 담당 사원이 미리 등록한 명단 기준으로 진행합니다. 당일 추가가 필요하면 하루 전에 연락해 주세요.",
    date: "2026-12-03",
    audience: "partner",
  },
  {
    id: "n4",
    title: "연말 장비 점검 주간",
    body: "12월 15일~19일은 LED·음향 장비 정기 점검입니다. 렌탈 요청은 점검 일정과 겹치지 않게 확인해 주세요.",
    date: "2026-11-28",
    audience: "internal",
  },
];

export const HUB_DOCS: HubDoc[] = [
  {
    id: "d1",
    title: "브랜드 가이드 (로고·색)",
    summary: "워드마크 사용 규칙과 네이비·틸 색 코드입니다.",
    category: "가이드",
    updated: "2026-12-09",
    forPartner: true,
  },
  {
    id: "d-logo-anyplan",
    title: "anyplan 로고",
    summary:
      "회사 anyplan 워드마크. PNG 미리보기·다운로드 + EPS 원본(편집용).",
    category: "로고",
    updated: "2026-12-13",
    forPartner: true,
  },
  {
    id: "d-logo-jmedia",
    title: "JMEDIA 로고",
    summary: "서브브랜드 JMEDIA 워드마크. PNG + EPS(brand-download-jmedia).",
    category: "로고",
    updated: "2026-12-13",
    forPartner: true,
  },
  {
    id: "d-logo-emlite",
    title: "emlite 로고",
    summary: "서브브랜드 emlite 워드마크. PNG + EPS(brand-download-emlite).",
    category: "로고",
    updated: "2026-12-13",
    forPartner: true,
  },
  {
    id: "d-logo-live-on",
    title: "LIVE ON 로고",
    summary: "서브브랜드 LIVE ON 워드마크. PNG + EPS(brand-download-live-on).",
    category: "로고",
    updated: "2026-12-13",
    forPartner: true,
  },
  {
    id: "d2",
    title: "현장 체크리스트 — LED·음향",
    summary: "셋업 전후 확인 항목과 안전 주의사항입니다.",
    category: "가이드",
    updated: "2026-12-07",
    forPartner: true,
  },
  {
    id: "d3",
    title: "견적·계약 템플릿",
    summary: "사내용 견적서·계약 초안 양식입니다. (파일 등록 예정)",
    category: "서식",
    updated: "2026-12-02",
  },
  {
    id: "d4",
    title: "사업자·통장 등 증명 사본",
    summary:
      "입찰·계약용 증명 서류 모음 자리입니다. 민감 원본은 올리지 말고 필요 사본만.",
    category: "증명",
    updated: "2026-11-30",
  },
  {
    id: "d5",
    title: "행사 진행 타임라인 양식",
    summary: "큐시트·타임라인 작성용 빈 양식입니다.",
    category: "회사양식",
    updated: "2026-11-22",
    forPartner: true,
  },
];

export const HUB_SCHEDULE: HubScheduleItem[] = [
  {
    id: "s1",
    title: "금토금토 새연쇼 — 리허설",
    when: "2026-12-12 14:00",
    place: "서귀포 야외 무대",
    status: "예정",
    note: "음향·LED 본 셋업. 협력 스태프 포함.",
    forPartner: true,
  },
  {
    id: "s2",
    title: "주간 진행 공유 (내부)",
    when: "2026-12-11 10:00",
    place: "화상",
    status: "예정",
    note: "임원·사원 대상. 이번 주 현장과 견적 현황.",
  },
  {
    id: "s3",
    title: "장비 점검 — 윙 콘솔·파워",
    when: "2026-12-15 ~ 12-19",
    place: "창고·작업실",
    status: "예정",
    note: "렌탈 출고와 일정 조율 필요.",
  },
  {
    id: "s4",
    title: "브랜드 영상 1차 편집 리뷰",
    when: "2026-12-09 16:00",
    place: "편집실",
    status: "진행",
    note: "컷 순서·자막 톤 확인.",
  },
  {
    id: "s5",
    title: "협력사 킥오프 — 조명 팀",
    when: "2026-12-04 11:00",
    place: "화상",
    status: "완료",
    note: "큐시트 초안 공유 완료.",
    forPartner: true,
  },
];

/** mock 모드 프로젝트 목록 (DB 없음) */
export type HubMockProject = {
  id: string;
  name: string;
  summary: string;
  status: "active" | "paused" | "done";
  memberIds: string[];
  updatedAt: string;
};

export const HUB_MOCK_PROJECTS: HubMockProject[] = [
  {
    id: "mock-proj-yearend",
    name: "연말 페스티벌 A",
    summary: "메인 무대·LED·음향 패키지. 기획부터 철수까지.",
    status: "active",
    memberIds: ["mock-admin", "mock-exec", "mock-staff-1", "mock-partner"],
    updatedAt: "2026-12-09T10:00:00+09:00",
  },
  {
    id: "mock-proj-brand",
    name: "브랜드 런칭 영상",
    summary: "기획·홍보 영상 2편 + 현장 스틸.",
    status: "paused",
    memberIds: ["mock-staff-2", "mock-exec"],
    updatedAt: "2026-12-05T16:30:00+09:00",
  },
];

/** mock 일정·업무 + 공개 대상 */
export type HubMockShareItem = {
  id: string;
  kind: "schedule" | "task";
  projectId: string | null;
  title: string;
  body: string;
  whenLabel: string;
  place: string;
  status: "예정" | "진행" | "완료" | "보류";
  audienceProfileIds: string[];
  audienceProjectIds: string[];
};

export const HUB_MOCK_SHARE_ITEMS: HubMockShareItem[] = [
  {
    id: "mock-share-1",
    kind: "schedule",
    projectId: "mock-proj-yearend",
    title: "메인 무대 리허설",
    body: "LED·음향 큐 확인. 파트너 조명 팀 참석.",
    whenLabel: "2026-12-12 14:00",
    place: "현장",
    status: "예정",
    audienceProfileIds: ["mock-partner"],
    audienceProjectIds: ["mock-proj-yearend"],
  },
  {
    id: "mock-share-2",
    kind: "task",
    projectId: "mock-proj-brand",
    title: "1차 컷 피드백 정리",
    body: "자막 톤·BGM 후보 메모.",
    whenLabel: "",
    place: "편집실",
    status: "진행",
    audienceProfileIds: ["mock-staff-2", "mock-exec"],
    audienceProjectIds: [],
  },
];

/** mock 회의실 */
export type HubMockRoom = {
  id: string;
  projectId: string;
  title: string;
  summary: string;
  noteCount: number;
  updatedAt: string;
};

export const HUB_MOCK_ROOMS: HubMockRoom[] = [
  {
    id: "mock-room-cue",
    projectId: "mock-proj-yearend",
    title: "무대 큐시트 조율",
    summary: "리허설 전 큐·전환 타이밍 정리.",
    noteCount: 2,
    updatedAt: "2026-12-09T18:00:00+09:00",
  },
  {
    id: "mock-room-edit",
    projectId: "mock-proj-brand",
    title: "편집 피드백",
    summary: "1차 컷 의견 모음.",
    noteCount: 1,
    updatedAt: "2026-12-08T11:20:00+09:00",
  },
];

export type HubMockNote = {
  id: string;
  roomId: string;
  body: string;
  isDecision: boolean;
  authorName: string;
  createdAt: string;
};

export const HUB_MOCK_NOTES: HubMockNote[] = [
  {
    id: "mock-note-1",
    roomId: "mock-room-cue",
    body: "오프닝 LED 페이드는 8초로 맞추기로 했습니다.",
    isDecision: true,
    authorName: "김임원",
    createdAt: "2026-12-09T17:30:00+09:00",
  },
  {
    id: "mock-note-2",
    roomId: "mock-room-cue",
    body: "파트너 조명 팀 입장 시간은 리허설 30분 전으로 안내하겠습니다.",
    isDecision: false,
    authorName: "이사원",
    createdAt: "2026-12-09T17:45:00+09:00",
  },
  {
    id: "mock-note-3",
    roomId: "mock-room-edit",
    body: "자막 톤은 더 짧게, BGM은 후보 2번으로.",
    isDecision: true,
    authorName: "박현장",
    createdAt: "2026-12-08T11:15:00+09:00",
  },
];

/** mock 시뮬 */
export const HUB_MOCK_SIM_CATALOG: {
  id: string;
  code: string;
  name: string;
  category: HubSimCategory;
  widthCells: number;
  depthCells: number;
}[] = [
  {
    id: "cat-spk-main",
    code: "spk-main",
    name: "메인 스피커",
    category: "audio",
    widthCells: 1,
    depthCells: 1,
  },
  {
    id: "cat-led",
    code: "led-panel",
    name: "LED 패널(타일)",
    category: "led",
    widthCells: 1,
    depthCells: 1,
  },
  {
    id: "cat-deck",
    code: "stage-deck-2x1",
    name: "무대 데크 2×1m",
    category: "stage",
    widthCells: 2,
    depthCells: 1,
  },
  {
    id: "cat-moving",
    code: "light-moving",
    name: "무빙 라이트",
    category: "light",
    widthCells: 1,
    depthCells: 1,
  },
];

export const HUB_MOCK_SIM_RULES = [
  {
    catalogId: "cat-spk-main",
    accessoryName: "스피커 케이블",
    accessoryCategory: "cable" as HubSimCategory,
    qtyPerUnit: 2,
  },
  {
    catalogId: "cat-led",
    accessoryName: "데이터 케이블",
    accessoryCategory: "cable" as HubSimCategory,
    qtyPerUnit: 1,
  },
  {
    catalogId: "cat-deck",
    accessoryName: "데크 다리/클램프",
    accessoryCategory: "stage" as HubSimCategory,
    qtyPerUnit: 4,
  },
  {
    catalogId: "cat-moving",
    accessoryName: "DMX 케이블",
    accessoryCategory: "cable" as HubSimCategory,
    qtyPerUnit: 1,
  },
];

export const HUB_MOCK_SIM_SPACES = [
  {
    id: "mock-sim-main",
    projectId: "mock-proj-yearend",
    title: "메인 홀 무대",
    summary: "연말 페스티벌 A 메인.",
    widthCells: 20,
    depthCells: 12,
    placementCount: 3,
    updatedAt: "2026-12-09T20:00:00+09:00",
  },
];

export const HUB_MOCK_SIM_PLACEMENTS = [
  {
    id: "mock-pl-1",
    spaceId: "mock-sim-main",
    catalogId: "cat-deck",
    catalogName: "무대 데크 2×1m",
    catalogCategory: "stage" as HubSimCategory,
    widthCells: 2,
    depthCells: 1,
    label: "센터",
    x: 8,
    y: 2,
    qty: 4,
  },
  {
    id: "mock-pl-2",
    spaceId: "mock-sim-main",
    catalogId: "cat-spk-main",
    catalogName: "메인 스피커",
    catalogCategory: "audio" as HubSimCategory,
    widthCells: 1,
    depthCells: 1,
    label: "L",
    x: 2,
    y: 4,
    qty: 2,
  },
  {
    id: "mock-pl-3",
    spaceId: "mock-sim-main",
    catalogId: "cat-led",
    catalogName: "LED 패널(타일)",
    catalogCategory: "led" as HubSimCategory,
    widthCells: 1,
    depthCells: 1,
    label: "배경",
    x: 9,
    y: 1,
    qty: 6,
  },
];

/** mock 모드 메시지 대화 목록 */
export type HubMockChannel = {
  id: string;
  kind: "dm" | "group";
  title: string;
  updatedAt: string;
  preview: string | null;
  peerLabel: string;
  memberCount: number;
  memberIds: string[];
};

export const HUB_MOCK_CHANNELS: HubMockChannel[] = [
  {
    id: "mock-ch-dm-1",
    kind: "dm",
    title: "",
    updatedAt: "2026-12-10T04:20:00.000Z",
    preview: "내일 현장 리허설 시간 확인했어요.",
    peerLabel: "이사원",
    memberCount: 2,
    memberIds: ["mock-admin", "mock-staff-1"],
  },
  {
    id: "mock-ch-group-1",
    kind: "group",
    title: "주말 행사 현장",
    updatedAt: "2026-12-10T02:05:00.000Z",
    preview: "LED 패널 추가 반입 가능합니다.",
    peerLabel: "주말 행사 현장",
    memberCount: 3,
    memberIds: ["mock-admin", "mock-staff-2", "mock-partner"],
  },
];

export const HUB_MOCK_MESSAGES: {
  id: string;
  channelId: string;
  body: string;
  createdBy: string;
  authorName: string;
  createdAt: string;
}[] = [
  {
    id: "mock-msg-1",
    channelId: "mock-ch-dm-1",
    body: "내일 현장 리허설 몇 시인가요?",
    createdBy: "mock-admin",
    authorName: "에니플랜 관리",
    createdAt: "2026-12-10T04:10:00.000Z",
  },
  {
    id: "mock-msg-2",
    channelId: "mock-ch-dm-1",
    body: "내일 현장 리허설 시간 확인했어요.",
    createdBy: "mock-staff-1",
    authorName: "이사원",
    createdAt: "2026-12-10T04:20:00.000Z",
  },
  {
    id: "mock-msg-3",
    channelId: "mock-ch-group-1",
    body: "음향·조명 체크리스트 공유합니다.",
    createdBy: "mock-staff-2",
    authorName: "박현장",
    createdAt: "2026-12-10T01:40:00.000Z",
  },
  {
    id: "mock-msg-4",
    channelId: "mock-ch-group-1",
    body: "LED 패널 추가 반입 가능합니다.",
    createdBy: "mock-partner",
    authorName: "협력 담당",
    createdAt: "2026-12-10T02:05:00.000Z",
  },
];
