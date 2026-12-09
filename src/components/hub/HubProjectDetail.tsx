"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  addHubProjectMemberAction,
  removeHubProjectMemberAction,
  updateHubProjectAction,
  type ProjectActionState,
} from "@/app/hub/projects/actions";
import {
  canEditProject,
  HUB_ROLE_LABEL,
  type HubRole,
} from "@/lib/hub/roles";
import {
  HUB_PROJECT_STATUS_LABEL,
  HUB_PROJECT_STATUSES,
  type HubProjectStatus,
} from "@/lib/hub/project-meta";
import {
  HubShareVisibility,
  type PickerMember,
  type PickerProject,
  type ShareItemView,
} from "@/components/hub/HubShareVisibility";

export type ProjectDetailData = {
  id: string;
  name: string;
  summary: string;
  status: HubProjectStatus;
  updatedAt: string;
};

export type ProjectMemberRow = {
  profileId: string;
  email: string | null;
  displayName: string | null;
  role: HubRole | null;
};

export type AssignableMemberRow = {
  id: string;
  email: string | null;
  displayName: string | null;
  role: HubRole;
};

type HubProjectDetailProps = {
  mode: "mock" | "authenticated";
  project: ProjectDetailData;
  members: ProjectMemberRow[];
  assignable: AssignableMemberRow[];
  shareItems?: ShareItemView[];
  shareMembers?: PickerMember[];
  shareProjects?: PickerProject[];
  shareError?: string | null;
  loadError?: string | null;
};

