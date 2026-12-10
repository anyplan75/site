"use client";

import Link from "next/link";
import { useHubRole } from "@/components/hub/HubRoleContext";
import type { HubDocumentRecord } from "@/lib/hub/document-shared";
import type { HubNoticeRecord } from "@/lib/hub/notice-shared";
import type { HubShareKind, HubShareStatus } from "@/lib/hub/visibility-meta";
import {
  canManageContent,
  canSeeNotices,
  HUB_ROLE_LABEL,
} from "@/lib/hub/roles";

type HomeScheduleItem = {
  id: string;
  kind: HubShareKind;
  title: string;
  whenLabel: string;
  status: HubShareStatus;
};

type HubHomeProps = {
  noticesMode: "mock" | "authenticated";
  notices: HubNoticeRecord[];
  noticesError?: string | null;
  docsMode?: "mock" | "authenticated";
  documents?: HubDocumentRecord[];
  docsError?: string | null;
  scheduleMode?: "mock" | "authenticated";
  scheduleItems?: HomeScheduleItem[];
  scheduleError?: string | null;
};

function filterNoticesForRole(
  notices: HubNoticeRecord[],
  role: ReturnType<typeof useHubRole>["role"],
) {
  if (!canSeeNotices(role)) return [];
  if (role === "partner") {
    return notices.filter(
      (n) => n.audience === "all" || n.audience === "partner",
    );
  }
  return notices;
}

function filterDocs(
  role: ReturnType<typeof useHubRole>["role"],
  documents: HubDocumentRecord[],
  mode: "mock" | "authenticated",
) {
  if (mode === "mock" && role === "partner") {
    return documents.filter(
      (d) => d.visibility === "all" || d.visibility === "partner",
    );
  }
  return documents;
}

export function HubHome({
  noticesMode,
  notices,
  noticesError = null,
  docsMode = "mock",
  documents = [],
  docsError = null,
  scheduleItems = [],
  scheduleError = null,
}: HubHomeProps) {
  const { role } = useHubRole();

  const visibleNotices =
    noticesMode === "mock"
      ? filterNoticesForRole(notices, role)
      : canSeeNotices(role)
        ? notices
        : [];

  const recent = visibleNotices.slice(0, 3);
  const docs = filterDocs(role, documents, docsMode).slice(0, 3);
  const upcoming = scheduleItems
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
          오늘 확인할 공지·일정·문서와 멤버 메시지를 한곳에 모아 두었습니다.
        </p>
        <p className="text-sm text-fg-muted">
          <Link
            href="/hub/messages"
            className="text-accent transition-opacity hover:opacity-80"
          >
            메시지
          </Link>
          에서 멤버와 바로 대화하고,{" "}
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
              {noticesMode === "authenticated" ? (
                <>
                  ·{" "}
                  <Link
                    href="/hub/notices/new"
                    className="text-accent transition-opacity hover:opacity-80"
                  >
                    공지 작성
                  </Link>
                </>
              ) : null}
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
          {noticesError ? (
            <p className="text-sm text-red-400" role="alert">
              {noticesError}
            </p>
          ) : recent.length === 0 ? (
            <p className="text-sm text-fg-muted">등록된 공지가 없습니다.</p>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {recent.map((n) => (
                <li key={n.id} className="py-4">
                  <Link
                    href={`/hub/notices/${n.id}`}
                    className="block transition-opacity hover:opacity-90"
                  >
                    <p className="text-xs text-fg-muted">{n.date}</p>
                    <p className="mt-1 text-fg">{n.title}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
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
        {scheduleError ? (
          <p className="text-sm text-red-400" role="alert">
            {scheduleError}
          </p>
        ) : upcoming.length === 0 ? (
          <p className="text-sm text-fg-muted">다가오는 일정이 없습니다.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {upcoming.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-4"
              >
                <span className="text-xs text-accent">{s.status}</span>
                <Link
                  href="/hub/schedule"
                  className="text-fg transition-opacity hover:opacity-80"
                >
                  {s.title}
                </Link>
                <span className="text-sm text-fg-muted">{s.whenLabel}</span>
              </li>
            ))}
          </ul>
        )}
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
        {docsError ? (
          <p className="text-sm text-red-400" role="alert">
            {docsError}
          </p>
        ) : docs.length === 0 ? (
          <p className="text-sm text-fg-muted">등록된 문서가 없습니다.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {docs.map((d) => (
              <li key={d.id} className="py-4">
                <p className="text-xs text-fg-muted">{d.category}</p>
                <Link
                  href={`/hub/docs/${d.id}`}
                  className="mt-1 block text-fg transition-opacity hover:opacity-80"
                >
                  {d.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
