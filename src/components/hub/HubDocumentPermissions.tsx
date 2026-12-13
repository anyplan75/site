"use client";

import { useActionState, useMemo, useState } from "react";
import {
  saveHubDocumentPermissionsAction,
  type SaveDocumentPermissionsState,
} from "@/app/hub/docs/permissions-actions";
import {
  HUB_ROLE_LABEL,
  HUB_ROLES,
  type HubRole,
} from "@/lib/hub/roles";
import type { HubMemberRow } from "@/lib/hub/member-rows";
import type { HubDocumentPermissionEntry } from "@/lib/hub/document-permissions-shared";

type Props = {
  documentId: string;
  members: HubMemberRow[];
  initialRows: HubDocumentPermissionEntry[];
  canManage: boolean;
};

type Draft = {
  roleView: Record<HubRole, boolean>;
  roleEdit: Record<HubRole, boolean>;
  profileView: Record<string, boolean>;
  profileEdit: Record<string, boolean>;
  useAcl: boolean;
};

function buildDraft(
  members: HubMemberRow[],
  rows: HubDocumentPermissionEntry[],
): Draft {
  const roleView = {} as Record<HubRole, boolean>;
  const roleEdit = {} as Record<HubRole, boolean>;
  for (const r of HUB_ROLES) {
    roleView[r] = false;
    roleEdit[r] = false;
  }
  const profileView: Record<string, boolean> = {};
  const profileEdit: Record<string, boolean> = {};
  for (const m of members) {
    profileView[m.id] = false;
    profileEdit[m.id] = false;
  }

  for (const row of rows) {
    if (row.role) {
      roleView[row.role] = row.canView;
      roleEdit[row.role] = row.canEdit;
    }
    if (row.profileId) {
      profileView[row.profileId] = row.canView;
      profileEdit[row.profileId] = row.canEdit;
    }
  }

  return {
    roleView,
    roleEdit,
    profileView,
    profileEdit,
    useAcl: rows.length > 0,
  };
}

export function HubDocumentPermissions({
  documentId,
  members,
  initialRows,
  canManage,
}: Props) {
  const initial = useMemo(
    () => buildDraft(members, initialRows),
    [members, initialRows],
  );
  const [draft, setDraft] = useState(initial);
  const [state, formAction, pending] = useActionState<
    SaveDocumentPermissionsState,
    FormData
  >(saveHubDocumentPermissionsAction, {});

  if (!canManage) return null;

  return (
    <section className="space-y-4 border-t border-line pt-8">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold text-fg">
          이 문서 권한
        </h2>
        <p className="max-w-xl text-sm leading-relaxed text-fg-muted">
          구성원 또는 역할별로 보기·수정을 지정합니다. 끄면 공개 범위와 탭 수정
          권한 기본값을 씁니다. 서버·RLS에서도 막습니다.
        </p>
      </div>

      <label className="flex items-center gap-2 text-sm text-fg">
        <input
          type="checkbox"
          checked={draft.useAcl}
          disabled={pending}
          onChange={(e) =>
            setDraft((d) => ({ ...d, useAcl: e.target.checked }))
          }
        />
        항목별 권한 사용 (체크 해제 후 저장하면 기본값으로 복원)
      </label>

      <form action={formAction} className="space-y-6">
        <input type="hidden" name="documentId" value={documentId} />
        <input
          type="hidden"
          name="mode"
          value={draft.useAcl ? "acl" : "default"}
        />

        {draft.useAcl ? (
          <>
            <div className="overflow-x-auto">
              <p className="mb-2 text-sm font-medium text-fg">역할</p>
              <table className="w-full min-w-[20rem] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-fg-muted">
                    <th className="py-2 pr-3 font-medium">역할</th>
                    <th className="px-2 py-2 font-medium">보기</th>
                    <th className="px-2 py-2 font-medium">수정</th>
                  </tr>
                </thead>
                <tbody>
                  {HUB_ROLES.map((role) => (
                    <tr key={role} className="border-b border-line/60">
                      <td className="py-2 pr-3 text-fg">
                        {HUB_ROLE_LABEL[role]}
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="checkbox"
                          name={`role_view_${role}`}
                          checked={draft.roleView[role]}
                          disabled={pending}
                          onChange={(e) => {
                            const on = e.target.checked;
                            setDraft((d) => ({
                              ...d,
                              roleView: { ...d.roleView, [role]: on },
                              roleEdit: {
                                ...d.roleEdit,
                                [role]: on ? d.roleEdit[role] : false,
                              },
                            }));
                          }}
                          aria-label={`${HUB_ROLE_LABEL[role]} 보기`}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="checkbox"
                          name={`role_edit_${role}`}
                          checked={draft.roleEdit[role]}
                          disabled={pending || !draft.roleView[role]}
                          onChange={(e) =>
                            setDraft((d) => ({
                              ...d,
                              roleEdit: {
                                ...d.roleEdit,
                                [role]: e.target.checked,
                              },
                            }))
                          }
                          aria-label={`${HUB_ROLE_LABEL[role]} 수정`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto">
              <p className="mb-2 text-sm font-medium text-fg">구성원</p>
              {members.length === 0 ? (
                <p className="text-sm text-fg-muted">멤버 목록이 없습니다.</p>
              ) : (
                <table className="w-full min-w-[24rem] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-fg-muted">
                      <th className="py-2 pr-3 font-medium">이름</th>
                      <th className="px-2 py-2 font-medium">보기</th>
                      <th className="px-2 py-2 font-medium">수정</th>
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m) => (
                      <tr key={m.id} className="border-b border-line/60">
                        <td className="py-2 pr-3 text-fg">
                          <input type="hidden" name="profileId" value={m.id} />
                          <span className="block truncate">
                            {m.displayName || m.email || m.id}
                          </span>
                          <span className="block truncate text-xs text-fg-muted">
                            {HUB_ROLE_LABEL[m.role]} · {m.email}
                          </span>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="checkbox"
                            name={`profile_view_${m.id}`}
                            checked={draft.profileView[m.id] ?? false}
                            disabled={pending}
                            onChange={(e) => {
                              const on = e.target.checked;
                              setDraft((d) => ({
                                ...d,
                                profileView: {
                                  ...d.profileView,
                                  [m.id]: on,
                                },
                                profileEdit: {
                                  ...d.profileEdit,
                                  [m.id]: on
                                    ? d.profileEdit[m.id]
                                    : false,
                                },
                              }));
                            }}
                            aria-label={`${m.displayName || m.email} 보기`}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="checkbox"
                            name={`profile_edit_${m.id}`}
                            checked={draft.profileEdit[m.id] ?? false}
                            disabled={
                              pending || !(draft.profileView[m.id] ?? false)
                            }
                            onChange={(e) =>
                              setDraft((d) => ({
                                ...d,
                                profileEdit: {
                                  ...d.profileEdit,
                                  [m.id]: e.target.checked,
                                },
                              }))
                            }
                            aria-label={`${m.displayName || m.email} 수정`}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        ) : (
          <p className="text-sm text-fg-muted">
            저장하면 이 문서의 항목 권한 행을 모두 지웁니다.
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="rounded-md border border-accent bg-accent/10 px-3 py-1.5 text-sm font-medium text-accent transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {pending ? "저장 중…" : "문서 권한 저장"}
        </button>

        {state.documentId === documentId && state.error ? (
          <p className="text-sm text-red-400" role="alert">
            {state.error}
          </p>
        ) : null}
        {state.documentId === documentId && state.ok ? (
          <p className="text-sm text-accent" role="status">
            저장됨
          </p>
        ) : null}
      </form>
    </section>
  );
}
