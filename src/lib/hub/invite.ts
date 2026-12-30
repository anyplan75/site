import { randomBytes } from "node:crypto";
import { getHubAuthOrigin } from "@/lib/hub/auth-origin";
import { isSupabaseConfigured } from "@/lib/supabase/public-env";
import {
  getMissingSecretKeyHint,
  isServiceRoleConfigured,
} from "@/lib/supabase/secret-env";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/server";
import { getHubAuthSession } from "@/lib/hub/profile";
import { HUB_ROLES, type HubRole } from "@/lib/hub/roles";

export type InviteMethod = "email_invite" | "password";

export type InviteMemberInput = {
  email: string;
  displayName?: string;
  role: HubRole;
  /** email_invite = Supabase Admin 초대 메일 / password = 임시 비밀번호 생성 */
  method: InviteMethod;
};

export type InviteMemberResult = {
  ok: boolean;
  error?: string;
  userId?: string;
  /** password 방식일 때만 — 관리자에게 한 번만 보여 줌 */
  temporaryPassword?: string;
  method?: InviteMethod;
};

function isHubRole(value: string): value is HubRole {
  return (HUB_ROLES as readonly string[]).includes(value);
}

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  // 단순 형식 검사 — 실제 발송은 Supabase/SMTP가 담당
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** 사람이 읽기 쉬운 임시 비밀번호 (영문·숫자, 16자) */
function generateTemporaryPassword(): string {
  const alphabet =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = randomBytes(16);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}

async function assertAdminCaller(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || session.role !== "admin") {
    return { ok: false, error: "관리자만 멤버를 초대할 수 있습니다." };
  }

  return { ok: true };
}

/**
 * 초대 직후 profiles.role 을 맞춥니다.
 * handle_new_user 트리거가 hub_role 메타를 반영해도, 기존 DB·경합을 위해 한 번 더 갱신합니다.
 */
async function ensureProfileRole(
  userId: string,
  email: string,
  displayName: string | undefined,
  role: HubRole,
): Promise<string | undefined> {
  const admin = createServiceRoleSupabaseClient();
  const { error } = await admin.from("profiles").upsert(
    {
      id: userId,
      email,
      display_name:
        displayName?.trim() || email.split("@")[0] || email,
      role,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );

  if (error) {
    return `사용자는 만들어졌지만 역할 저장에 실패했습니다: ${error.message}`;
  }
  return undefined;
}

/**
 * 관리자가 이메일로 멤버를 초대합니다.
 * Auth Admin API라서 Secret 키(`sb_secret_…`) 또는 Legacy `service_role` 이 필요합니다
 * (env만: SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY / SECRET_KEY / SERVICE_ROLE_KEY).
 */
export async function inviteHubMember(
  input: InviteMemberInput,
): Promise<InviteMemberResult> {
  const gate = await assertAdminCaller();
  if (!gate.ok) return { ok: false, error: gate.error };

  if (!isServiceRoleConfigured()) {
    return {
      ok: false,
      error: getMissingSecretKeyHint("초대"),
    };
  }

  const email = normalizeEmail(input.email);
  if (!email || !isValidEmail(email)) {
    return { ok: false, error: "올바른 이메일 주소를 입력해 주세요." };
  }
  if (!isHubRole(input.role)) {
    return { ok: false, error: "올바른 역할을 선택해 주세요." };
  }

  const displayName = input.displayName?.trim() || undefined;
  const redirectTo = `${await getHubAuthOrigin()}/auth/callback?next=/hub`;
  const userMeta = {
    display_name: displayName ?? email.split("@")[0],
    hub_role: input.role,
  };

  try {
    const admin = createServiceRoleSupabaseClient();

    if (input.method === "email_invite") {
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
        data: userMeta,
        redirectTo,
      });

      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes("already") || msg.includes("registered")) {
          return {
            ok: false,
            error:
              "이미 등록된 이메일입니다. 아래 멤버 목록에서 역할을 바꿔 주세요.",
          };
        }
        return { ok: false, error: `초대 메일 발송 실패: ${error.message}` };
      }

      const userId = data.user?.id;
      if (!userId) {
        return { ok: false, error: "초대는 됐지만 사용자 ID를 받지 못했습니다." };
      }

      const roleError = await ensureProfileRole(
        userId,
        email,
        displayName,
        input.role,
      );
      if (roleError) {
        return { ok: false, error: roleError, userId, method: "email_invite" };
      }

      return { ok: true, userId, method: "email_invite" };
    }

    // password 방식: 임시 비밀번호로 계정 생성 (이메일 확인 완료 처리)
    const temporaryPassword = generateTemporaryPassword();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: userMeta,
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("already") || msg.includes("registered")) {
        return {
          ok: false,
          error:
            "이미 등록된 이메일입니다. 아래 멤버 목록에서 역할을 바꿔 주세요.",
        };
      }
      return { ok: false, error: `계정 생성 실패: ${error.message}` };
    }

    const userId = data.user?.id;
    if (!userId) {
      return { ok: false, error: "계정은 만들어졌지만 사용자 ID를 받지 못했습니다." };
    }

    const roleError = await ensureProfileRole(
      userId,
      email,
      displayName,
      input.role,
    );
    if (roleError) {
      return {
        ok: false,
        error: roleError,
        userId,
        temporaryPassword,
        method: "password",
      };
    }

    return {
      ok: true,
      userId,
      temporaryPassword,
      method: "password",
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}
