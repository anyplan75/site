"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  canAccessAdmin,
  HUB_ROLE_LABEL,
  HUB_ROLES,
  type HubRole,
} from "@/lib/hub/roles";
import type { HubMember } from "@/lib/hub/members";
import {
  updateHubMemberRoleAction,
  type UpdateRoleState,
} from "@/app/hub/admin/actions";

type MemberRow = {
  id: string;
  email: string | null;
  displayName: string | null;
  role: HubRole;
};

type HubAdminProps = {
  mode: "mock" | "authenticated";
  initialMembers: MemberRow[];
  loadError?: string | null;
  /**
   * 서버가 이미 관리자로 통과시킨 경우.
   * 이 경우 useHubRole 을 호출하지 않아 Provider 밖 SSR/소프트 내비에서도 안전합니다.
   */
  serverAllowed?: boolean;
};

function RoleSelect({
  memberId,
  value,
  disabled,
  onChange,
}: {
  memberId: string;
  value: HubRole;
  disabled?: boolean;
  onChange?: (role: HubRole) => void;
}) {
  return (
    <select
      name="role"
      className="rounded-md border border-line bg-bg-elevated px-2.5 py-1.5 text-sm text-fg outline-none focus:border-accent disabled:opacity-60"
      value={value}
      disabled={disabled}
      aria-label="역할 선택"
      onChange={(e) => onChange?.(e.target.value as HubRole)}
      data-member-id={memberId}
    >
      {HUB_ROLES.map((r) => (
        <option key={r} value={r}>
          {HUB_ROLE_LABEL[r]}
        </option>
      ))}
    </select>
  );
}

function AuthMemberRow({ member }: { member: MemberRow }) {
  const [state, formAction, pending] = useActionState<
    UpdateRoleState,
    FormData
  >(updateHubMemberRoleAction, {});
  const [role, setRole] = useState(member.role);

  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="truncate text-fg">
          {member.displayName || member.email || "이름 없음"}
        </p>
        <p className="mt-0.5 truncate text-sm text-fg-muted">
          {member.email || "이메일 없음"}
        </p>
      </div>
      <form action={formAction} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="memberId" value={member.id} />
        <RoleSelect
          memberId={member.id}
          value={role}
          disabled={pending}
          onChange={setRole}
        />
        <button
          type="submit"
          disabled={pending || role === member.role}
          className="rounded-md border border-line px-3 py-1.5 text-sm text-fg transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "저장 중…" : "저장"}
        </button>
        {state.memberId === member.id && state.error ? (
          <span className="text-sm text-red-400" role="alert">
            {state.error}
          </span>
        ) : null}
        {state.memberId === member.id && state.ok ? (
          <span className="text-sm text-accent" role="status">
            저장됨
          </span>
        ) : null}
      </form>
    </li>
  );
}

function AdminDenied() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
        관리
      </h1>
      <p className="max-w-xl text-base leading-relaxed text-fg-muted">
        이 화면은 관리자만 볼 수 있습니다. 상단에서 역할을 「관리자」로 바꾸거나,
        관리자 계정으로 로그인해 주세요.
      </p>
      <Link
        href="/hub"
        className="inline-block text-sm text-accent transition-opacity hover:opacity-80"
      >
        허브 홈으로
      </Link>
    </div>
  );
}

/** mock 전용 — HubRoleProvider 안에서만 역할 게이트 */
function HubAdminMock({
  initialMembers,
}: {
  initialMembers: MemberRow[];
}) {
  const { role } = useHubRole();
  if (!canAccessAdmin(role)) {
    return <AdminDenied />;
  }
  return (
    <HubAdminPanel
      mode="mock"
      initialMembers={initialMembers}
      loadError={null}
    />
  );
}

function HubAdminPanel({
  mode,
  initialMembers,
  loadError,
}: {
  mode: "mock" | "authenticated";
  initialMembers: MemberRow[];
  loadError: string | null;
}) {
  const [mockMembers, setMockMembers] = useState<MemberRow[]>(initialMembers);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const members = mode === "mock" ? mockMembers : initialMembers;

  function changeMockRole(memberId: string, next: HubRole) {
    startTransition(() => {
      setPendingId(memberId);
      setMockMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, role: next } : m)),
      );
      setPendingId(null);
    });
  }

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <p className="text-sm font-medium tracking-wide text-accent">에니플랜</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
          멤버·역할 관리
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-fg-muted">
          멤버 목록에서 역할을 바꿉니다. 관리자 / 임원 / 사원 / 업무협조.
        </p>
        {mode === "mock" ? (
          <p className="max-w-xl text-sm leading-relaxed text-fg-muted">
            mock 미리보기입니다. 역할 변경은 이 화면에만 잠시 반영되며
            새로고침하면 초기 더미로 돌아갑니다. Supabase·SQL 연결 후 실제
            멤버를 다룹니다.
          </p>
        ) : (
          <p className="max-w-xl text-sm leading-relaxed text-fg-muted">
            변경은 서버에서 profiles에 저장됩니다. SERVICE_ROLE 키 없이 관리자
            로그인·RLS로 동작합니다.
          </p>
        )}
      </header>

      {loadError ? (
        <p className="rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-red-400">
          {loadError}
        </p>
      ) : null}

      {members.length === 0 ? (
        <p className="text-sm text-fg-muted">
          표시할 멤버가 없습니다. Auth 사용자와 profiles 행이 있는지 확인해
          주세요.
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {mode === "mock"
            ? members.map((m) => (
                <li
                  key={m.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-fg">
                      {m.displayName || m.email || "이름 없음"}
                    </p>
                    <p className="mt-0.5 truncate text-sm text-fg-muted">
                      {m.email || "이메일 없음"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <RoleSelect
                      memberId={m.id}
                      value={m.role}
                      disabled={pendingId === m.id}
                      onChange={(next) => changeMockRole(m.id, next)}
                    />
                    <span className="text-xs text-fg-muted">
                      {HUB_ROLE_LABEL[m.role]} · 미리보기만
                    </span>
                  </div>
                </li>
              ))
            : members.map((m) => (
                <AuthMemberRow key={`${m.id}-${m.role}`} member={m} />
              ))}
        </ul>
      )}

      <section className="space-y-2 text-sm text-fg-muted">
        <h2 className="font-display text-base font-semibold text-fg">역할 안내</h2>
        <ul className="list-inside list-disc space-y-1">
          {HUB_ROLES.map((r) => (
            <li key={r}>
              <span className="text-fg">{HUB_ROLE_LABEL[r]}</span>
              <span className="mx-1.5 text-line">·</span>
              <span className="font-mono text-xs">{r}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/**
 * 관리 화면 진입점.
 * authenticated + serverAllowed 경로는 useHubRole 을 쓰지 않습니다.
 */
export function HubAdmin({
  mode,
  initialMembers,
  loadError = null,
  serverAllowed = false,
}: HubAdminProps) {
  if (mode === "authenticated" && serverAllowed) {
    return (
      <HubAdminPanel
        mode="authenticated"
        initialMembers={initialMembers}
        loadError={loadError}
      />
    );
  }

  if (mode === "authenticated") {
    // 서버 미허용인데 authenticated 로 온 경우 — 거부 UI (context 불필요)
    return <AdminDenied />;
  }

  return <HubAdminMock initialMembers={initialMembers} />;
}

/** 서버에서 넘긴 HubMember → 클라이언트 row */
export function hubMembersToRows(members: HubMember[]): MemberRow[] {
  return members.map((m) => ({
    id: m.id,
    email: m.email,
    displayName: m.displayName,
    role: m.role,
  }));
}
