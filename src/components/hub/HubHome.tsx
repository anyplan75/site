"use client";

import Link from "next/link";
import { useHubRole } from "@/components/hub/HubRoleContext";
import { HUB_DOCS, HUB_NOTICES, HUB_SCHEDULE } from "@/lib/hub/data";
import {
  canManageContent,
  canSeeNotices,
  HUB_ROLE_LABEL,
} from "@/lib/hub/roles";

function filterNotices(role: ReturnType<typeof useHubRole>["role"]) {
  if (!canSeeNotices(role)) return [];
  if (role === "partner") {
    return HUB_NOTICES.filter(
      (n) => n.audience === "all" || n.audience === "partner",
    );
  }
  return HUB_NOTICES;
}

function filterDocs(role: ReturnType<typeof useHubRole>["role"]) {
  if (role === "partner") return HUB_DOCS.filter((d) => d.forPartner);
  return HUB_DOCS;
}

function filterSchedule(role: ReturnType<typeof useHubRole>["role"]) {
  if (role === "partner") return HUB_SCHEDULE.filter((s) => s.forPartner);
  return HUB_SCHEDULE;
}

export function HubHome() {
  const { role } = useHubRole();
  const notices = filterNotices(role).slice(0, 3);
  const docs = filterDocs(role).slice(0, 3);
  const upcoming = filterSchedule(role)
    .filter((s) => s.status !== "완료")
    .slice(0, 3);

  return (
    <div className="space-y-12">
      <header className="space-y-3">
        <p className="text-sm font-medium tracking-wide text-accent">에니플랜</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
          안녕하세요, {HUB_ROLE_LABEL[role]}님
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-fg-muted">
          오늘 확인할 공지와 일정, 자주 쓰는 문서를 한곳에 모아 두었습니다.
          실제 로그인이 연결되면 본인 역할로 자동 열립니다.
        </p>
        <p className="text-sm text-fg-muted">
          <Link
            href="/hub/projects"
            className="text-accent transition-opacity hover:opacity-80"
          >
            프로젝트
          </Link>
          에서 소속 현장·영상 작업을 확인합니다.
          {canManageContent(role) ? (
            <>
              {" "}
              관리자 —{" "}
              <Link
                href="/hub/admin"
                className="text-accent transition-opacity hover:opacity-80"
              >
                멤버·역할 관리
              </Link>
              에서 역할을 바꿀 수 있습니다.
            </>
          ) : null}
        </p>
      </header>

      {canSeeNotices(role) ? (
        <section aria-labelledby="hub-home-notices">
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <h2
              id="hub-home-notices"
              className="font-display text-lg font-semibold text-fg"
            >
              최근 공지
            </h2>
            <Link
              href="/hub/notices"
              className="text-sm text-accent transition-opacity hover:opacity-80"
            >
              전체 보기
            </Link>
          </div>
          <ul className="divide-y divide-line border-y border-line">
            {notices.map((n) => (
              <li key={n.id} className="py-4">
                <p className="text-xs text-fg-muted">{n.date}</p>
                <p className="mt-1 text-fg">{n.title}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section>
          <h2 className="font-display text-lg font-semibold text-fg">공지</h2>
          <p className="mt-2 text-sm text-fg-muted">
            파트너 역할에서는 사내 전체 공지 메뉴가 숨겨집니다. 필요한 안내는
            문서·일정에서 확인하세요.
          </p>
        </section>
      )}

      <section aria-labelledby="hub-home-schedule">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2
            id="hub-home-schedule"
            className="font-display text-lg font-semibold text-fg"
          >
            다가오는 일정
          </h2>
          <Link
            href="/hub/schedule"
            className="text-sm text-accent transition-opacity hover:opacity-80"
          >
            전체 보기
          </Link>
        </div>
        <ul className="divide-y divide-line border-y border-line">
          {upcoming.map((s) => (
            <li key={s.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-4">
              <span className="text-xs text-accent">{s.status}</span>
              <span className="text-fg">{s.title}</span>
              <span className="text-sm text-fg-muted">{s.when}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="hub-home-docs">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2
            id="hub-home-docs"
            className="font-display text-lg font-semibold text-fg"
          >
            자주 쓰는 문서
          </h2>
          <Link
            href="/hub/docs"
            className="text-sm text-accent transition-opacity hover:opacity-80"
          >
            전체 보기
          </Link>
        </div>
        <ul className="divide-y divide-line border-y border-line">
          {docs.map((d) => (
            <li key={d.id} className="py-4">
              <p className="text-xs text-fg-muted">{d.category}</p>
              <p className="mt-1 text-fg">{d.title}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
