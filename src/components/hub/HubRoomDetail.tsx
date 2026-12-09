"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  addRoomNoteAction,
  deleteRoomNoteAction,
  type RoomActionState,
} from "@/app/hub/projects/room-actions";

export type RoomNoteView = {
  id: string;
  body: string;
  isDecision: boolean;
  authorName: string | null;
  createdAt: string;
  canEdit: boolean;
};

type HubRoomDetailProps = {
  mode: "mock" | "authenticated";
  projectId: string;
  projectName: string;
  roomId: string;
  roomTitle: string;
  roomSummary: string;
  notes: RoomNoteView[];
  canWrite: boolean;
  loadError?: string | null;
};

function formatWhen(value: string) {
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

export function HubRoomDetail({
  mode,
  projectId,
  projectName,
  roomId,
  roomTitle,
  roomSummary,
  notes: initialNotes,
  canWrite,
  loadError = null,
}: HubRoomDetailProps) {
  const [notes, setNotes] = useState(initialNotes);
  const display = mode === "mock" ? notes : initialNotes;

  const [addState, addAction, addPending] = useActionState<
    RoomActionState,
    FormData
  >(addRoomNoteAction, {});
  const [delState, delAction, delPending] = useActionState<
    RoomActionState,
    FormData
  >(deleteRoomNoteAction, {});
  const [mockMsg, setMockMsg] = useState<string | null>(null);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-3 text-sm">
        <Link
          href={`/hub/projects/${projectId}/rooms`}
          className="text-accent transition-opacity hover:opacity-80"
        >
          ← 회의실 목록
        </Link>
        <Link
          href={`/hub/projects/${projectId}`}
          className="text-fg-muted transition-colors hover:text-fg"
        >
          {projectName}
        </Link>
      </div>

      <header className="space-y-3">
        <p className="text-sm font-medium tracking-wide text-accent">회의실</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
          {roomTitle}
        </h1>
        {roomSummary ? (
          <p className="max-w-2xl text-base leading-relaxed text-fg-muted">
            {roomSummary}
          </p>
        ) : null}
      </header>

      {loadError ? (
        <p className="rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-red-400">
          {loadError}
        </p>
      ) : null}

      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-fg">논의·기록</h2>
        {display.length === 0 ? (
          <p className="text-sm text-fg-muted">아직 기록이 없습니다.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {display.map((note) => (
              <li key={note.id} className="space-y-2 py-4">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  {note.isDecision ? (
                    <span className="text-xs font-medium text-accent">결정</span>
                  ) : (
                    <span className="text-xs text-fg-muted">논의</span>
                  )}
                  <span className="text-xs text-fg-muted">
                    {note.authorName || "이름 없음"}
                  </span>
                  <time className="text-xs text-fg-muted">
                    {formatWhen(note.createdAt)}
                  </time>
                </div>
                <p className="max-w-2xl whitespace-pre-wrap text-sm leading-relaxed text-fg">
                  {note.body}
                </p>
                {note.canEdit ? (
                  mode === "mock" ? (
                    <button
                      type="button"
                      className="text-sm text-fg-muted hover:text-fg"
                      onClick={() =>
                        setNotes((prev) => prev.filter((n) => n.id !== note.id))
                      }
                    >
                      삭제
                    </button>
                  ) : (
                    <form action={delAction}>
                      <input type="hidden" name="projectId" value={projectId} />
                      <input type="hidden" name="roomId" value={roomId} />
                      <input type="hidden" name="noteId" value={note.id} />
                      <button
                        type="submit"
                        disabled={delPending}
                        className="text-sm text-fg-muted hover:text-fg disabled:opacity-50"
                      >
                        {delPending ? "삭제 중…" : "삭제"}
                      </button>
                    </form>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {delState.error ? (
          <p className="text-sm text-red-400" role="alert">
            {delState.error}
          </p>
        ) : null}
      </section>

      {canWrite ? (
        mode === "mock" ? (
          <form
            className="space-y-4 border-t border-line pt-6"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const body = String(fd.get("body") ?? "").trim();
              if (!body) {
                setMockMsg("내용을 입력해 주세요.");
                return;
              }
              setNotes((prev) => [
                ...prev,
                {
                  id: `mock-note-${Date.now()}`,
                  body,
                  isDecision: String(fd.get("isDecision") ?? "") === "on",
                  authorName: "나 (미리보기)",
                  createdAt: new Date().toISOString(),
                  canEdit: true,
                },
              ]);
              setMockMsg("미리보기에만 추가되었습니다.");
              e.currentTarget.reset();
            }}
          >
            <h2 className="font-display text-lg font-semibold text-fg">
              기록 남기기
            </h2>
            <NoteFields />
            <button
              type="submit"
              className="rounded-md border border-accent bg-accent-soft px-4 py-2 text-sm text-accent"
            >
              남기기 (미리보기)
            </button>
            {mockMsg ? (
              <p className="text-sm text-fg-muted" role="status">
                {mockMsg}
              </p>
            ) : null}
          </form>
        ) : (
          <form
            action={addAction}
            className="space-y-4 border-t border-line pt-6"
          >
            <h2 className="font-display text-lg font-semibold text-fg">
              기록 남기기
            </h2>
            <input type="hidden" name="projectId" value={projectId} />
            <input type="hidden" name="roomId" value={roomId} />
            <NoteFields />
            <button
              type="submit"
              disabled={addPending}
              className="rounded-md border border-accent bg-accent-soft px-4 py-2 text-sm text-accent disabled:opacity-50"
            >
              {addPending ? "저장 중…" : "남기기"}
            </button>
            {addState.error ? (
              <p className="text-sm text-red-400" role="alert">
                {addState.error}
              </p>
            ) : null}
            {addState.ok ? (
              <p className="text-sm text-accent" role="status">
                기록을 남겼습니다.
              </p>
            ) : null}
          </form>
        )
      ) : (
        <p className="text-sm text-fg-muted">
          이 프로젝트 소속이어야 기록을 남길 수 있습니다.
        </p>
      )}
    </div>
  );
}

function NoteFields() {
  return (
    <div className="space-y-3">
      <label className="block space-y-1.5">
        <span className="text-sm text-fg-muted">내용</span>
        <textarea
          name="body"
          required
          maxLength={8000}
          className="min-h-28 w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          placeholder="논의 내용 또는 결정 사항"
        />
      </label>
      <label className="flex items-center gap-2 text-sm text-fg">
        <input type="checkbox" name="isDecision" className="rounded" />
        결정 사항으로 표시
      </label>
    </div>
  );
}
