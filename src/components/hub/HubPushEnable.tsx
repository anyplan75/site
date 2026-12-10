"use client";

import { useState } from "react";
import {
  removePushSubscriptionAction,
  savePushSubscriptionAction,
} from "@/app/hub/messages/actions";

type HubPushEnableProps = {
  enabled: boolean;
  publicKey: string | null;
};

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function HubPushEnable({ enabled, publicKey }: HubPushEnableProps) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!enabled) {
    return (
      <p className="text-xs text-fg-muted">
        푸시 알림을 쓰려면 Vercel에{" "}
        <span className="font-mono">NEXT_PUBLIC_VAPID_PUBLIC_KEY</span> ·{" "}
        <span className="font-mono">VAPID_PRIVATE_KEY</span> 를 등록하세요. (값
        채팅 금지)
      </p>
    );
  }

  async function enablePush() {
    if (!publicKey) return;
    setBusy(true);
    setStatus(null);
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        setStatus("이 브라우저는 Web Push를 지원하지 않습니다.");
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus("알림 권한이 필요합니다.");
        return;
      }

      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));
      const json = sub.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        setStatus("구독 정보를 만들지 못했습니다.");
        return;
      }

      const result = await savePushSubscriptionAction({
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
        userAgent: navigator.userAgent,
      });
      if (result?.error) {
        setStatus(result.error);
        return;
      }
      setStatus("푸시 알림이 켜졌습니다.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "푸시 설정에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function disablePush() {
    setBusy(true);
    setStatus(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscriptionAction(sub.endpoint);
        await sub.unsubscribe();
      }
      setStatus("푸시 알림을 껐습니다.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "해제에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void enablePush()}
          className="rounded-md border border-line px-3 py-1.5 text-sm text-fg transition-opacity hover:opacity-80 disabled:opacity-50"
        >
          {busy ? "처리 중…" : "푸시 알림 켜기"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void disablePush()}
          className="rounded-md border border-line px-3 py-1.5 text-sm text-fg-muted transition-opacity hover:opacity-80 disabled:opacity-50"
        >
          끄기
        </button>
      </div>
      {status ? <p className="text-xs text-fg-muted">{status}</p> : null}
    </div>
  );
}
