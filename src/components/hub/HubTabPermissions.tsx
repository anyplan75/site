"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import {
  saveHubTabPermissionsAction,
  type SaveTabPermissionsState,
} from "@/app/hub/permissions/actions";
import { HUB_ROLE_LABEL, type HubRole } from "@/lib/hub/roles";
import type { HubMemberRow } from "@/lib/hub/member-rows";
import {
  buildDefaultTabPermissionMap,
  HUB_TAB_KEYS,
  HUB_TAB_LABEL,
  type HubMemberTabPermissionRow,
  type HubTabKey,
} from "@/lib/hub/tab-permissions-shared";

type HubTabPermissionsProps = {
  mode: "mock" | "authenticated";
  members: HubMemberRow[];
  overrides: HubMemberTabPermissionRow[];
  loadError?: string | null;
  canEdit: boolean;
};

function buildMemberMap(
  member: HubMemberRow,
  overrides: HubMemberTabPermissionRow[],
): Record<HubTabKey, { canView: boolean; canEdit: boolean }> {
  const base = buildDefaultTabPermissionMap(member.role);
  const map = {} as Record<HubTabKey, { canView: boolean; canEdit: boolean }>;
  for (const tab of HUB_TAB_KEYS) {
    map[tab] = { canView: base[tab].canView, canEdit: base[tab].canEdit };
  }
  for (const row of overrides) {
    if (row.profileId !== member.id) continue;
    map[row.tab] = { canView: row.canView, canEdit: row.canEdit };
  }
  return map;
}

function MemberPermissionForm({
  member,
  overrides,
  canEdit,
  mode,
}: {
  member: HubMemberRow;
  overrides: HubMemberTabPermissionRow[];
  canEdit: boolean;
  mode: "mock" | "authenticated";
}) {
  const initial = useMemo(
    () => buildMemberMap(member, overrides),
    [member, overrides],
  );
  const [draft, setDraft] = useState(initial);
  const [state, formAction, pending] = useActionState<
    SaveTabPermissionsState,
    FormData
  >(saveHubTabPermissionsAction, {});

  function toggle(
    tab: HubTabKey,
    field: "canView" | "canEdit",
    value: boolean,
  ) {
    setDraft((prev) => {
      const next = { ...prev, [tab]: { ...prev[tab] } };
      if (field === "canView") {
        next[tab].canView = value;
        if (!value) next[tab].canEdit = false;
      } else {
        next[tab].canEdit = value && next[tab].canView;
      }
      return next;
    });
  }

  if (mode === "mock") {
    return (
      <div className="space-y-3 rounded-md border border-line bg-bg-elevated/30 p-4">
        <div>
          <p className="font-medium text-fg">
            {member.displayName || member.email || "이름 없음"}
          </p>
          <p className="text-sm text-fg-muted">
            {HUB_ROLE_LABEL[member.role]} · mock — 저장되지 않습니다
          </p>
        </div>
        <PermissionTable
          draft={draft}
          disabled={!canEdit}
          onToggle={toggle}
        />
      </div>
    );
  }

  return (
    <form
      action={formAction}
      className="space-y-3 rounded-md border border-line bg-bg-elevated/30 p-4"
    >
      <input type="hidden" name="profileId" value={member.id} />
      <input type="hidden" name="memberRole" value={member.role} />
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="font-medium text-fg">
            {member.displayName || member.email || "이름 없음"}
          </p>
          <p className="text-sm text-fg-muted">
            {member.email || "이메일 없음"} · {HUB_ROLE_LABEL[member.role]}
          </p>
        </div>
        {canEdit ? (
          <button
            type="submit"
            disabled={pending}
            className="rounded-md border border-accent bg-accent/10 px-3 py-1.5 text-sm font-medium text-accent transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {pending ? "저장 중…" : "이 구성원 저장"}
          </button>
        ) : null}
      </div>
      <PermissionTable
        draft={draft}
        disabled={!canEdit || pending}
        onToggle={toggle}
        named
      />
      {state.profileId === member.id && state.error ? (
        <p className="text-sm text-red-400" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.profileId === member.id && state.ok ? (
        <p className="text-sm text-accent" role="status">
          저장됨 (역할 기본과 같으면 덮어쓰기를 지웁니다)
        </p>
      ) : null}
    </form>
  );
}

function PermissionTable({
  draft,
  disabled,
  onToggle,
  named = false,
}: {
  draft: Record<HubTabKey, { canView: boolean; canEdit: boolean }>;
  disabled: boolean;
  onToggle: (
    tab: HubTabKey,
    field: "canView" | "canEdit",
    value: boolean,
  ) => void;
  named?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[28rem] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line text-fg-muted">
            <th className="py-2 pr-3 font-medium">탭</th>
            <th className="px-2 py-2 font-medium">보기</th>
            <th className="px-2 py-2 font-medium">수정</th>
          </tr>
        </thead>
        <tbody>
          {HUB_TAB_KEYS.map((tab) => (
            <tr key={tab} className="border-b border-line/60">
              <td className="py-2 pr-3 text-fg">{HUB_TAB_LABEL[tab]}</td>
              <td className="px-2 py-2">
                <input
                  type="checkbox"
                  name={named ? `view_${tab}` : undefined}
                  checked={draft[tab].canView}
                  disabled={disabled || tab === "home"}
                  onChange={(e) => onToggle(tab, "canView", e.target.checked)}
                  aria-label={`${HUB_TAB_LABEL[tab]} 보기`}
                />
              </td>
              <td className="px-2 py-2">
                <input
                  type="checkbox"
                  name={named ? `edit_${tab}` : undefined}
                  checked={draft[tab].canEdit}
                  disabled={disabled || !draft[tab].canView || tab === "home"}
                  onChange={(e) => onToggle(tab, "canEdit", e.target.checked)}
                  aria-label={`${HUB_TAB_LABEL[tab]} 수정`}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function HubTabPermissions({
  mode,
  members,
  overrides,
  loadError = null,
  canEdit,
}: HubTabPermissionsProps) {
  const [selectedId, setSelectedId] = useState(members[0]?.id ?? "");
  const selected =
    members.find((m) => m.id === selectedId) ?? members[0] ?? null;

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <p className="text-sm font-medium tracking-wide text-accent">에니플랜</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
          탭 권한
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-fg-muted">
          구성원마다 허브 탭(문서·일정·견적 등)의 보기·수정을 지정합니다.
          저장하지 않은 항목은 역할 기본값을 씁니다. 서버·RLS에서도 막습니다.
        </p>
        <p className="text-sm text-fg-muted">
          멤버 초대·역할 변경은{" "}
          <Link href="/hub/admin" className="text-accent hover:underline">
            관리
          </Link>
          에서 합니다.
        </p>
      </header>

      {loadError ? (
        <p className="rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-red-400">
          {loadError}
        </p>
      ) : null}

      {members.length === 0 ? (
        <p className="text-sm text-fg-muted">표시할 구성원이 없습니다.</p>
      ) : (
        <div className="space-y-4">
          <label className="block max-w-md space-y-1.5">
            <span className="text-sm text-fg-muted">구성원 선택</span>
            <select
              className="w-full rounded-md border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-accent"
              value={selected?.id ?? ""}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {(m.displayName || m.email || m.id) +
                    ` (${HUB_ROLE_LABEL[m.role as HubRole]})`}
                </option>
              ))}
            </select>
          </label>

          {selected ? (
            <MemberPermissionForm
              key={`${selected.id}-${overrides.length}`}
              member={selected}
              overrides={overrides}
              canEdit={canEdit}
              mode={mode}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
