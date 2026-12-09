"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  createProjectRoomAction,
  deleteProjectRoomAction,
  type RoomActionState,
} from "@/app/hub/projects/room-actions";
import { canEditProject } from "@/lib/hub/roles";

export type RoomListItem = {
  id: string;
  title: string;
  summary: string;
  noteCount: number;
  updatedAt: string;
};

type HubProjectRoomsProps = {
  mode: "mock" | "authenticated";
  projectId: string;
  projectName: string;
  rooms: RoomListItem[];
  canWrite: boolean;
  loadError?: string | null;
};

function formatUpdated(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function HubProjectRooms({
  mode,
  projectId,
  projectName,
  rooms: initialRooms,
  canWrite,
  loadError = null,
}: HubProjectRoomsProps) {
  const { role } = useHubRole();
  const canDelete = canEditProject(role);
  const [rooms, setRooms] = useState(initialRooms);
  const display = mode === "mock" ? rooms : initialRooms;

  const [createState, createAction, createPending] = useActionState<
    RoomActionState,
    FormData
  >(createProjectRoomAction, {});
  const [deleteState, deleteAction, deletePending] = useActionState<
    RoomActionState,
    FormData
  >(deleteProjectRoomAction, {});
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
          회의실
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-fg-muted">
          프로젝트 논의와 결정 사항을 방 단위로 남깁니다. 소속 멤버와
          관리자·임원이 참여할 수 있습니다.
        </p>
        {mode === "mock" ? (
          <p className="text-sm text-fg-muted">
            mock 미리보기입니다. SQL·Auth 연결 후 실제 기록이 저장됩니다.
          </p>
        ) : null}
      </header>

      {loadError ? (
        <p className="rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-red-400">
          {loadError}
        </p>
      ) : null}

      {display.length === 0 ? (
        <p className="text-sm text-fg-muted">
          아직 회의실이 없습니다.
          {canWrite ? " 아래에서 새 방을 만들어 보세요." : null}
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {display.map((room) => (
            <li
              key={room.id}
              className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <Link
                  href={`/hub/projects/${projectId}/rooms/${room.id}`}
                  className="font-display text-lg font-semibold text-fg transition-colors hover:text-accent"
                >
                  {room.title}
                </Link>
                {room.summary ? (
                  <p className="max-w-2xl text-sm text-fg-muted">
                    {room.summary}
                  </p>
                ) : null}
                <p className="text-xs text-fg-muted">
                  기록 {room.noteCount}개
                  <span className="mx-1.5 text-line">·</span>
                  갱신 {formatUpdated(room.updatedAt)}
                </p>
              </div>
              {canDelete ? (
                mode === "mock" ? (
                  <button
                    type="button"
                    className="text-sm text-fg-muted transition-colors hover:text-fg"
                    onClick={() =>
                      setRooms((prev) => prev.filter((r) => r.id !== room.id))
                    }
                  >
                    삭제
                  </button>
                ) : (
                  <form action={deleteAction}>
                    <input type="hidden" name="projectId" value={projectId} />
                    <input type="hidden" name="roomId" value={room.id} />
                    <button
                      type="submit"
                      disabled={deletePending}
                      className="text-sm text-fg-muted transition-colors hover:text-fg disabled:opacity-50"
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
                setMockMsg("방 이름을 입력해 주세요.");
                return;
              }
              setRooms((prev) => [
                {
                  id: `mock-room-${Date.now()}`,
                  title,
                  summary: String(fd.get("summary") ?? "").trim(),
                  noteCount: 0,
                  updatedAt: new Date().toISOString(),
                },
                ...prev,
              ]);
              setMockMsg("미리보기에만 추가되었습니다.");
              e.currentTarget.reset();
            }}
          >
            <h2 className="font-display text-lg font-semibold text-fg">
              새 회의실
            </h2>
            <RoomFields />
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
              새 회의실
            </h2>
            <input type="hidden" name="projectId" value={projectId} />
            <RoomFields />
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
            {createState.ok ? (
              <p className="text-sm text-accent" role="status">
                회의실을 만들었습니다.{" "}
                {createState.id ? (
                  <Link
                    href={`/hub/projects/${projectId}/rooms/${createState.id}`}
                    className="underline underline-offset-2"
                  >
                    바로 열기
                  </Link>
                ) : null}
              </p>
            ) : null}
          </form>
        )
      ) : (
        <p className="text-sm text-fg-muted">
          이 프로젝트 소속이 아니면 회의실을 만들 수 없습니다.
        </p>
      )}
    </div>
  );
}

function RoomFields() {
  return (
    <div className="grid gap-3">
      <label className="block space-y-1.5">
        <span className="text-sm text-fg-muted">방 이름</span>
        <input
          name="title"
          required
          maxLength={120}
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          placeholder="예: 무대 큐시트 조율"
        />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm text-fg-muted">요약</span>
        <textarea
          name="summary"
          maxLength={2000}
          className="min-h-20 w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          placeholder="이 방에서 다룰 주제"
        />
      </label>
    </div>
  );
}
