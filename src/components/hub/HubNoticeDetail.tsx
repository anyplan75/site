"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  NOTICE_AUDIENCE_LABEL,
  type HubNoticeRecord,
} from "@/lib/hub/notice-shared";
import { canManageContent, canSeeNotices } from "@/lib/hub/roles";

type HubNoticeDetailProps = {
  notice: HubNoticeRecord;
  mode: "mock" | "authenticated";
};

export function HubNoticeDetail({ notice, mode }: HubNoticeDetailProps) {
  const { role } = useHubRole();
  const router = useRouter();
  const allowed = canSeeNotices(role);

  useEffect(() => {
    if (!allowed) router.replace("/hub");
  }, [allowed, router]);

  if (!allowed) {
    return (
      <p className="text-sm text-fg-muted">이 역할에서는 공지를 볼 수 없습니다.</p>
    );
  }

  return (
    <article className="mx-auto max-w-2xl space-y-8">
      <div className="space-y-3">
        <Link
          href="/hub/notices"
          className="text-sm text-accent transition-opacity hover:opacity-80"
        >
          ← 공지 목록
        </Link>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {notice.pinned ? (
            <span className="text-xs font-medium text-accent">고정</span>
          ) : null}
          <time className="text-xs text-fg-muted" dateTime={notice.date}>
            {notice.date}
          </time>
          <span className="text-xs text-fg-muted">
            {NOTICE_AUDIENCE_LABEL[notice.audience]}
          </span>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          {notice.title}
        </h1>
        {canManageContent(role) && mode === "authenticated" ? (
          <Link
            href={`/hub/notices/${notice.id}/edit`}
            className="inline-block text-sm text-accent transition-opacity hover:opacity-80"
          >
            수정
          </Link>
        ) : null}
      </div>

      <div className="whitespace-pre-wrap text-base leading-relaxed text-fg">
        {notice.body}
      </div>
    </article>
  );
}
