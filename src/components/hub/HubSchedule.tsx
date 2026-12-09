"use client";

import { useHubRole } from "@/components/hub/HubRoleContext";
import { HUB_SCHEDULE } from "@/lib/hub/data";
import { canManageContent } from "@/lib/hub/roles";

export function HubSchedule() {
  const { role } = useHubRole();
  const list =
    role === "partner"
      ? HUB_SCHEDULE.filter((s) => s.forPartner)
      : HUB_SCHEDULE;

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          일정·진행
        </h1>
        <p className="max-w-xl text-base text-fg-muted">
          리허설·현장·내부 공유를 한 흐름으로 봅니다. 상태가 바뀌면 같은 항목에
          메모를 이어 적는 방식을 권장합니다.
        </p>
        {canManageContent(role) ? (
          <p className="text-sm text-accent">
            관리자 — 일정 추가·편집은 Auth·DB 연결 후 열립니다.
          </p>
        ) : null}
        {role === "executive" ? (
          <p className="text-sm text-fg-muted">
            임원 보기 — 의사결정에 필요한 진행 맥락 위주로 확인해 주세요.
          </p>
        ) : null}
        {role === "partner" ? (
          <p className="text-sm text-fg-muted">
            업무협조용으로 공유된 일정만 표시됩니다.
          </p>
        ) : null}
      </header>

      <ul className="divide-y divide-line border-y border-line">
        {list.map((s) => (
          <li key={s.id} className="space-y-2 py-5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-xs font-medium text-accent">{s.status}</span>
              <time className="text-xs text-fg-muted">{s.when}</time>
              <span className="text-xs text-fg-muted">{s.place}</span>
            </div>
            <h2 className="text-lg font-medium text-fg">{s.title}</h2>
            <p className="max-w-2xl text-sm text-fg-muted">{s.note}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
