"use client";

import { useHubRole } from "@/components/hub/HubRoleContext";
import { HUB_DOCS } from "@/lib/hub/data";
import { canManageContent } from "@/lib/hub/roles";

export function HubDocs() {
  const { role } = useHubRole();
  const list =
    role === "partner" ? HUB_DOCS.filter((d) => d.forPartner) : HUB_DOCS;

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          문서
        </h1>
        <p className="max-w-xl text-base text-fg-muted">
          현장에서 바로 쓰는 가이드와 양식입니다. 파일 다운로드는 저장소 연동
          후 연결됩니다.
        </p>
        {canManageContent(role) ? (
          <p className="text-sm text-accent">
            관리자 — 문서 업로드·권한 설정은 Auth·Storage 연결 후 열립니다.
          </p>
        ) : null}
        {role === "partner" ? (
          <p className="text-sm text-fg-muted">
            업무협조용으로 공유된 문서만 표시됩니다.
          </p>
        ) : null}
      </header>

      <ul className="divide-y divide-line border-y border-line">
        {list.map((d) => (
          <li
            key={d.id}
            className="flex flex-col gap-1 py-5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
          >
            <div>
              <p className="text-xs text-fg-muted">{d.category}</p>
              <h2 className="mt-1 text-lg font-medium text-fg">{d.title}</h2>
              <p className="mt-1 max-w-xl text-sm text-fg-muted">{d.summary}</p>
            </div>
            <time
              className="shrink-0 text-xs text-fg-muted"
              dateTime={d.updated}
            >
              갱신 {d.updated}
            </time>
          </li>
        ))}
      </ul>
    </div>
  );
}
