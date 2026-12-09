"use client";

import Link from "next/link";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  HubShareVisibility,
  type PickerMember,
  type PickerProject,
  type ShareItemView,
} from "@/components/hub/HubShareVisibility";
import { canEditProject } from "@/lib/hub/roles";

type HubScheduleProps = {
  mode: "mock" | "authenticated";
  items: ShareItemView[];
  members: PickerMember[];
  projects: PickerProject[];
  loadError?: string | null;
};

export function HubSchedule({
  mode,
  items,
  members,
  projects,
  loadError = null,
}: HubScheduleProps) {
  const { role } = useHubRole();
  const canEdit = canEditProject(role);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          일정·업무
        </h1>
        <p className="max-w-xl text-base text-fg-muted">
          본인에게 공개된 일정과 업무만 보입니다. 공개 대상은 인원 또는
          프로젝트 그룹으로 정합니다.
        </p>
        {canEdit ? (
          <p className="text-sm text-fg-muted">
            관리자·임원 — 아래에서 항목을 만들고 공개 범위를 설정하거나,{" "}
            <Link
              href="/hub/projects"
              className="text-accent transition-opacity hover:opacity-80"
            >
              프로젝트
            </Link>
            상세에서도 같은 작업을 할 수 있습니다.
          </p>
        ) : null}
        {mode === "mock" ? (
          <p className="text-sm text-fg-muted">
            mock 미리보기입니다. Auth·SQL 연결 후 실제 공개 범위가 적용됩니다.
          </p>
        ) : null}
      </header>

      <HubShareVisibility
        mode={mode}
        items={items}
        members={members}
        projects={projects}
        loadError={loadError}
        title="공개된 목록"
        description="인원·프로젝트 그룹 공개 설정에 따라 필터됩니다. 회의실·시뮬레이션은 포함하지 않습니다."
      />
    </div>
  );
}
