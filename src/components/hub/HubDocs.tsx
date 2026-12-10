"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import {
  HubListSearch,
  matchesHubSearch,
} from "@/components/hub/HubListSearch";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  DOCUMENT_SOURCE_LABEL,
  HUB_VISIBILITY_LABEL,
  type HubDocumentRecord,
} from "@/lib/hub/document-shared";
import { canManageContent } from "@/lib/hub/roles";

type HubDocsProps = {
  documents: HubDocumentRecord[];
  loadError?: string | null;
  mode: "mock" | "authenticated";
};

export function HubDocs({
  documents,
  loadError = null,
  mode,
}: HubDocsProps) {
  const { role } = useHubRole();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const roleList =
    mode === "mock" && role === "partner"
      ? documents.filter(
          (d) => d.visibility === "all" || d.visibility === "partner",
        )
      : documents;
  const list = roleList.filter((d) =>
    matchesHubSearch(
      deferredQuery,
      d.title,
      d.summary,
      d.category,
      HUB_VISIBILITY_LABEL[d.visibility],
      DOCUMENT_SOURCE_LABEL[d.sourceType],
    ),
  );

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
              문서
            </h1>
            <p className="max-w-xl text-base text-fg-muted">
              현장에서 바로 쓰는 가이드와 양식입니다. 웹 링크·Drive 주소뿐
              아니라 Storage로 실파일도 올릴 수 있습니다.
            </p>
          </div>
          {canManageContent(role) ? (
            mode === "authenticated" ? (
              <Link
                href="/hub/docs/new"
                className="rounded-md border border-accent px-3 py-1.5 text-sm text-accent transition-opacity hover:opacity-80"
              >
                문서 등록
              </Link>
            ) : (
              <p className="text-sm text-fg-muted">
                mock — Auth 연결 후 등록이 열립니다.
              </p>
            )
          ) : null}
        </div>
        {role === "partner" ? (
          <p className="text-sm text-fg-muted">
            파트너용으로 공유된 문서만 표시됩니다.
          </p>
        ) : null}
      </header>

      {roleList.length > 0 ? (
        <HubListSearch
          value={query}
          onChange={setQuery}
          placeholder="제목·요약·분류 검색"
          label="문서 검색"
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
            ? "등록된 문서가 없습니다."
            : "검색 결과가 없습니다."}
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {list.map((d) => (
            <li key={d.id}>
              <Link
                href={`/hub/docs/${d.id}`}
                className="flex flex-col gap-1 py-5 transition-opacity hover:opacity-90 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
              >
                <div>
                  <p className="text-xs text-fg-muted">
                    {d.category}
                    <span className="mx-2 text-line">·</span>
                    {HUB_VISIBILITY_LABEL[d.visibility]}
                    <span className="mx-2 text-line">·</span>
                    {DOCUMENT_SOURCE_LABEL[d.sourceType]}
                  </p>
                  <h2 className="mt-1 text-lg font-medium text-fg">
                    {d.title}
                  </h2>
                  <p className="mt-1 max-w-xl text-sm text-fg-muted">
                    {d.summary}
                  </p>
                </div>
                <time
                  className="shrink-0 text-xs text-fg-muted"
                  dateTime={d.updated}
                >
                  갱신 {d.updated}
                </time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
