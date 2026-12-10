"use client";

import { useActionState, useMemo, useState } from "react";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  createShareItemAction,
  deleteShareItemAction,
  updateShareAudiencesAction,
  type VisibilityActionState,
} from "@/app/hub/projects/visibility-actions";
import { canEditProject, HUB_ROLE_LABEL, type HubRole } from "@/lib/hub/roles";
import {
  HUB_AUDIENCE_TYPE_LABEL,
  HUB_SHARE_KIND_LABEL,
  HUB_SHARE_KINDS,
  HUB_SHARE_STATUSES,
  type HubAudienceType,
  type HubShareKind,
  type HubShareStatus,
} from "@/lib/hub/visibility-meta";

export type ShareAudienceView = {
  type: HubAudienceType;
  id: string;
  label: string;
};

export type ShareItemView = {
  id: string;
  kind: HubShareKind;
  title: string;
  body: string;
  whenLabel: string;
  place: string;
  status: HubShareStatus;
  projectId: string | null;
  audiences: ShareAudienceView[];
};

export type PickerMember = {
  id: string;
  email: string | null;
  displayName: string | null;
  role: HubRole;
};

export type PickerProject = {
  id: string;
  name: string;
};

type HubShareVisibilityProps = {
  mode: "mock" | "authenticated";
  /** 프로젝트 상세에 붙일 때 해당 프로젝트 id */
  projectId?: string | null;
  items: ShareItemView[];
  members: PickerMember[];
  projects: PickerProject[];
  loadError?: string | null;
  /** 일정 페이지에서는 일정+업무 모두, 프로젝트에서는 필터된 목록 */
  title?: string;
  description?: string;
};

export function AudienceCheckboxes({
  members,
  projects,
  selectedProfiles,
  selectedProjects,
  onToggleProfile,
  onToggleProject,
}: {
  members: PickerMember[];
  projects: PickerProject[];
  selectedProfiles: Set<string>;
  selectedProjects: Set<string>;
  onToggleProfile: (id: string) => void;
  onToggleProject: (id: string) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <fieldset className="space-y-2">
        <legend className="text-sm text-fg-muted">
          {HUB_AUDIENCE_TYPE_LABEL.profile}
        </legend>
        <ul className="max-h-48 space-y-1.5 overflow-y-auto rounded-md border border-line bg-bg-elevated p-3">
          {members.length === 0 ? (
            <li className="text-sm text-fg-muted">선택할 인원이 없습니다.</li>
          ) : (
            members.map((m) => (
              <li key={m.id}>
                <label className="flex cursor-pointer items-start gap-2 text-sm text-fg">
                  <input
                    type="checkbox"
                    checked={selectedProfiles.has(m.id)}
                    onChange={() => onToggleProfile(m.id)}
                    className="mt-0.5"
                  />
                  <span className="min-w-0">
                    <span className="block truncate">
                      {m.displayName || m.email || "이름 없음"}
                    </span>
                    <span className="block truncate text-xs text-fg-muted">
                      {HUB_ROLE_LABEL[m.role]}
                      {m.email ? ` · ${m.email}` : ""}
                    </span>
                  </span>
                </label>
              </li>
            ))
          )}
        </ul>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-sm text-fg-muted">
          {HUB_AUDIENCE_TYPE_LABEL.project}
        </legend>
        <ul className="max-h-48 space-y-1.5 overflow-y-auto rounded-md border border-line bg-bg-elevated p-3">
          {projects.length === 0 ? (
            <li className="text-sm text-fg-muted">
              선택할 프로젝트 그룹이 없습니다.
            </li>
          ) : (
            projects.map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-start gap-2 text-sm text-fg">
                  <input
                    type="checkbox"
                    checked={selectedProjects.has(p.id)}
                    onChange={() => onToggleProject(p.id)}
                    className="mt-0.5"
                  />
                  <span className="truncate">{p.name}</span>
                </label>
              </li>
            ))
          )}
        </ul>
        <p className="text-xs text-fg-muted">
          프로젝트 그룹을 고르면 그 프로젝트 소속 전원에게 공개됩니다.
        </p>
      </fieldset>
    </div>
  );
}

