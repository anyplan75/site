"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  createGroupAction,
  openDmAction,
  type MessageActionState,
} from "@/app/hub/messages/actions";
import { HUB_ROLE_LABEL } from "@/lib/hub/roles";
import type { HubDirectoryPerson } from "@/lib/hub/messages";

type HubMessageNewProps = {
  mode: "mock" | "authenticated";
  people: HubDirectoryPerson[];
  loadError?: string | null;
};

export function HubMessageNew({
  mode,
  people,
  loadError = null,
}: HubMessageNewProps) {
  const [tab, setTab] = useState<"dm" | "group">("dm");
  const [dmState, dmAction, dmPending] = useActionState<
    MessageActionState,
    FormData
  >(openDmAction, {});
  const [groupState, groupAction, groupPending] = useActionState<
    MessageActionState,
    FormData
  >(createGroupAction, {});

  return (
    <div className="space-y-6 pb-20 sm:pb-0">
      <div className="text-sm">
        <Link
          href="/hub/messages"
          className="text-accent transition-opacity hover:opacity-80"
        >
          ← 대화 목록
        </Link>
      </div>

      <header className="space-y-2">
        <p className="text-sm font-medium tracking-wide text-accent">메시지</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          새 대화
        </h1>
        <p className="text-sm text-fg-muted">
          허브에 초대된 멤버와만 대화할 수 있습니다.
          {mode === "mock" ? " (미리보기 — 실제 전송은 로그인 후)" : null}
        </p>
      </header>

      {loadError ? (
        <p
          className="rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-red-400"
          role="alert"
        >
          {loadError}
        </p>
      ) : null}

      <div className="flex gap-2 border-b border-line pb-2">
        <button
          type="button"
          onClick={() => setTab("dm")}
          className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
            tab === "dm"
              ? "bg-accent-soft text-accent"
              : "text-fg-muted hover:text-fg"
          }`}
        >
          1:1 DM
        </button>
        <button
          type="button"
          onClick={() => setTab("group")}
          className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
            tab === "group"
              ? "bg-accent-soft text-accent"
              : "text-fg-muted hover:text-fg"
          }`}
        >
          그룹
        </button>
      </div>

      {people.length === 0 && !loadError ? (
        <p className="text-sm text-fg-muted">대화할 멤버가 없습니다.</p>
      ) : tab === "dm" ? (
        <form action={mode === "authenticated" ? dmAction : undefined} className="space-y-3">
          <p className="text-sm text-fg-muted">상대를 선택하세요.</p>
          <ul className="divide-y divide-line border-y border-line">
            {people.map((person) => (
              <li key={person.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-fg">
                    {person.displayName || person.email || "멤버"}
                  </p>
                  <p className="truncate text-xs text-fg-muted">
                    {HUB_ROLE_LABEL[person.role]}
                    {person.email ? ` · ${person.email}` : ""}
                  </p>
                </div>
                {mode === "authenticated" ? (
                  <button
                    type="submit"
                    name="otherId"
                    value={person.id}
                    disabled={dmPending}
                    className="min-h-10 rounded-md border border-line px-3 text-sm text-fg transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
                  >
                    열기
                  </button>
                ) : (
                  <Link
                    href={`/hub/messages/mock-dm-${person.id}`}
                    className="min-h-10 rounded-md border border-line px-3 py-2 text-sm text-fg transition-colors hover:border-accent hover:text-accent"
                  >
                    미리보기
                  </Link>
                )}
              </li>
            ))}
          </ul>
          {dmState.error ? (
            <p className="text-sm text-red-400" role="alert">
              {dmState.error}
            </p>
          ) : null}
        </form>
      ) : (
        <form
          action={mode === "authenticated" ? groupAction : undefined}
          onSubmit={
            mode === "mock"
              ? (e) => {
                  e.preventDefault();
                }
              : undefined
          }
          className="space-y-4"
        >
          <div className="space-y-2">
            <label htmlFor="group-title" className="text-sm text-fg-muted">
              그룹 이름
            </label>
            <input
              id="group-title"
              name="title"
              required
              maxLength={80}
              placeholder="예: 현장 A팀"
              className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2.5 text-sm text-fg outline-none focus:border-accent"
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm text-fg-muted">멤버 선택</legend>
            <ul className="max-h-72 space-y-2 overflow-y-auto rounded-md border border-line p-3">
              {people.map((person) => (
                <li key={person.id}>
                  <label className="flex cursor-pointer items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      name="memberIds"
                      value={person.id}
                      className="size-4 accent-[var(--accent)]"
                    />
                    <span className="min-w-0 truncate text-fg">
                      {person.displayName || person.email || "멤버"}
                      <span className="ml-2 text-xs text-fg-muted">
                        {HUB_ROLE_LABEL[person.role]}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <button
            type="submit"
            disabled={mode !== "authenticated" || groupPending}
            className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 text-sm font-medium text-bg transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {mode !== "authenticated"
              ? "로그인 후 그룹 만들기"
              : groupPending
                ? "만드는 중…"
                : "그룹 만들기"}
          </button>
          {groupState.error ? (
            <p className="text-sm text-red-400" role="alert">
              {groupState.error}
            </p>
          ) : null}
        </form>
      )}
    </div>
  );
}
