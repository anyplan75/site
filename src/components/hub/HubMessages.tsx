"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import {
  HubListSearch,
  matchesHubSearch,
} from "@/components/hub/HubListSearch";
import type { HubChannelSummary } from "@/lib/hub/messages";
import { HubPushEnable } from "@/components/hub/HubPushEnable";

type HubMessagesProps = {
  mode: "mock" | "authenticated";
  channels: HubChannelSummary[];
  loadError?: string | null;
  pushEnabled?: boolean;
  vapidPublicKey?: string | null;
};

function formatWhen(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function HubMessages({
  mode,
  channels,
  loadError = null,
  pushEnabled = false,
  vapidPublicKey = null,
}: HubMessagesProps) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const filtered = channels.filter((ch) =>
    matchesHubSearch(
      deferredQuery,
      ch.peerLabel,
      ch.preview,
      ch.title,
      ch.kind === "group" ? "그룹" : "DM",
    ),
  );

  return (
    <div className="space-y-6 pb-20 sm:pb-0">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-sm font-medium tracking-wide text-accent">메시지</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
            대화
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-fg-muted">
            허브 멤버끼리 DM·그룹으로 이야기합니다. 안 읽은 메시지는 숫자로
            표시됩니다.
            {mode === "mock" ? " (미리보기)" : null}
          </p>
        </div>
        <Link
          href="/hub/messages/new"
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-accent px-4 text-sm font-medium text-bg transition-opacity hover:opacity-90"
        >
          새 대화
        </Link>
      </header>

      {mode === "authenticated" ? (
        <HubPushEnable enabled={pushEnabled} publicKey={vapidPublicKey} />
      ) : null}

      {channels.length > 0 ? (
        <HubListSearch
          value={query}
          onChange={setQuery}
          placeholder="상대·미리보기 검색"
          label="대화 검색"
          resultCount={filtered.length}
          totalCount={channels.length}
        />
      ) : null}

      {loadError ? (
        <p
          className="rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-red-400"
          role="alert"
        >
          {loadError}
        </p>
      ) : null}

      {channels.length === 0 && !loadError ? (
        <div className="rounded-md border border-dashed border-line px-5 py-10 text-center">
          <p className="text-sm text-fg-muted">아직 대화가 없습니다.</p>
          <Link
            href="/hub/messages/new"
            className="mt-4 inline-flex text-sm text-accent transition-opacity hover:opacity-80"
          >
            첫 대화 시작하기
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-fg-muted">검색 결과가 없습니다.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {filtered.map((ch) => (
            <li key={ch.id}>
              <Link
                href={`/hub/messages/${ch.id}`}
                className="flex items-start justify-between gap-3 px-1 py-4 transition-colors hover:bg-bg-elevated/60"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium text-fg">
                      {ch.peerLabel}
                    </span>
                    <span className="text-[11px] uppercase tracking-wide text-fg-muted">
                      {ch.kind === "group" ? "그룹" : "DM"}
                    </span>
                    {ch.unreadCount > 0 ? (
                      <span className="rounded-md bg-accent/15 px-1.5 py-0.5 text-[11px] font-medium text-accent">
                        {ch.unreadCount > 99 ? "99+" : ch.unreadCount}
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate text-sm text-fg-muted">
                    {ch.preview || "메시지가 없습니다."}
                  </p>
                </div>
                <time
                  className="shrink-0 text-xs text-fg-muted"
                  dateTime={ch.updatedAt}
                >
                  {formatWhen(ch.updatedAt)}
                </time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
