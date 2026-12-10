"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  NOTICE_AUDIENCE_LABEL,
  NOTICE_AUDIENCES,
  type HubNoticeRecord,
  type NoticeAudience,
} from "@/lib/hub/notice-shared";
import {
  createHubNoticeAction,
  updateHubNoticeAction,
  type NoticeFormState,
} from "@/app/hub/notices/actions";

type HubNoticeFormProps =
  | {
      mode: "create";
      draftTitle?: string;
      draftBody?: string;
      draftAudience?: NoticeAudience | null;
    }
  | { mode: "edit"; notice: HubNoticeRecord };

function toDateInputValue(isoOrDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate;
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function HubNoticeForm(props: HubNoticeFormProps) {
  const isEdit = props.mode === "edit";
  const action = isEdit ? updateHubNoticeAction : createHubNoticeAction;
  const [state, formAction, pending] = useActionState<
    NoticeFormState,
    FormData
  >(action, {});

  const notice = isEdit ? props.notice : null;
  const draftTitle =
    !isEdit && props.mode === "create" ? (props.draftTitle ?? "") : "";
  const draftBody =
    !isEdit && props.mode === "create" ? (props.draftBody ?? "") : "";
  const draftAudience =
    !isEdit && props.mode === "create" ? (props.draftAudience ?? null) : null;
  const defaultAudience: NoticeAudience =
    notice?.audience ?? draftAudience ?? "internal";
  const defaultPublished = notice
    ? toDateInputValue(notice.publishedAt || notice.date)
    : toDateInputValue(new Date().toISOString());

  return (
    <form action={formAction} className="mx-auto max-w-2xl space-y-6">
      {isEdit ? <input type="hidden" name="id" value={notice!.id} /> : null}

      <div className="space-y-2">
        <label htmlFor="notice-title" className="block text-sm text-fg">
          제목
        </label>
        <input
          id="notice-title"
          name="title"
          required
          defaultValue={notice?.title ?? draftTitle}
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-fg outline-none focus:border-accent"
          placeholder="예: 12월 현장 일정 공유 방식 안내"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="notice-body" className="block text-sm text-fg">
          본문
        </label>
        <textarea
          id="notice-body"
          name="body"
          required
          rows={10}
          defaultValue={notice?.body ?? draftBody}
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm leading-relaxed text-fg outline-none focus:border-accent"
          placeholder="공지 내용을 적어 주세요."
        />
      </div>

      <div className="flex flex-wrap gap-6">
        <div className="space-y-2">
          <label htmlFor="notice-audience" className="block text-sm text-fg">
            공개 대상
          </label>
          <select
            id="notice-audience"
            name="audience"
            defaultValue={defaultAudience}
            className="rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          >
            {NOTICE_AUDIENCES.map((a) => (
              <option key={a} value={a}>
                {NOTICE_AUDIENCE_LABEL[a]}
              </option>
            ))}
          </select>
          <p className="text-xs text-fg-muted">
            파트너 메뉴에는 공지가 숨겨집니다. 「파트너」 대상은 이후 공개
            범위용으로 저장됩니다.
          </p>
        </div>

        <div className="space-y-2">
          <label htmlFor="notice-published" className="block text-sm text-fg">
            게시일
          </label>
          <input
            id="notice-published"
            name="publishedAt"
            type="date"
            defaultValue={defaultPublished}
            className="rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          />
        </div>

        <label className="flex items-end gap-2 pb-2 text-sm text-fg">
          <input
            type="checkbox"
            name="pinned"
            defaultChecked={notice?.pinned ?? false}
            className="size-4 accent-[var(--color-accent,#04c699)]"
          />
          목록 상단 고정
        </label>
      </div>

      {state.error ? (
        <p className="text-sm text-red-400" role="alert">
          {state.error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md border border-accent bg-accent/10 px-4 py-2 text-sm text-accent transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "저장 중…" : isEdit ? "수정 저장" : "공지 게시"}
        </button>
        <Link
          href={isEdit ? `/hub/notices/${notice!.id}` : "/hub/notices"}
          className="text-sm text-fg-muted transition-opacity hover:opacity-80"
        >
          취소
        </Link>
      </div>
    </form>
  );
}