function CreateShareForm({
  mode,
  projectId,
  members,
  projects,
  onMockCreate,
}: {
  mode: "mock" | "authenticated";
  projectId?: string | null;
  members: PickerMember[];
  projects: PickerProject[];
  onMockCreate: (item: ShareItemView) => void;
}) {
  const [state, formAction, pending] = useActionState<
    VisibilityActionState,
    FormData
  >(createShareItemAction, {});
  const [profiles, setProfiles] = useState<Set<string>>(new Set());
  const [projectGroups, setProjectGroups] = useState<Set<string>>(
    () => new Set(projectId ? [projectId] : []),
  );
  const [mockMsg, setMockMsg] = useState<string | null>(null);

  function toggle(set: Set<string>, id: string) {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  }

  if (mode === "mock") {
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const title = String(fd.get("title") ?? "").trim();
          if (!title) {
            setMockMsg("제목을 입력해 주세요.");
            return;
          }
          if (profiles.size === 0 && projectGroups.size === 0) {
            setMockMsg("공개 대상을 하나 이상 골라 주세요.");
            return;
          }
          const kind = String(fd.get("kind") ?? "schedule") as HubShareKind;
          const audiences: ShareAudienceView[] = [
            ...[...profiles].map((id) => {
              const m = members.find((x) => x.id === id);
              return {
                type: "profile" as const,
                id,
                label: m?.displayName || m?.email || "인원",
              };
            }),
            ...[...projectGroups].map((id) => {
              const p = projects.find((x) => x.id === id);
              return {
                type: "project" as const,
                id,
                label: p?.name || "프로젝트",
              };
            }),
          ];
          onMockCreate({
            id: `mock-share-${Date.now()}`,
            kind,
            title,
            body: String(fd.get("body") ?? "").trim(),
            whenLabel: String(fd.get("whenLabel") ?? "").trim(),
            place: String(fd.get("place") ?? "").trim(),
            status: String(fd.get("status") ?? "예정") as HubShareStatus,
            projectId: projectId ?? null,
            audiences,
          });
          setMockMsg("미리보기에만 추가되었습니다.");
          e.currentTarget.reset();
          setProfiles(new Set());
          setProjectGroups(new Set(projectId ? [projectId] : []));
        }}
      >
        <h3 className="font-display text-base font-semibold text-fg">
          새 일정·업무
        </h3>
        <CreateFields />
        <AudienceCheckboxes
          members={members}
          projects={projects}
          selectedProfiles={profiles}
          selectedProjects={projectGroups}
          onToggleProfile={(id) => setProfiles((s) => toggle(s, id))}
          onToggleProject={(id) => setProjectGroups((s) => toggle(s, id))}
        />
        <button
          type="submit"
          className="rounded-md border border-accent bg-accent-soft px-4 py-2 text-sm text-accent"
        >
          추가 (미리보기)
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
      <h3 className="font-display text-base font-semibold text-fg">
        새 일정·업무
      </h3>
      {projectId ? (
        <input type="hidden" name="projectId" value={projectId} />
      ) : null}
      <CreateFields />
      <AudienceCheckboxes
        members={members}
        projects={projects}
        selectedProfiles={profiles}
        selectedProjects={projectGroups}
        onToggleProfile={(id) => setProfiles((s) => toggle(s, id))}
        onToggleProject={(id) => setProjectGroups((s) => toggle(s, id))}
      />
      {[...profiles].map((id) => (
        <input key={`p-${id}`} type="hidden" name="profileIds" value={id} />
      ))}
      {[...projectGroups].map((id) => (
        <input
          key={`g-${id}`}
          type="hidden"
          name="projectGroupIds"
          value={id}
        />
      ))}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-accent bg-accent-soft px-4 py-2 text-sm text-accent disabled:opacity-50"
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
          저장했습니다. 공개 대상에게만 보입니다.
        </p>
      ) : null}
    </form>
  );
}

