"use client";

import Link from "next/link";
import { useActionState, useDeferredValue, useState } from "react";
import {
  HubListSearch,
  matchesHubSearch,
} from "@/components/hub/HubListSearch";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  createHubProjectAction,
  type ProjectActionState,
} from "@/app/hub/projects/actions";
import { canCreateProject, HUB_ROLE_LABEL } from "@/lib/hub/roles";
import {
  HUB_PROJECT_STATUS_LABEL,
  HUB_PROJECT_STATUSES,
  type HubProjectStatus,
} from "@/lib/hub/project-meta";

export type ProjectListItem = {
  id: string;
  name: string;
  summary: string;
  status: HubProjectStatus;
  memberCount: number;
  updatedAt: string;
};

type HubProjectsProps = {
  mode: "mock" | "authenticated";
  initialProjects: ProjectListItem[];
  loadError?: string | null;
};

function formatUpdatedAt(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function CreateProjectForm({
  mode,
  onMockCreate,
}: {
  mode: "mock" | "authenticated";
  onMockCreate: (item: ProjectListItem) => void;
}) {
  const [state, formAction, pending] = useActionState<
    ProjectActionState,
    FormData
  >(createHubProjectAction, {});
  const [mockName, setMockName] = useState("");
  const [mockSummary, setMockSummary] = useState("");
  const [mockStatus, setMockStatus] = useState<HubProjectStatus>("active");
  const [mockMessage, setMockMessage] = useState<string | null>(null);

  if (mode === "mock") {
    return (
      <form
        className="space-y-4 border-t border-line pt-6"
        onSubmit={(e) => {
          e.preventDefault();
          const name = mockName.trim();
          if (!name) {
            setMockMessage("프로젝트 이름을 입력해 주세요.");
            return;
          }
          onMockCreate({
            id: `mock-new-${Date.now()}`,
            name,
            summary: mockSummary.trim(),
            status: mockStatus,
            memberCount: 0,
            updatedAt: new Date().toISOString(),
          });
          setMockName("");
          setMockSummary("");
          setMockStatus("active");
          setMockMessage("미리보기에만 추가되었습니다. (새로고침 시 사라짐)");
        }}
      >
        <h2 className="font-display text-lg font-semibold text-fg">
          새 프로젝트
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-sm text-fg-muted">이름</span>
            <input
              value={mockName}
              onChange={(e) => setMockName(e.target.value)}
              className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
              placeholder="예: 봄 페스티벌 메인 무대"
              maxLength={120}
              required
            />
          </label>
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-sm text-fg-muted">요약</span>
            <textarea
              value={mockSummary}
              onChange={(e) => setMockSummary(e.target.value)}
              className="min-h-20 w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
              placeholder="한두 문장으로 무엇을 하는 프로젝트인지"
              maxLength={2000}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm text-fg-muted">상태</span>
            <select
              value={mockStatus}
              onChange={(e) =>
                setMockStatus(e.target.value as HubProjectStatus)
              }
              className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
            >
              {HUB_PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {HUB_PROJECT_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          type="submit"
          className="rounded-md border border-accent bg-accent-soft px-4 py-2 text-sm text-accent transition-opacity hover:opacity-90"
        >
          만들기 (미리보기)
        </button>
        {mockMessage ? (
          <p className="text-sm text-fg-muted" role="status">
            {mockMessage}
          </p>
        ) : null}
      </form>
    );
  }

  return (
    <form action={formAction} className="space-y-4 border-t border-line pt-6">
      <h2 className="font-display text-lg font-semibold text-fg">
        새 프로젝트
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-sm text-fg-muted">이름</span>
          <input
            name="name"
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
            placeholder="예: 봄 페스티벌 메인 무대"
            maxLength={120}
            required
          />
        </label>
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-sm text-fg-muted">요약</span>
          <textarea
            name="summary"
            className="min-h-20 w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
            placeholder="한두 문장으로 무엇을 하는 프로젝트인지"
            maxLength={2000}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-fg-muted">상태</span>
          <select
            name="status"
            defaultValue="active"
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          >
            {HUB_PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {HUB_PROJECT_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-accent bg-accent-soft px-4 py-2 text-sm text-accent transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "만드는 중…" : "만들기"}
      </button>
      {state.error ? (
        <p className="text-sm text-red-400" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p className="text-sm text-accent" role="status">
          프로젝트를 만들었습니다.{" "}
          {state.id ? (
            <Link
              href={`/hub/projects/${state.id}`}
              className="underline underline-offset-2"
            >
              상세·멤버 배정으로
            </Link>
          ) : null}
        </p>
      ) : null}
    </form>
  );
}

export function HubProjects({
  mode,
  initialProjects,
  loadError = null,
}: HubProjectsProps) {
  const { role } = useHubRole();
  const canCreate = canCreateProject(role);
  const [mockProjects, setMockProjects] =
    useState<ProjectListItem[]>(initialProjects);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const projects = mode === "mock" ? mockProjects : initialProjects;
  const filtered = projects.filter((p) =>
    matchesHubSearch(
      deferredQuery,
      p.name,
      p.summary,
      HUB_PROJECT_STATUS_LABEL[p.status],
    ),
  );

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <p className="text-sm font-medium tracking-wide text-accent">에니플랜</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
          프로젝트
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-fg-muted">
          현장·영상 작업을 프로젝트 단위로 모아 둡니다. 한 사람이 여러
          프로젝트에 소속될 수 있습니다.
        </p>
        {mode === "mock" ? (
          <p className="max-w-xl text-sm leading-relaxed text-fg-muted">
            mock 미리보기입니다. 생성·수정은 이 화면에만 잠시 반영됩니다.
          </p>
        ) : (
          <p className="max-w-xl text-sm leading-relaxed text-fg-muted">
            생성은 관리자, 수정·멤버 배정은 관리자·임원입니다. 사원·파트너는
            본인이 속한 프로젝트만 봅니다.
          </p>
        )}
      </header>

      {projects.length > 0 ? (
        <HubListSearch
          value={query}
          onChange={setQuery}
          placeholder="이름·요약·상태 검색"
          label="프로젝트 검색"
          resultCount={filtered.length}
          totalCount={projects.length}
        />
      ) : null}

      {loadError ? (
        <p className="rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-red-400">
          {loadError}
        </p>
      ) : null}

      {projects.length === 0 ? (
        <p className="text-sm text-fg-muted">
          표시할 프로젝트가 없습니다.
          {canCreate ? " 아래에서 새 프로젝트를 만들어 보세요." : null}
        </p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-fg-muted">검색 결과가 없습니다.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {filtered.map((p) => (
            <li key={p.id} className="py-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <Link
                    href={`/hub/projects/${p.id}`}
                    className="font-display text-lg font-semibold text-fg transition-colors hover:text-accent"
                  >
                    {p.name}
                  </Link>
                  {p.summary ? (
                    <p className="max-w-2xl text-sm leading-relaxed text-fg-muted">
                      {p.summary}
                    </p>
                  ) : null}
                </div>
                <div className="shrink-0 text-sm text-fg-muted sm:text-right">
                  <p>{HUB_PROJECT_STATUS_LABEL[p.status]}</p>
                  <p className="mt-0.5">멤버 {p.memberCount}명</p>
                  <p className="mt-0.5 text-xs">
                    갱신 {formatUpdatedAt(p.updatedAt)}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {canCreate ? (
        <CreateProjectForm
          mode={mode}
          onMockCreate={(item) =>
            setMockProjects((prev) => [item, ...prev])
          }
        />
      ) : (
        <p className="text-sm text-fg-muted">
          새 프로젝트는 관리자({HUB_ROLE_LABEL.admin})만 만들 수 있습니다.
          현재 역할: {HUB_ROLE_LABEL[role]}.
        </p>
      )}
    </div>
  );
}
