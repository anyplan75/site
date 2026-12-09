"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  createSimSpaceAction,
  deleteSimSpaceAction,
  type SimActionState,
} from "@/app/hub/projects/sim-actions";
import { canEditProject } from "@/lib/hub/roles";

export type SimSpaceListItem = {
  id: string;
  title: string;
  summary: string;
  widthCells: number;
  depthCells: number;
  placementCount: number;
  updatedAt: string;
};

type Props = {
  mode: "mock" | "authenticated";
  projectId: string;
  projectName: string;
  spaces: SimSpaceListItem[];
  canWrite: boolean;
  loadError?: string | null;
};

function formatUpdated(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function HubSimSpaces({
  mode,
  projectId,
  projectName,
  spaces: initial,
  canWrite,
  loadError = null,
}: Props) {
  const { role } = useHubRole();
  const canDelete = canEditProject(role);
  const [spaces, setSpaces] = useState(initial);
  const display = mode === "mock" ? spaces : initial;

  const [createState, createAction, createPending] = useActionState<
    SimActionState,
    FormData
  >(createSimSpaceAction, {});
  const [deleteState, deleteAction, deletePending] = useActionState<
    SimActionState,
    FormData
  >(deleteSimSpaceAction, {});
  const [mockMsg, setMockMsg] = useState<string | null>(null);

  return (
    <div className="space-y-8">
      <div>
        <Link
          href={`/hub/projects/${projectId}`}
          className="text-sm text-accent transition-opacity hover:opacity-80"
        >
          ← {projectName}
        </Link>
      </div>

      <header className="space-y-3">
        <p className="text-sm font-medium tracking-wide text-accent">에니플랜</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
          무대·장비 시뮬레이션
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-fg-muted">
          공간을 만들고 장비를 배치하면, 설치 기기 목록과 부수 장비가 자동으로
          채워집니다.
        </p>
      </header>

      {loadError ? (
        <p className="rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-red-400">
          {loadError}
        </p>
      ) : null}

      {display.length === 0 ? (
        <p className="text-sm text-fg-muted">
          아직 시뮬 공간이 없습니다.
          {canWrite ? " 아래에서 공간을 만들어 보세요." : null}
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {display.map((s) => (
            <li
              key={s.id}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <Link
                  href={`/hub/projects/${projectId}/sim/${s.id}`}
                  className="font-display text-lg font-semibold text-fg hover:text-accent"
                >
                  {s.title}
                </Link>
                {s.summary ? (
                  <p className="text-sm text-fg-muted">{s.summary}</p>
                ) : null}
                <p className="text-xs text-fg-muted">
                  격자 {s.widthCells}×{s.depthCells}
                  <span className="mx-1.5 text-line">·</span>
                  배치 {s.placementCount}개
                  <span className="mx-1.5 text-line">·</span>
                  {formatUpdated(s.updatedAt)}
                </p>
              </div>
              {canDelete ? (
                mode === "mock" ? (
                  <button
                    type="button"
                    className="text-sm text-fg-muted hover:text-fg"
                    onClick={() =>
                      setSpaces((prev) => prev.filter((x) => x.id !== s.id))
                    }
                  >
                    삭제
                  </button>
                ) : (
                  <form action={deleteAction}>
                    <input type="hidden" name="projectId" value={projectId} />
                    <input type="hidden" name="spaceId" value={s.id} />
                    <button
                      type="submit"
                      disabled={deletePending}
                      className="text-sm text-fg-muted hover:text-fg disabled:opacity-50"
                    >
                      {deletePending ? "삭제 중…" : "삭제"}
                    </button>
                  </form>
                )
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {deleteState.error ? (
        <p className="text-sm text-red-400" role="alert">
          {deleteState.error}
        </p>
      ) : null}

      {canWrite ? (
        mode === "mock" ? (
          <form
            className="space-y-4 border-t border-line pt-6"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const title = String(fd.get("title") ?? "").trim();
              if (!title) {
                setMockMsg("공간 이름을 입력해 주세요.");
                return;
              }
              setSpaces((prev) => [
                {
                  id: `mock-sim-${Date.now()}`,
                  title,
                  summary: String(fd.get("summary") ?? "").trim(),
                  widthCells: Number(fd.get("widthCells") ?? 24),
                  depthCells: Number(fd.get("depthCells") ?? 16),
                  placementCount: 0,
                  updatedAt: new Date().toISOString(),
                },
                ...prev,
              ]);
              setMockMsg("미리보기에만 추가되었습니다.");
              e.currentTarget.reset();
            }}
          >
            <h2 className="font-display text-lg font-semibold text-fg">
              새 공간
            </h2>
            <SpaceFields />
            <button
              type="submit"
              className="rounded-md border border-accent bg-accent-soft px-4 py-2 text-sm text-accent"
            >
              만들기 (미리보기)
            </button>
            {mockMsg ? (
              <p className="text-sm text-fg-muted" role="status">
                {mockMsg}
              </p>
            ) : null}
          </form>
        ) : (
          <form
            action={createAction}
            className="space-y-4 border-t border-line pt-6"
          >
            <h2 className="font-display text-lg font-semibold text-fg">
              새 공간
            </h2>
            <input type="hidden" name="projectId" value={projectId} />
            <SpaceFields />
            <button
              type="submit"
              disabled={createPending}
              className="rounded-md border border-accent bg-accent-soft px-4 py-2 text-sm text-accent disabled:opacity-50"
            >
              {createPending ? "만드는 중…" : "만들기"}
            </button>
            {createState.error ? (
              <p className="text-sm text-red-400" role="alert">
                {createState.error}
              </p>
            ) : null}
            {createState.ok && createState.id ? (
              <p className="text-sm text-accent" role="status">
                공간을 만들었습니다.{" "}
                <Link
                  href={`/hub/projects/${projectId}/sim/${createState.id}`}
                  className="underline underline-offset-2"
                >
                  배치하러 가기
                </Link>
              </p>
            ) : null}
          </form>
        )
      ) : (
        <p className="text-sm text-fg-muted">
          이 프로젝트 소속이어야 공간을 만들 수 있습니다.
        </p>
      )}
    </div>
  );
}

function SpaceFields() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block space-y-1.5 sm:col-span-2">
        <span className="text-sm text-fg-muted">이름</span>
        <input
          name="title"
          required
          maxLength={120}
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          placeholder="예: 메인 홀 무대"
        />
      </label>
      <label className="block space-y-1.5 sm:col-span-2">
        <span className="text-sm text-fg-muted">요약</span>
        <input
          name="summary"
          maxLength={500}
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          placeholder="공간 용도"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm text-fg-muted">가로 칸</span>
        <input
          name="widthCells"
          type="number"
          min={8}
          max={80}
          defaultValue={24}
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm text-fg-muted">세로 칸</span>
        <input
          name="depthCells"
          type="number"
          min={8}
          max={60}
          defaultValue={16}
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
        />
      </label>
    </div>
  );
}
