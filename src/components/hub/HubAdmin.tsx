"use client";

import Link from "next/link";
import {
  useActionState,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  canAccessAdmin,
  HUB_ROLE_LABEL,
  HUB_ROLES,
  type HubRole,
} from "@/lib/hub/roles";
import type { HubMemberRow } from "@/lib/hub/member-rows";
import {
  inviteHubMemberAction,
  updateHubMemberRoleAction,
  type InviteMemberState,
  type UpdateRoleState,
} from "@/app/hub/admin/actions";

type MemberRow = HubMemberRow;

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

/** 실제 Auth 초대 폼 (관리자 세션 + Secret/SERVICE_ROLE env) */
function InviteMemberForm() {
  const [state, formAction, pending] = useActionState<
    InviteMemberState,
    FormData
  >(inviteHubMemberAction, {});
  const [method, setMethod] = useState<"email_invite" | "password">(
    "email_invite",
  );

  return (
    <section className="space-y-4 rounded-md border border-line bg-bg-elevated/40 p-4 sm:p-5">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold text-fg">
          멤버 초대
        </h2>
        <p className="max-w-xl text-sm leading-relaxed text-fg-muted">
          이메일로 초대하거나, 임시 비밀번호로 계정을 만듭니다. 역할은 관리자 /
          임원 / 사원 / 파트너.
        </p>
      </div>

      <form action={formAction} className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-sm text-fg-muted">이메일</span>
          <input
            type="email"
            name="email"
            required
            autoComplete="off"
            placeholder="name@anyplan.me 또는 협력 메일"
            className="w-full rounded-md border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-sm text-fg-muted">표시 이름 (선택)</span>
          <input
            type="text"
            name="displayName"
            autoComplete="off"
            placeholder="홍길동"
            className="w-full rounded-md border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-sm text-fg-muted">역할</span>
          <select
            name="role"
            defaultValue="staff"
            className="w-full rounded-md border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          >
            {HUB_ROLES.map((r) => (
              <option key={r} value={r}>
                {HUB_ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </label>

        <fieldset className="space-y-2 sm:col-span-2">
          <legend className="text-sm text-fg-muted">초대 방식</legend>
          <div className="flex flex-col gap-2 sm:flex-row sm:gap-4">
            <label className="flex items-center gap-2 text-sm text-fg">
              <input
                type="radio"
                name="method"
                value="email_invite"
                checked={method === "email_invite"}
                onChange={() => setMethod("email_invite")}
              />
              이메일 초대 (Supabase 초대 메일)
            </label>
            <label className="flex items-center gap-2 text-sm text-fg">
              <input
                type="radio"
                name="method"
                value="password"
                checked={method === "password"}
                onChange={() => setMethod("password")}
              />
              임시 비밀번호 생성
            </label>
          </div>
        </fieldset>

        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={pending}
            className="rounded-md border border-accent bg-accent/10 px-4 py-2 text-sm font-medium text-accent transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "초대 중…" : "초대하기"}
          </button>
        </div>
      </form>

      {state.error ? (
        <p className="text-sm text-red-400" role="alert">
          {state.error}
        </p>
      ) : null}

      {state.ok ? (
        <div className="space-y-2 text-sm text-accent" role="status">
          <p>
            {state.method === "password"
              ? `${state.email ?? "멤버"} 계정을 만들었습니다.`
              : `${state.email ?? "멤버"} 에게 초대 메일을 보냈습니다.`}
          </p>
          {state.temporaryPassword ? (
            <p className="rounded-md border border-line bg-bg px-3 py-2 font-mono text-fg">
              임시 비밀번호: {state.temporaryPassword}
              <span className="mt-1 block font-sans text-xs text-fg-muted">
                이 화면을 닫으면 다시 볼 수 없습니다. 안전한 경로로 전달해
                주세요.
              </span>
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** mock 미리보기용 초대 폼 — DB 없이 목록에만 잠시 추가 */
function MockInviteForm({
  onInvite,
}: {
  onInvite: (row: MemberRow) => void;
}) {
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<HubRole>("staff");
  const [message, setMessage] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const normalized = email.trim().toLowerCase();
    if (!normalized.includes("@")) {
      setMessage("올바른 이메일을 입력해 주세요.");
      return;
    }
    onInvite({
      id: `mock-${Date.now()}`,
      email: normalized,
      displayName: displayName.trim() || normalized.split("@")[0] || normalized,
      role,
    });
    setEmail("");
    setDisplayName("");
    setRole("staff");
    setMessage("mock 미리보기 — 목록에만 추가했습니다. (새로고침 시 사라짐)");
  }

  return (
    <section className="space-y-4 rounded-md border border-line bg-bg-elevated/40 p-4 sm:p-5">
      <div className="space-y-1">
        <h2 className="font-display text-lg font-semibold text-fg">
          멤버 초대
        </h2>
        <p className="max-w-xl text-sm leading-relaxed text-fg-muted">
          mock 미리보기입니다. 실제 메일·계정은 만들어지지 않고 목록에만 잠시
          추가됩니다.
        </p>
      </div>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-sm text-fg-muted">이메일</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded-md border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-fg-muted">표시 이름 (선택)</span>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-md border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-fg-muted">역할</span>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as HubRole)}
            className="w-full rounded-md border border-line bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          >
            {HUB_ROLES.map((r) => (
              <option key={r} value={r}>
                {HUB_ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="rounded-md border border-accent bg-accent/10 px-4 py-2 text-sm font-medium text-accent transition-opacity hover:opacity-90"
          >
            미리보기에 추가
          </button>
        </div>
      </form>
      {message ? (
        <p className="text-sm text-fg-muted" role="status">
          {message}
        </p>
      ) : null}
    </section>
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
          멤버를 초대하고 역할을 바꿉니다. 관리자 / 임원 / 사원 / 파트너.
          탭별 보기·수정은{" "}
          <Link href="/hub/permissions" className="text-accent hover:underline">
            권한
          </Link>
          에서 지정합니다.
        </p>
        {mode === "mock" ? (
          <p className="max-w-xl text-sm leading-relaxed text-fg-muted">
            mock 미리보기입니다. 초대·역할 변경은 이 화면에만 잠시 반영되며
            새로고침하면 초기 더미로 돌아갑니다. Supabase·SQL 연결 후 실제
            멤버를 다룹니다.
          </p>
        ) : (
          <p className="max-w-xl text-sm leading-relaxed text-fg-muted">
            역할 변경은 관리자 로그인·RLS로 동작합니다. 초대(Auth Admin)만
            Vercel Production의 SUPABASE_SECRET_KEY(sb_secret_…, 서버
            env)·Redeploy가 필요합니다.
          </p>
        )}
      </header>

      {mode === "mock" ? (
        <MockInviteForm
          onInvite={(row) =>
            setMockMembers((prev) => [row, ...prev])
          }
        />
      ) : (
        <InviteMemberForm />
      )}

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
