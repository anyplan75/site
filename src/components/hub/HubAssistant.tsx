"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import {
  AI_LANE_LABEL,
  AI_LANES,
  AI_TASK_LABEL,
  AI_TASKS,
  stripScheduleJsonBlock,
  type AiChatMessage,
  type AiLane,
  type AiProviderAvailability,
  type AiProviderId,
  type AiScheduleCandidate,
  type AiTask,
  type AiThreadSummary,
  type AiTurnRecord,
} from "@/lib/hub/ai-shared";
import {
  askHubAssistantAction,
  deleteAiThreadAction,
  registerAiScheduleAction,
  type AssistantFormState,
} from "@/app/hub/assistant/actions";
import {
  AudienceCheckboxes,
  type PickerMember,
  type PickerProject,
} from "@/components/hub/HubShareVisibility";

type HubAssistantProps = {
  configured: boolean;
  providers: AiProviderAvailability[];
  statusHint: string;
  turns: AiTurnRecord[];
  turnsError?: string | null;
  canSeeUsage: boolean;
  canRegisterSchedule: boolean;
  threads: AiThreadSummary[];
  threadsError?: string | null;
  activeThreadId: string | null;
  messages: AiChatMessage[];
  activeTask: AiTask;
  currentUserId?: string | null;
  scheduleMembers?: PickerMember[];
  scheduleProjects?: PickerProject[];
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

function ScheduleRegisterButtons({
  candidates,
  enabled,
  currentUserId,
  members,
  projects,
}: {
  candidates: AiScheduleCandidate[];
  enabled: boolean;
  currentUserId: string | null;
  members: PickerMember[];
  projects: PickerProject[];
}) {
  const [state, formAction, pending] = useActionState(
    registerAiScheduleAction,
    {},
  );
  const [profiles, setProfiles] = useState<Set<string>>(
    () => new Set(currentUserId ? [currentUserId] : []),
  );
  const [projectGroups, setProjectGroups] = useState<Set<string>>(
    () => new Set(),
  );
  const [linkedProjectId, setLinkedProjectId] = useState("");

  function toggle(set: Set<string>, id: string) {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  }

  if (!enabled || candidates.length === 0) return null;

  return (
    <div className="space-y-3 border-t border-line pt-4">
      <p className="text-sm text-fg">일정·업무로 바로 등록</p>
      <p className="text-xs text-fg-muted">
        아래 공개 대상·연결 프로젝트를 고른 뒤 「등록」하세요. 대상을 비우면
        본인만 저장됩니다.
      </p>
      <div className="space-y-3 rounded-md border border-line bg-bg-elevated/40 p-3">
        <AudienceCheckboxes
          members={members}
          projects={projects}
          selectedProfiles={profiles}
          selectedProjects={projectGroups}
          onToggleProfile={(id) => setProfiles((s) => toggle(s, id))}
          onToggleProject={(id) => setProjectGroups((s) => toggle(s, id))}
        />
        <label className="block space-y-1.5 text-sm text-fg">
          <span className="text-fg-muted">연결 프로젝트 (선택)</span>
          <select
            value={linkedProjectId}
            onChange={(e) => setLinkedProjectId(e.target.value)}
            className="w-full rounded-md border border-line bg-bg px-3 py-2 text-sm text-fg"
          >
            <option value="">연결 없음</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              setProfiles(new Set(currentUserId ? [currentUserId] : []))
            }
            className="rounded-md border border-line px-2.5 py-1 text-xs text-fg-muted transition-opacity hover:opacity-80"
          >
            본인만
          </button>
          <button
            type="button"
            onClick={() => {
              setProfiles(new Set());
              setProjectGroups(new Set());
            }}
            className="rounded-md border border-line px-2.5 py-1 text-xs text-fg-muted transition-opacity hover:opacity-80"
          >
            선택 해제
          </button>
        </div>
      </div>
      <ul className="space-y-2">
        {candidates.map((c, idx) => (
          <li
            key={`${c.title}-${idx}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-3 py-2 text-sm"
          >
            <div className="min-w-0">
              <p className="font-medium text-fg">{c.title}</p>
              <p className="text-xs text-fg-muted">
                {c.kind === "task" ? "업무" : "일정"}
                {c.whenLabel ? ` · ${c.whenLabel}` : ""}
                {c.place ? ` · ${c.place}` : ""}
              </p>
            </div>
            <form action={formAction}>
              <input type="hidden" name="title" value={c.title} />
              <input type="hidden" name="whenLabel" value={c.whenLabel} />
              <input type="hidden" name="place" value={c.place} />
              <input type="hidden" name="body" value={c.body} />
              <input type="hidden" name="kind" value={c.kind} />
              {linkedProjectId ? (
                <input type="hidden" name="projectId" value={linkedProjectId} />
              ) : null}
              {[...profiles].map((id) => (
                <input key={`p-${id}`} type="hidden" name="profileIds" value={id} />
              ))}
              {[...projectGroups].map((id) => (
                <input
                  key={`g-${id}`}
                  type="hidden"
                  name="projectGroupIds"
                  value={id}
                />
              ))}
              <button
                type="submit"
                disabled={pending}
                className="rounded-md border border-accent px-2.5 py-1 text-xs text-accent transition-opacity hover:opacity-80 disabled:opacity-50"
              >
                {pending ? "등록 중…" : "등록"}
              </button>
            </form>
          </li>
        ))}
      </ul>
      {state.error ? (
        <p className="text-sm text-red-400" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p className="text-sm text-accent">
          등록했습니다.{" "}
          <Link href="/hub/schedule" className="underline-offset-2 hover:underline">
            일정 보기
          </Link>
        </p>
      ) : null}
    </div>
  );
}

export function HubAssistant({
  configured,
  providers,
  statusHint,
  turns,
  turnsError = null,
  canSeeUsage,
  canRegisterSchedule,
  threads,
  threadsError = null,
  activeThreadId,
  messages,
  activeTask,
  currentUserId = null,
  scheduleMembers = [],
  scheduleProjects = [],
}: HubAssistantProps) {
  const router = useRouter();
  const [task, setTask] = useState<AiTask>(activeTask);
  const [lane, setLane] = useState<AiLane>("auto");
  const [preferredProvider, setPreferredProvider] = useState<"" | AiProviderId>(
    "",
  );
  const [message, setMessage] = useState("");
  const [threadId, setThreadId] = useState<string | null>(activeThreadId);
  const [syncedThreadId, setSyncedThreadId] = useState(activeThreadId);
  const [syncedTask, setSyncedTask] = useState(activeTask);
  const [state, formAction, pending] = useActionState<
    AssistantFormState,
    FormData
  >(askHubAssistantAction, { ok: false });

  const internalReady = providers.some((p) => p.id === "qwen" && p.configured);
  const externalProviders = providers.filter(
    (p) => p.lane === "external" && p.configured,
  );

  // props가 바뀌면 effect 없이 맞춤 (HubMessageThread와 동일 패턴)
  if (activeThreadId !== syncedThreadId) {
    setSyncedThreadId(activeThreadId);
    setThreadId(activeThreadId);
  }
  if (activeTask !== syncedTask) {
    setSyncedTask(activeTask);
    setTask(activeTask);
  }

  useEffect(() => {
    if (state.ok && state.threadId && state.threadId !== activeThreadId) {
      router.replace(`/hub/assistant?thread=${state.threadId}`);
    }
  }, [state.ok, state.threadId, activeThreadId, router]);

  const displayCandidates =
    state.scheduleCandidates && state.scheduleCandidates.length > 0
      ? state.scheduleCandidates
      : [];

  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-fg">대화 이력</h2>
          <Link
            href="/hub/assistant"
            className="text-xs text-accent transition-opacity hover:opacity-80"
            onClick={() => {
              setThreadId(null);
              setMessage("");
            }}
          >
            새 대화
          </Link>
        </div>
        {threadsError ? (
          <p className="text-xs text-red-400" role="alert">
            {threadsError}
          </p>
        ) : null}
        {threads.length === 0 && !threadsError ? (
          <p className="text-xs text-fg-muted">아직 저장된 대화가 없습니다.</p>
        ) : (
          <ul className="space-y-1">
            {threads.map((t) => {
              const active = t.id === (threadId || activeThreadId);
              return (
                <li key={t.id}>
                  <Link
                    href={`/hub/assistant?thread=${t.id}`}
                    className={`block rounded-md px-2 py-1.5 text-sm transition-colors ${
                      active
                        ? "bg-accent-soft text-accent"
                        : "text-fg-muted hover:text-fg"
                    }`}
                  >
                    <span className="line-clamp-2">{t.title}</span>
                    <span className="mt-0.5 block text-[10px] opacity-80">
                      {AI_TASK_LABEL[t.task]} · {formatWhen(t.updatedAt)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <div className="space-y-8">
        <header className="space-y-2">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
            AI 에이전트
          </h1>
          <p className="max-w-xl text-base text-fg-muted">
            anyplan.me 멤버 허브·(주)에니플랜 업무만 도와 줍니다. 필요하면 공지·일정·문서·프로젝트를
            도구로 더 찾아 답합니다. 일반 잡담·무관 주제는 거절합니다.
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

        {(messages.length > 0 || (state.ok && state.reply)) && (
          <section className="space-y-4 rounded-md border border-line p-4">
            {messages.map((m) => (
              <div key={m.id} className="space-y-1">
                <p className="text-xs text-fg-muted">
                  {m.role === "user" ? "나" : "AI"}
                  {m.role === "assistant" && m.provider
                    ? ` · ${m.provider}`
                    : ""}
                </p>
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-fg">
                  {m.role === "assistant"
                    ? stripScheduleJsonBlock(m.content)
                    : m.content}
                </div>
              </div>
            ))}
            {state.ok && state.reply && !messages.some((m) => m.content === state.reply) ? (
              <div className="space-y-1 border-t border-line pt-4">
                <p className="text-xs text-fg-muted">
                  AI
                  {state.provider ? ` · ${state.provider}` : ""}
                  {state.model ? ` / ${state.model}` : ""}
                  {state.toolSteps != null && state.toolSteps > 0
                    ? ` · 도구 ${state.toolSteps}회`
                    : ""}
                </p>
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-fg">
                  {stripScheduleJsonBlock(state.reply)}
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
                <ScheduleRegisterButtons
                  candidates={displayCandidates}
                  enabled={canRegisterSchedule}
                  currentUserId={currentUserId}
                  members={scheduleMembers}
                  projects={scheduleProjects}
                />
              </div>
            ) : null}
            {state.ok && state.reply && messages.some((m) => m.content === state.reply) ? (
              <ScheduleRegisterButtons
                candidates={displayCandidates}
                enabled={canRegisterSchedule}
                currentUserId={currentUserId}
                members={scheduleMembers}
                projects={scheduleProjects}
              />
            ) : null}
          </section>
        )}

        <form action={formAction} className="space-y-4">
          {threadId ? (
            <input type="hidden" name="threadId" value={threadId} />
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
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
              <label htmlFor="ai-lane" className="block text-sm text-fg">
                에이전트
              </label>
              <select
                id="ai-lane"
                name="lane"
                value={lane}
                onChange={(e) => {
                  const next = e.target.value as AiLane;
                  setLane(next);
                  if (next === "internal") setPreferredProvider("qwen");
                  if (next === "external" && preferredProvider === "qwen") {
                    setPreferredProvider("");
                  }
                }}
                className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
              >
                {AI_LANES.map((l) => (
                  <option
                    key={l}
                    value={l}
                    disabled={
                      (l === "internal" && !internalReady) ||
                      (l === "external" && externalProviders.length === 0)
                    }
                  >
                    {AI_LANE_LABEL[l]}
                    {l === "internal" && !internalReady ? " (미설정)" : ""}
                    {l === "external" && externalProviders.length === 0
                      ? " (미설정)"
                      : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {lane !== "internal" ? (
            <div className="space-y-2">
              <label htmlFor="ai-provider" className="block text-sm text-fg">
                외부 모델 선호 (선택)
              </label>
              <select
                id="ai-provider"
                name="preferredProvider"
                value={preferredProvider}
                onChange={(e) =>
                  setPreferredProvider(
                    e.target.value as "" | AiProviderId,
                  )
                }
                className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
              >
                <option value="">업무 기본 순서</option>
                {externalProviders.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <input type="hidden" name="preferredProvider" value="qwen" />
          )}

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
              placeholder="예: 파트너에게 보낼 현장 안내 공지 초안 (회사·허브 업무만)"
              disabled={!configured || pending}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={!configured || pending}
              className="rounded-md border border-accent bg-accent/10 px-4 py-2 text-sm text-accent transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "작성 중…" : "요청하기"}
            </button>
          </div>
        </form>

        {activeThreadId ? (
          <form action={deleteAiThreadAction}>
            <input type="hidden" name="threadId" value={activeThreadId} />
            <button
              type="submit"
              className="text-sm text-fg-muted transition-opacity hover:opacity-80"
              onClick={(e) => {
                if (!window.confirm("이 대화를 삭제할까요?")) {
                  e.preventDefault();
                }
              }}
            >
              대화 삭제
            </button>
          </form>
        ) : null}

        {state.error ? (
          <p className="text-sm text-red-400" role="alert">
            {state.error}
          </p>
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
    </div>
  );
}
