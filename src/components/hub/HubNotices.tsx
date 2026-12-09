"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useHubRole } from "@/components/hub/HubRoleContext";
import { HUB_NOTICES } from "@/lib/hub/data";
import { canManageContent, canSeeNotices } from "@/lib/hub/roles";

export function HubNotices() {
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

  const list =
    role === "partner"
      ? HUB_NOTICES.filter(
          (n) => n.audience === "all" || n.audience === "partner",
        )
      : HUB_NOTICES;

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          공지
        </h1>
        <p className="max-w-xl text-base text-fg-muted">
          에니플랜 팀과 협력 스태프에게 전하는 안내입니다. 중요한 글은 위에
          고정됩니다.
        </p>
        {canManageContent(role) ? (
          <p className="text-sm text-accent">
            관리자 — 새 공지 작성은 Auth·DB 연결 후 열립니다.
          </p>
        ) : null}
      </header>

      <ul className="divide-y divide-line border-y border-line">
        {list.map((n) => (
          <li key={n.id} className="space-y-2 py-6">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              {n.pinned ? (
                <span className="text-xs font-medium text-accent">고정</span>
              ) : null}
              <time className="text-xs text-fg-muted" dateTime={n.date}>
                {n.date}
              </time>
            </div>
            <h2 className="text-lg font-medium text-fg">{n.title}</h2>
            <p className="max-w-2xl text-sm leading-relaxed text-fg-muted">
              {n.body}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
