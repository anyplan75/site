"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  AI_TASK_LABEL,
  AI_TASKS,
  type AiTask,
  type AiTurnRecord,
} from "@/lib/hub/ai-shared";
import type { AiProviderAvailability } from "@/lib/hub/ai-shared";
import {
  askHubAssistantAction,
  type AssistantFormState,
} from "@/app/hub/assistant/actions";

type HubAssistantProps = {
  configured: boolean;
  providers: AiProviderAvailability[];
  statusHint: string;
  turns: AiTurnRecord[];
  turnsError?: string | null;
  canSeeUsage: boolean;
};

const QUICK: { task: AiTask; prompt: string; label: string }[] = [
  {
    task: "draft_notice",
    label: "공지 초안",
    prompt:
      "이번 주 현장 준비 일정을 멤버에게 알리는 짧은 공지 초안을 작성해 주세요.",
  },
  {
    task: "schedule",
    label: "일정 제안",
    prompt:
      "앞으로 7일 안에 점검하면 좋은 일정·업무 후보를 3개 제안해 주세요.",
  },
  {
    task: "summary",
    label: "진행 요약",
    prompt: "지금 허브에 보이는 자료를 바탕으로 진행 상황을 요약해 주세요.",
  },
];

function formatWhen(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function HubAssistant({
  configured,
  providers,
  statusHint,
  turns,
  turnsError = null,
  canSeeUsage,
}: HubAssistantProps) {
  const [task, setTask] = useState<AiTask>("chat");
  const [message, setMessage] = useState("");
  const [state, formAction, pending] = useActionState<
    AssistantFormState,
    FormData
  >(askHubAssistantAction, { ok: false });

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          AI 비서
        </h1>
        <p className="max-w-xl text-base text-fg-muted">
          공지 초안·일정 제안·진행 요약을 도와 줍니다. 열람 가능한 허브
          자료만 참고합니다.
        </p>
        <p className="text-xs text-fg-muted">
          {statusHint}
          {providers.some((p) => p.configured) ? (
            <>
              {" "}
              사용 가능:{" "}
              {providers
                .filter((p) => p.configured)
                .map((p) => p.label)
                .join(", ")}
            </>
          ) : null}
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {QUICK.map((q) => (
          <button
            key={q.task}
            type="button"
            className="rounded-md border border-line px-3 py-1.5 text-sm text-fg transition-opacity hover:opacity-80"
            onClick={() => {
              setTask(q.task);
              setMessage(q.prompt);
            }}
          >
            {q.label}
          </button>
        ))}
      </div>

      <form action={formAction} className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="ai-task" className="block text-sm text-fg">
            작업
          </label>
          <select
            id="ai-task"
            name="task"
            value={task}
            onChange={(e) => setTask(e.target.value as AiTask)}
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          >
            {AI_TASKS.map((t) => (
              <option key={t} value={t}>
                {AI_TASK_LABEL[t]}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="ai-message" className="block text-sm text-fg">
            요청
          </label>
          <textarea
            id="ai-message"
            name="message"
            required
            rows={5}
            maxLength={4000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm leading-relaxed text-fg outline-none focus:border-accent"
            placeholder="예: 파트너에게 보낼 현장 안내 공지 초안을 적어 주세요."
            disabled={!configured || pending}
          />
        </div>

        <button
          type="submit"
          disabled={!configured || pending}
          className="rounded-md border border-accent bg-accent/10 px-4 py-2 text-sm text-accent transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "작성 중…" : "요청하기"}
        </button>
      </form>

      {state.error ? (
        <p className="text-sm text-red-400" role="alert">
          {state.error}
        </p>
      ) : null}

      {state.ok && state.reply ? (
        <section className="space-y-3 border-t border-line pt-6">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-fg-muted">
            <span>응답</span>
            {state.provider ? <span>{state.provider}</span> : null}
            {state.model ? <span>{state.model}</span> : null}
          </div>
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-fg">
            {state.reply}
          </div>
          {state.noticeDraftHref ? (
            <p>
              <Link
                href={state.noticeDraftHref}
                className="text-sm text-accent transition-opacity hover:opacity-80"
              >
                이 초안으로 공지 작성 열기 →
              </Link>
            </p>
          ) : null}
        </section>
      ) : null}

      {canSeeUsage ? (
        <section className="space-y-3 border-t border-line pt-6">
          <h2 className="text-lg font-medium text-fg">최근 사용량</h2>
          {turnsError ? (
            <p className="text-sm text-red-400" role="alert">
              {turnsError}
            </p>
          ) : null}
          {turns.length === 0 && !turnsError ? (
            <p className="text-sm text-fg-muted">아직 기록이 없습니다.</p>
          ) : (
            <ul className="divide-y divide-line border-y border-line text-sm">
              {turns.map((t) => (
                <li
                  key={t.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 py-3"
                >
                  <div>
                    <span className="text-fg">{AI_TASK_LABEL[t.task]}</span>
                    <span className="mx-2 text-line">·</span>
                    <span className="text-fg-muted">
                      {t.ok ? `${t.provider}/${t.model || "-"}` : "실패"}
                    </span>
                    {t.inputTokens != null || t.outputTokens != null ? (
                      <span className="ml-2 text-xs text-fg-muted">
                        tok {t.inputTokens ?? "-"}/{t.outputTokens ?? "-"}
                      </span>
                    ) : null}
                    {!t.ok && t.error ? (
                      <p className="mt-1 text-xs text-red-400">{t.error}</p>
                    ) : null}
                  </div>
                  <time
                    className="text-xs text-fg-muted"
                    dateTime={t.createdAt}
                  >
                    {formatWhen(t.createdAt)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
