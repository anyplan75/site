import { sendNotification, setVapidDetails } from "web-push";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import {
  getVapidPrivateKey,
  getVapidPublicKey,
  getVapidSubject,
  isWebPushConfigured,
} from "@/lib/hub/push-env";

async function createBearerClient() {
  const cookieClient = await createServerSupabaseClient();
  const { data, error } = await cookieClient.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error(
      error?.message ||
        "로그인 세션 토큰이 없습니다. 다시 로그인해 주세요.",
    );
  }
  return createAuthedSupabaseClient(token);
}

function configureWebPush() {
  const publicKey = getVapidPublicKey();
  const privateKey = getVapidPrivateKey();
  if (!publicKey || !privateKey) {
    throw new Error("VAPID 키가 없습니다.");
  }
  setVapidDetails(getVapidSubject(), publicKey, privateKey);
}

export function getPushClientStatus(): {
  configured: boolean;
  publicKey: string | null;
} {
  return {
    configured: isWebPushConfigured(),
    publicKey: getVapidPublicKey(),
  };
}

export async function savePushSubscription(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const endpoint = input.endpoint.trim();
  const p256dh = input.p256dh.trim();
  const auth = input.auth.trim();
  if (!endpoint || !p256dh || !auth) {
    return { ok: false, error: "푸시 구독 정보가 부족합니다." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || !session.userId) {
    return { ok: false, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { error } = await supabase.from("hub_push_subscriptions").upsert(
      {
        profile_id: session.userId,
        endpoint,
        p256dh,
        auth,
        user_agent: (input.userAgent ?? "").slice(0, 400),
      },
      { onConflict: "endpoint" },
    );

    if (error) {
      return {
        ok: false,
        error:
          error.code === "42P01"
            ? "푸시 구독 테이블이 없습니다. npm run db:push 로 마이그레이션을 적용했는지 확인해 주세요."
            : `푸시 구독 저장 실패: ${error.message}`,
      };
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

export async function removePushSubscription(
  endpoint: string,
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = endpoint.trim();
  if (!trimmed) return { ok: false, error: "endpoint가 없습니다." };
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { ok: false, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { error } = await supabase
      .from("hub_push_subscriptions")
      .delete()
      .eq("endpoint", trimmed);

    if (error) {
      return { ok: false, error: `푸시 구독 해제 실패: ${error.message}` };
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

/** 채널 멤버(본인 제외)에게 새 메시지 Web Push 전송. 실패해도 메시지 전송은 막지 않음. */
export async function notifyChannelMessagePush(input: {
  channelId: string;
  title: string;
  body: string;
  url: string;
}): Promise<void> {
  if (!isWebPushConfigured()) return;
  if (!isSupabaseConfigured()) return;

  try {
    configureWebPush();
    const supabase = await createBearerClient();
    const { data, error } = await supabase.rpc(
      "hub_push_targets_for_channel",
      { p_channel_id: input.channelId },
    );
    if (error || !data?.length) return;

    const payload = JSON.stringify({
      title: input.title.slice(0, 80),
      body: input.body.slice(0, 160),
      url: input.url,
      channelId: input.channelId,
    });

    await Promise.all(
      (data as Array<{
        endpoint: string;
        p256dh: string;
        auth: string;
      }>).map(async (row) => {
        try {
          await sendNotification(
            {
              endpoint: row.endpoint,
              keys: { p256dh: row.p256dh, auth: row.auth },
            },
            payload,
            { TTL: 60 * 60 },
          );
        } catch (err) {
          const statusCode =
            err && typeof err === "object" && "statusCode" in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          // 만료·거부된 구독 정리
          if (statusCode === 404 || statusCode === 410) {
            await supabase
              .from("hub_push_subscriptions")
              .delete()
              .eq("endpoint", row.endpoint);
          }
        }
      }),
    );
  } catch {
    /* 푸시 실패는 무시 */
  }
}
