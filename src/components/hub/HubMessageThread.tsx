"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  startTransition,
} from "react";
import {
  deleteMessageAction,
  markChannelReadAction,
  sendMessageAction,
  type MessageActionState,
} from "@/app/hub/messages/actions";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/public-env";
import type {
  HubChannelDetail,
  HubChannelMessage,
} from "@/lib/hub/messages";

type HubMessageThreadProps = {
  mode: "mock" | "authenticated";
  channel: HubChannelDetail;
  messages: HubChannelMessage[];
  currentUserId: string | null;
  canWrite: boolean;
  loadError?: string | null;
};

function formatWhen(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function HubMessageThread({
  mode,
  channel,
  messages: initialMessages,
  currentUserId,
  canWrite,
  loadError = null,
}: HubMessageThreadProps) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [messagesSource, setMessagesSource] = useState(initialMessages);
  const [mockDraft, setMockDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  // 서버 refresh로 props가 바뀌면 effect 없이 동기화 (eslint set-state-in-effect 회피)
  if (initialMessages !== messagesSource) {
    setMessagesSource(initialMessages);
    setMessages(initialMessages);
  }

  const [sendState, sendAction, sendPending] = useActionState<
    MessageActionState,
    FormData
  >(sendMessageAction, {});
  const [delState, delAction, delPending] = useActionState<
    MessageActionState,
    FormData
  >(deleteMessageAction, {});

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  useEffect(() => {
    if (mode !== "authenticated" || !isSupabaseConfigured()) return;

    let cancelled = false;
    let supabase: ReturnType<typeof createBrowserSupabaseClient> | null = null;
    let channelSub: ReturnType<
      ReturnType<typeof createBrowserSupabaseClient>["channel"]
    > | null = null;

    try {
      supabase = createBrowserSupabaseClient();
      channelSub = supabase
        .channel(`hub-messages-${channel.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "hub_messages",
            filter: `channel_id=eq.${channel.id}`,
          },
          () => {
            if (cancelled) return;
            startTransition(() => {
              void markChannelReadAction(channel.id).finally(() => {
                router.refresh();
              });
            });
          },
        )
        .subscribe();
    } catch {
      // Realtime 미설정·env 없으면 전송 후 서버 갱신만 사용
    }

    return () => {
      cancelled = true;
      if (supabase && channelSub) {
        void supabase.removeChannel(channelSub);
      }
    };
  }, [mode, channel.id, router]);

  useEffect(() => {
    if (sendState.ok) {
      formRef.current?.reset();
    }
  }, [sendState.ok, sendState.error]);

  function sendMock(e: React.FormEvent) {
    e.preventDefault();
    const body = mockDraft.trim();
    if (!body) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `mock-msg-${Date.now()}`,
        channelId: channel.id,
        body,
        createdBy: currentUserId ?? "mock-me",
        authorName: "나",
        createdAt: new Date().toISOString(),
        canEdit: true,
      },
    ]);
    setMockDraft("");
  }

  return (
    <div className="flex min-h-[70vh] flex-col pb-24 sm:pb-0">
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <Link
          href="/hub/messages"
          className="text-accent transition-opacity hover:opacity-80"
        >
          ← 대화 목록
        </Link>
        <span className="text-fg-muted">
          {channel.kind === "group" ? "그룹" : "DM"}
        </span>
      </div>

      <header className="mb-4 space-y-1 border-b border-line pb-4">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
          {channel.peerLabel}
        </h1>
        <p className="text-xs text-fg-muted">
          {channel.members.map((m) => m.label).join(" · ")}
        </p>
      </header>

      {loadError ? (
        <p
          className="mb-4 rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-red-400"
          role="alert"
        >
          {loadError}
        </p>
      ) : null}

      <div className="flex-1 space-y-3 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-fg-muted">
            첫 메시지를 보내 보세요.
          </p>
        ) : (
          messages.map((msg) => {
            const mine =
              currentUserId != null && msg.createdBy === currentUserId;
            return (
              <div
                key={msg.id}
                className={`flex ${mine ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] space-y-1 rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[70%] ${
                    mine
                      ? "rounded-br-md bg-accent-soft text-fg"
                      : "rounded-bl-md bg-bg-elevated text-fg"
                  }`}
                >
                  {!mine ? (
                    <p className="text-[11px] font-medium text-accent">
                      {msg.authorName}
                    </p>
                  ) : null}
                  <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                  <div className="flex items-center justify-between gap-3">
                    <time
                      className="text-[10px] text-fg-muted"
                      dateTime={msg.createdAt}
                    >
                      {formatWhen(msg.createdAt)}
                    </time>
                    {msg.canEdit && mode === "authenticated" ? (
                      <form action={delAction}>
                        <input type="hidden" name="messageId" value={msg.id} />
                        <input
                          type="hidden"
                          name="channelId"
                          value={channel.id}
                        />
                        <button
                          type="submit"
                          disabled={delPending}
                          className="text-[10px] text-fg-muted transition-colors hover:text-fg"
                        >
                          삭제
                        </button>
                      </form>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {(sendState.error || delState.error) && (
        <p className="mt-3 text-sm text-red-400" role="alert">
          {sendState.error || delState.error}
        </p>
      )}

      {canWrite ? (
        mode === "authenticated" ? (
          <form
            ref={formRef}
            action={sendAction}
            className="sticky bottom-16 mt-4 flex gap-2 border-t border-line bg-bg pt-3 sm:bottom-0"
          >
            <input type="hidden" name="channelId" value={channel.id} />
            <label className="sr-only" htmlFor="message-body">
              메시지
            </label>
            <textarea
              id="message-body"
              name="body"
              rows={2}
              required
              maxLength={8000}
              placeholder="메시지 입력…"
              className="min-h-11 flex-1 resize-none rounded-md border border-line bg-bg-elevated px-3 py-2.5 text-sm text-fg outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={sendPending}
              className="min-h-11 shrink-0 self-end rounded-md bg-accent px-4 text-sm font-medium text-bg transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {sendPending ? "전송…" : "전송"}
            </button>
          </form>
        ) : (
          <form
            onSubmit={sendMock}
            className="sticky bottom-16 mt-4 flex gap-2 border-t border-line bg-bg pt-3 sm:bottom-0"
          >
            <label className="sr-only" htmlFor="mock-message-body">
              메시지
            </label>
            <textarea
              id="mock-message-body"
              rows={2}
              value={mockDraft}
              onChange={(e) => setMockDraft(e.target.value)}
              placeholder="메시지 입력… (미리보기)"
              className="min-h-11 flex-1 resize-none rounded-md border border-line bg-bg-elevated px-3 py-2.5 text-sm text-fg outline-none focus:border-accent"
            />
            <button
              type="submit"
              className="min-h-11 shrink-0 self-end rounded-md bg-accent px-4 text-sm font-medium text-bg transition-opacity hover:opacity-90"
            >
              전송
            </button>
          </form>
        )
      ) : (
        <p className="mt-4 text-sm text-fg-muted">이 대화에 쓸 수 없습니다.</p>
      )}
    </div>
  );
}