function CreateFields() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block space-y-1.5">
        <span className="text-sm text-fg-muted">종류</span>
        <select
          name="kind"
          defaultValue="schedule"
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
        >
          {HUB_SHARE_KINDS.map((k) => (
            <option key={k} value={k}>
              {HUB_SHARE_KIND_LABEL[k]}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm text-fg-muted">상태</span>
        <select
          name="status"
          defaultValue="예정"
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
        >
          {HUB_SHARE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1.5 sm:col-span-2">
        <span className="text-sm text-fg-muted">제목</span>
        <input
          name="title"
          required
          maxLength={200}
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          placeholder="예: 메인 무대 리허설"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm text-fg-muted">언제 (일정용)</span>
        <input
          name="whenLabel"
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          placeholder="예: 2026-12-12 14:00 (캘린더용 YYYY-MM-DD)"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm text-fg-muted">장소</span>
        <input
          name="place"
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          placeholder="예: 현장 / 화상"
        />
      </label>
      <label className="block space-y-1.5 sm:col-span-2">
        <span className="text-sm text-fg-muted">메모</span>
        <textarea
          name="body"
          maxLength={4000}
          className="min-h-20 w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          placeholder="공유할 내용·할 일"
        />
      </label>
    </div>
  );
}

function ItemCard({
  mode,
  item,
  members,
  projects,
  canEdit,
  onMockUpdateAudiences,
  onMockDelete,
}: {
  mode: "mock" | "authenticated";
  item: ShareItemView;
  members: PickerMember[];
  projects: PickerProject[];
  canEdit: boolean;
  onMockUpdateAudiences: (id: string, audiences: ShareAudienceView[]) => void;
  onMockDelete: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [profiles, setProfiles] = useState(
    () =>
      new Set(
        item.audiences.filter((a) => a.type === "profile").map((a) => a.id),
      ),
  );
  const [projectGroups, setProjectGroups] = useState(
    () =>
      new Set(
        item.audiences.filter((a) => a.type === "project").map((a) => a.id),
      ),
  );
  const [audState, audAction, audPending] = useActionState<
    VisibilityActionState,
    FormData
  >(updateShareAudiencesAction, {});
  const [delState, delAction, delPending] = useActionState<
    VisibilityActionState,
    FormData
  >(deleteShareItemAction, {});

  function toggle(set: Set<string>, id: string) {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  }

  return (
    <li className="space-y-3 py-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-xs font-medium text-accent">
          {HUB_SHARE_KIND_LABEL[item.kind]}
        </span>
        <span className="text-xs text-fg-muted">{item.status}</span>
        {item.whenLabel ? (
          <time className="text-xs text-fg-muted">{item.whenLabel}</time>
        ) : null}
        {item.place ? (
          <span className="text-xs text-fg-muted">{item.place}</span>
        ) : null}
      </div>
      <h3 className="text-lg font-medium text-fg">{item.title}</h3>
      {item.body ? (
        <p className="max-w-2xl text-sm text-fg-muted">{item.body}</p>
      ) : null}
      <p className="text-xs text-fg-muted">
        공개:{" "}
        {item.audiences.length === 0
          ? "대상 없음"
          : item.audiences
              .map(
                (a) =>
                  `${HUB_AUDIENCE_TYPE_LABEL[a.type]}「${a.label}」`,
              )
              .join(", ")}
      </p>

      {canEdit ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="text-sm text-accent transition-opacity hover:opacity-80"
          >
            {editing ? "공개 범위 닫기" : "공개 범위 수정"}
          </button>
          {mode === "mock" ? (
            <button
              type="button"
              onClick={() => onMockDelete(item.id)}
              className="text-sm text-fg-muted transition-colors hover:text-fg"
            >
              삭제
            </button>
          ) : (
            <form action={delAction}>
              <input type="hidden" name="itemId" value={item.id} />
              {item.projectId ? (
                <input type="hidden" name="projectId" value={item.projectId} />
              ) : null}
              <button
                type="submit"
                disabled={delPending}
                className="text-sm text-fg-muted transition-colors hover:text-fg disabled:opacity-50"
              >
                {delPending ? "삭제 중…" : "삭제"}
              </button>
            </form>
          )}
        </div>
      ) : null}

      {editing && canEdit ? (
        mode === "mock" ? (
          <div className="space-y-3 border-t border-line pt-3">
            <AudienceCheckboxes
              members={members}
              projects={projects}
              selectedProfiles={profiles}
              selectedProjects={projectGroups}
              onToggleProfile={(id) => setProfiles((s) => toggle(s, id))}
              onToggleProject={(id) => setProjectGroups((s) => toggle(s, id))}
            />
            <button
              type="button"
              className="rounded-md border border-line px-3 py-1.5 text-sm text-fg"
              onClick={() => {
                const audiences: ShareAudienceView[] = [
                  ...[...profiles].map((id) => {
                    const m = members.find((x) => x.id === id);
                    return {
                      type: "profile" as const,
                      id,
                      label: m?.displayName || m?.email || "인원",
                    };
                  }),
                  ...[...projectGroups].map((id) => {
                    const p = projects.find((x) => x.id === id);
                    return {
                      type: "project" as const,
                      id,
                      label: p?.name || "프로젝트",
                    };
                  }),
                ];
                if (audiences.length === 0) return;
                onMockUpdateAudiences(item.id, audiences);
                setEditing(false);
              }}
            >
              공개 범위 저장 (미리보기)
            </button>
          </div>
        ) : (
          <form action={audAction} className="space-y-3 border-t border-line pt-3">
            <input type="hidden" name="itemId" value={item.id} />
            {item.projectId ? (
              <input type="hidden" name="projectId" value={item.projectId} />
            ) : null}
            <AudienceCheckboxes
              members={members}
              projects={projects}
              selectedProfiles={profiles}
              selectedProjects={projectGroups}
              onToggleProfile={(id) => setProfiles((s) => toggle(s, id))}
              onToggleProject={(id) => setProjectGroups((s) => toggle(s, id))}
            />
            {[...profiles].map((id) => (
              <input
                key={`ep-${id}`}
                type="hidden"
                name="profileIds"
                value={id}
              />
            ))}
            {[...projectGroups].map((id) => (
              <input
                key={`eg-${id}`}
                type="hidden"
                name="projectGroupIds"
                value={id}
              />
            ))}
            <button
              type="submit"
              disabled={audPending}
              className="rounded-md border border-line px-3 py-1.5 text-sm text-fg disabled:opacity-50"
            >
              {audPending ? "저장 중…" : "공개 범위 저장"}
            </button>
            {audState.error ? (
              <p className="text-sm text-red-400" role="alert">
                {audState.error}
              </p>
            ) : null}
            {audState.ok ? (
              <p className="text-sm text-accent" role="status">
                공개 범위를 저장했습니다.
              </p>
            ) : null}
          </form>
        )
      ) : null}

      {delState.error ? (
        <p className="text-sm text-red-400" role="alert">
          {delState.error}
        </p>
      ) : null}
    </li>
  );
}

export function HubShareVisibility({
  mode,
  projectId = null,
  items: initialItems,
  members,
  projects,
  loadError = null,
  title = "일정·업무 공개 범위",
  description = "인원 또는 프로젝트 그룹을 골라 누구에게 보일지 정합니다. 관리자·임원만 설정할 수 있습니다.",
}: HubShareVisibilityProps) {
  const { role } = useHubRole();
  const canEdit = canEditProject(role);
  const [items, setItems] = useState(initialItems);

  const displayItems = mode === "mock" ? items : initialItems;

  const sorted = useMemo(
    () =>
      [...displayItems].sort((a, b) => {
        if (a.kind !== b.kind) {
          return a.kind === "schedule" ? -1 : 1;
        }
        return a.title.localeCompare(b.title, "ko");
      }),
    [displayItems],
  );

  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <h2 className="font-display text-xl font-semibold text-fg sm:text-2xl">
          {title}
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed text-fg-muted">
          {description}
        </p>
      </header>

      {loadError ? (
        <p className="rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-red-400">
          {loadError}
        </p>
      ) : null}

      {sorted.length === 0 ? (
        <p className="text-sm text-fg-muted">
          표시할 일정·업무가 없습니다.
          {canEdit ? " 아래에서 만들고 공개 대상을 정해 주세요." : null}
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {sorted.map((item) => (
            <ItemCard
              key={item.id}
              mode={mode}
              item={item}
              members={members}
              projects={projects}
              canEdit={canEdit}
              onMockUpdateAudiences={(id, audiences) =>
                setItems((prev) =>
                  prev.map((x) => (x.id === id ? { ...x, audiences } : x)),
                )
              }
              onMockDelete={(id) =>
                setItems((prev) => prev.filter((x) => x.id !== id))
              }
            />
          ))}
        </ul>
      )}

      {canEdit ? (
        <div className="border-t border-line pt-6">
          <CreateShareForm
            mode={mode}
            projectId={projectId}
            members={members}
            projects={projects}
            onMockCreate={(item) => setItems((prev) => [item, ...prev])}
          />
        </div>
      ) : (
        <p className="text-sm text-fg-muted">
          본인에게 공개된 항목만 보입니다. 공개 범위 설정은 관리자·임원만
          가능합니다.
        </p>
      )}
    </section>
  );
}