function EditProjectForm({
  mode,
  project,
  onMockSave,
}: {
  mode: "mock" | "authenticated";
  project: ProjectDetailData;
  onMockSave: (next: ProjectDetailData) => void;
}) {
  const [state, formAction, pending] = useActionState<
    ProjectActionState,
    FormData
  >(updateHubProjectAction, {});
  const [mockMsg, setMockMsg] = useState<string | null>(null);

  if (mode === "mock") {
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const name = String(fd.get("name") ?? "").trim();
          if (!name) {
            setMockMsg("이름을 입력해 주세요.");
            return;
          }
          onMockSave({
            ...project,
            name,
            summary: String(fd.get("summary") ?? "").trim(),
            status: String(fd.get("status") ?? "active") as HubProjectStatus,
            updatedAt: new Date().toISOString(),
          });
          setMockMsg("미리보기에만 저장되었습니다.");
        }}
      >
        <h2 className="font-display text-lg font-semibold text-fg">정보 수정</h2>
        <label className="block space-y-1.5">
          <span className="text-sm text-fg-muted">이름</span>
          <input
            name="name"
            defaultValue={project.name}
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
            maxLength={120}
            required
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-fg-muted">요약</span>
          <textarea
            name="summary"
            defaultValue={project.summary}
            className="min-h-24 w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
            maxLength={2000}
          />
        </label>
        <label className="block max-w-xs space-y-1.5">
          <span className="text-sm text-fg-muted">상태</span>
          <select
            name="status"
            defaultValue={project.status}
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          >
            {HUB_PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {HUB_PROJECT_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="rounded-md border border-line px-4 py-2 text-sm text-fg transition-colors hover:border-accent hover:text-accent"
        >
          저장 (미리보기)
        </button>
        {mockMsg ? (
          <p className="text-sm text-fg-muted" role="status">
            {mockMsg}
          </p>
        ) : null}
      </form>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <h2 className="font-display text-lg font-semibold text-fg">정보 수정</h2>
      <input type="hidden" name="projectId" value={project.id} />
      <label className="block space-y-1.5">
        <span className="text-sm text-fg-muted">이름</span>
        <input
          name="name"
          defaultValue={project.name}
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          maxLength={120}
          required
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm text-fg-muted">요약</span>
        <textarea
          name="summary"
          defaultValue={project.summary}
          className="min-h-24 w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          maxLength={2000}
        />
      </label>
      <label className="block max-w-xs space-y-1.5">
        <span className="text-sm text-fg-muted">상태</span>
        <select
          name="status"
          defaultValue={project.status}
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
        >
          {HUB_PROJECT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {HUB_PROJECT_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-line px-4 py-2 text-sm text-fg transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "저장 중…" : "저장"}
      </button>
      {state.error ? (
        <p className="text-sm text-red-400" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p className="text-sm text-accent" role="status">
          저장되었습니다.
        </p>
      ) : null}
    </form>
  );
}

function MemberAssignSection({
  mode,
  projectId,
  members,
  assignable,
  onMockAdd,
  onMockRemove,
}: {
  mode: "mock" | "authenticated";
  projectId: string;
  members: ProjectMemberRow[];
  assignable: AssignableMemberRow[];
  onMockAdd: (row: ProjectMemberRow) => void;
  onMockRemove: (profileId: string) => void;
}) {
  const [addState, addAction, addPending] = useActionState<
    ProjectActionState,
    FormData
  >(addHubProjectMemberAction, {});
  const [removeState, removeAction, removePending] = useActionState<
    ProjectActionState,
    FormData
  >(removeHubProjectMemberAction, {});
  const [selected, setSelected] = useState("");
  const [mockMsg, setMockMsg] = useState<string | null>(null);

  const memberIds = useMemo(
    () => new Set(members.map((m) => m.profileId)),
    [members],
  );
  const candidates = assignable.filter((a) => !memberIds.has(a.id));

  return (
    <section className="space-y-4 border-t border-line pt-8">
      <h2 className="font-display text-lg font-semibold text-fg">멤버 배정</h2>
      <p className="max-w-xl text-sm leading-relaxed text-fg-muted">
        같은 사람을 여러 프로젝트에 넣을 수 있습니다. 이 목록은 이
        프로젝트에만 적용됩니다.
      </p>

      {members.length === 0 ? (
        <p className="text-sm text-fg-muted">아직 배정된 멤버가 없습니다.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {members.map((m) => (
            <li
              key={m.profileId}
              className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate text-fg">
                  {m.displayName || m.email || "이름 없음"}
                </p>
                <p className="mt-0.5 truncate text-sm text-fg-muted">
                  {m.email || "이메일 없음"}
                  {m.role ? (
                    <>
                      <span className="mx-1.5 text-line">·</span>
                      {HUB_ROLE_LABEL[m.role]}
                    </>
                  ) : null}
                </p>
              </div>
              {mode === "mock" ? (
                <button
                  type="button"
                  onClick={() => {
                    onMockRemove(m.profileId);
                    setMockMsg("미리보기에서 제거했습니다.");
                  }}
                  className="text-sm text-fg-muted transition-colors hover:text-fg"
                >
                  제거
                </button>
              ) : (
                <form action={removeAction}>
                  <input type="hidden" name="projectId" value={projectId} />
                  <input type="hidden" name="profileId" value={m.profileId} />
                  <button
                    type="submit"
                    disabled={removePending}
                    className="text-sm text-fg-muted transition-colors hover:text-fg disabled:opacity-50"
                  >
                    {removePending ? "제거 중…" : "제거"}
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {mode === "mock" ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="block min-w-[14rem] flex-1 space-y-1.5">
            <span className="text-sm text-fg-muted">멤버 추가</span>
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
            >
              <option value="">선택…</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.displayName || c.email} ({HUB_ROLE_LABEL[c.role]})
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!selected}
            onClick={() => {
              const c = candidates.find((x) => x.id === selected);
              if (!c) return;
              onMockAdd({
                profileId: c.id,
                email: c.email,
                displayName: c.displayName,
                role: c.role,
              });
              setSelected("");
              setMockMsg("미리보기에 추가했습니다.");
            }}
            className="rounded-md border border-accent bg-accent-soft px-4 py-2 text-sm text-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            추가
          </button>
        </div>
      ) : (
        <form action={addAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="projectId" value={projectId} />
          <label className="block min-w-[14rem] flex-1 space-y-1.5">
            <span className="text-sm text-fg-muted">멤버 추가</span>
            <select
              name="profileId"
              required
              defaultValue=""
              className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
            >
              <option value="" disabled>
                선택…
              </option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.displayName || c.email} ({HUB_ROLE_LABEL[c.role]})
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={addPending || candidates.length === 0}
            className="rounded-md border border-accent bg-accent-soft px-4 py-2 text-sm text-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            {addPending ? "추가 중…" : "추가"}
          </button>
        </form>
      )}

      {addState.error || removeState.error ? (
        <p className="text-sm text-red-400" role="alert">
          {addState.error || removeState.error}
        </p>
      ) : null}
      {addState.ok || removeState.ok || mockMsg ? (
        <p className="text-sm text-accent" role="status">
          {mockMsg || (addState.ok ? "멤버를 추가했습니다." : "멤버를 제거했습니다.")}
        </p>
      ) : null}
      {candidates.length === 0 && assignable.length > 0 ? (
        <p className="text-sm text-fg-muted">추가할 수 있는 멤버가 없습니다.</p>
      ) : null}
    </section>
  );
}

export function HubProjectDetail({
  mode,
  project: initialProject,
  members: initialMembers,
  assignable,
  shareItems = [],
  shareMembers = [],
  shareProjects = [],
  shareError = null,
  loadError = null,
}: HubProjectDetailProps) {
  const { role } = useHubRole();
  const canEdit = canEditProject(role);
  const [project, setProject] = useState(initialProject);
  const [members, setMembers] = useState(initialMembers);

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/hub/projects"
          className="text-sm text-accent transition-opacity hover:opacity-80"
        >
          ← 프로젝트 목록
        </Link>
      </div>

      <header className="space-y-3">
        <p className="text-sm font-medium tracking-wide text-accent">에니플랜</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
          {project.name}
        </h1>
        <p className="text-sm text-fg-muted">
          {HUB_PROJECT_STATUS_LABEL[project.status]}
          <span className="mx-1.5 text-line">·</span>
          멤버 {members.length}명
        </p>
        {project.summary ? (
          <p className="max-w-2xl text-base leading-relaxed text-fg-muted">
            {project.summary}
          </p>
        ) : null}
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <Link
            href={`/hub/projects/${project.id}/rooms`}
            className="text-accent transition-opacity hover:opacity-80"
          >
            회의실 · 논의 기록 →
          </Link>
          <Link
            href={`/hub/projects/${project.id}/sim`}
            className="text-accent transition-opacity hover:opacity-80"
          >
            무대·장비 시뮬레이션 →
          </Link>
        </p>
      </header>

      {loadError ? (
        <p className="rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-red-400">
          {loadError}
        </p>
      ) : null}

      {canEdit ? (
        <>
          <EditProjectForm
            mode={mode}
            project={project}
            onMockSave={setProject}
          />
          <MemberAssignSection
            mode={mode}
            projectId={project.id}
            members={members}
            assignable={assignable}
            onMockAdd={(row) => setMembers((prev) => [...prev, row])}
            onMockRemove={(id) =>
              setMembers((prev) => prev.filter((m) => m.profileId !== id))
            }
          />
        </>
      ) : (
        <section className="space-y-4 border-t border-line pt-8">
          <h2 className="font-display text-lg font-semibold text-fg">소속 멤버</h2>
          {members.length === 0 ? (
            <p className="text-sm text-fg-muted">배정된 멤버가 없습니다.</p>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {members.map((m) => (
                <li key={m.profileId} className="py-3">
                  <p className="text-fg">
                    {m.displayName || m.email || "이름 없음"}
                  </p>
                  <p className="mt-0.5 text-sm text-fg-muted">
                    {m.email || "이메일 없음"}
                    {m.role ? (
                      <>
                        <span className="mx-1.5 text-line">·</span>
                        {HUB_ROLE_LABEL[m.role]}
                      </>
                    ) : null}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-fg-muted">
            프로젝트 수정과 멤버 배정은 관리자·임원만 할 수 있습니다.
          </p>
        </section>
      )}

      <div className="border-t border-line pt-8">
        <HubShareVisibility
          mode={mode}
          projectId={project.id}
          items={shareItems}
          members={shareMembers}
          projects={shareProjects}
          loadError={shareError}
          title="이 프로젝트의 일정·업무"
          description="공개 대상을 인원 또는 프로젝트 그룹으로 정합니다. 관리자·임원이 설정하고, 대상에 포함된 사람만 목록에서 봅니다."
        />
      </div>
    </div>
  );
}
