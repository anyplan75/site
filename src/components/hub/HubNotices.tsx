"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  HubListSearch,
  matchesHubSearch,
} from "@/components/hub/HubListSearch";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  NOTICE_AUDIENCE_LABEL,
  type HubNoticeRecord,
} from "@/lib/hub/notice-shared";
import { canManageContent, canSeeNotices } from "@/lib/hub/roles";

type HubNoticesProps = {
  notices: HubNoticeRecord[];
  loadError?: string | null;
  /** mock: Auth 없음 / authenticated: DB */
  mode: "mock" | "authenticated";
};

export function HubNotices({
  notices,
  loadError = null,
  mode,
}: HubNoticesProps) {
  const { role } = useHubRole();
  const router = useRouter();
  const allowed = canSeeNotices(role);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  useEffect(() => {
    if (!allowed) router.replace("/hub");
  }, [allowed, router]);

  if (!allowed) {
    return (
      <p className="text-sm text-fg-muted">이 역할에서는 공지를 볼 수 없습니다.</p>
    );
  }

  const roleList =
    mode === "mock" && role === "partner"
      ? notices.filter(
          (n) => n.audience === "all" || n.audience === "partner",
        )
      : notices;
  const list = roleList.filter((n) =>
    matchesHubSearch(
      deferredQuery,
      n.title,
      n.body,
      NOTICE_AUDIENCE_LABEL[n.audience],
    ),
  );

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
              공지
            </h1>
            <p className="max-w-xl text-base text-fg-muted">
              에니플랜 팀과 협력 스태프에게 전하는 안내입니다. 중요한 글은 위에
              고정됩니다.
            </p>
          </div>
          {canManageContent(role) ? (
            mode === "authenticated" ? (
              <Link
                href="/hub/notices/new"
                className="rounded-md border border-accent px-3 py-1.5 text-sm text-accent transition-opacity hover:opacity-80"
              >
                새 공지 작성
              </Link>
            ) : (
              <p className="text-sm text-fg-muted">
                mock — Auth 연결 후 작성이 열립니다.
              </p>
            )
          ) : null}
        </div>
      </header>

      {roleList.length > 0 ? (
        <HubListSearch
          value={query}
          onChange={setQuery}
          placeholder="제목·본문·공개대상 검색"
          label="공지 검색"
          resultCount={list.length}
          totalCount={roleList.length}
        />
      ) : null}

      {loadError ? (
        <p className="text-sm text-red-400" role="alert">
          {loadError}
        </p>
      ) : null}

      {list.length === 0 && !loadError ? (
        <p className="text-sm text-fg-muted">
          {roleList.length === 0
            ? "등록된 공지가 없습니다."
            : "검색 결과가 없습니다."}
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {list.map((n) => (
            <li key={n.id} className="py-6">
              <Link
                href={`/hub/notices/${n.id}`}
                className="block space-y-2 transition-opacity hover:opacity-90"
              >
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  {n.pinned ? (
                    <span className="text-xs font-medium text-accent">고정</span>
                  ) : null}
                  <time className="text-xs text-fg-muted" dateTime={n.date}>
                    {n.date}
                  </time>
                  <span className="text-xs text-fg-muted">
                    {NOTICE_AUDIENCE_LABEL[n.audience]}
                  </span>
                </div>
                <h2 className="text-lg font-medium text-fg">{n.title}</h2>
                <p className="line-clamp-2 max-w-2xl text-sm leading-relaxed text-fg-muted">
                  {n.body}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
