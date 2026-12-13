"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import {
  HubListSearch,
  matchesHubSearch,
} from "@/components/hub/HubListSearch";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  brandLogoPngPath,
  resolveBrandLogoSlug,
} from "@/lib/hub/brand-logo-assets";
import {
  DOCUMENT_CATEGORY_EMPHASIS,
  DOCUMENT_SOURCE_LABEL,
  HUB_VISIBILITY_LABEL,
  orderDocumentCategories,
  type HubDocumentRecord,
} from "@/lib/hub/document-shared";
import { canManageContent } from "@/lib/hub/roles";

type HubDocsProps = {
  documents: HubDocumentRecord[];
  loadError?: string | null;
  mode: "mock" | "authenticated";
};

type CategoryTab = "all" | string;

function CategoryLabel({ category }: { category: string }) {
  const emphasize = DOCUMENT_CATEGORY_EMPHASIS.has(category);
  return (
    <span
      className={
        emphasize
          ? "font-medium text-accent"
          : undefined
      }
    >
      {category}
    </span>
  );
}

export function HubDocs({
  documents,
  loadError = null,
  mode,
}: HubDocsProps) {
  const { role } = useHubRole();
  const [query, setQuery] = useState("");
  const [categoryTab, setCategoryTab] = useState<CategoryTab>("all");
  const deferredQuery = useDeferredValue(query);
  const roleList =
    mode === "mock" && role === "partner"
      ? documents.filter(
          (d) => d.visibility === "all" || d.visibility === "partner",
        )
      : documents;

  const categoryTabs = useMemo(
    () => orderDocumentCategories(roleList.map((d) => d.category)),
    [roleList],
  );

  const byCategory =
    categoryTab === "all"
      ? roleList
      : roleList.filter((d) => d.category === categoryTab);

  const list = byCategory.filter((d) =>
    matchesHubSearch(
      deferredQuery,
      d.title,
      d.summary,
      d.category,
      HUB_VISIBILITY_LABEL[d.visibility],
      DOCUMENT_SOURCE_LABEL[d.sourceType],
    ),
  );

  const newHref =
    categoryTab !== "all"
      ? `/hub/docs/new?category=${encodeURIComponent(categoryTab)}`
      : "/hub/docs/new";

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
              문서
            </h1>
            <p className="max-w-xl text-base text-fg-muted">
              서식·증명·회사양식·로고·견적과 가이드를 분류별로 모아 둡니다. 로고는
              미리보기와 PNG·EPS 다운로드를 제공합니다. 웹 링크·Drive·Storage
              실파일도 올릴 수 있습니다.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/hub/estimates"
              className="rounded-md border border-line px-3 py-1.5 text-sm text-fg-muted transition-opacity hover:opacity-80"
            >
              견적서 작성
            </Link>
            {canManageContent(role) ? (
              mode === "authenticated" ? (
                <Link
                  href={newHref}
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
        </div>
        {role === "partner" ? (
          <p className="text-sm text-fg-muted">
            파트너용으로 공유된 문서만 표시됩니다.
          </p>
        ) : null}
      </header>

      {roleList.length > 0 || categoryTabs.length > 0 ? (
        <div
          className="flex flex-wrap gap-2 border-b border-line pb-3"
          role="tablist"
          aria-label="문서 분류"
        >
          <button
            type="button"
            role="tab"
            aria-selected={categoryTab === "all"}
            onClick={() => setCategoryTab("all")}
            className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
              categoryTab === "all"
                ? "bg-accent-soft text-accent"
                : "text-fg-muted hover:text-fg"
            }`}
          >
            전체
            <span className="ml-1 text-xs opacity-70">{roleList.length}</span>
          </button>
          {categoryTabs.map((cat) => {
            const count = roleList.filter((d) => d.category === cat).length;
            const active = categoryTab === cat;
            const emphasize = DOCUMENT_CATEGORY_EMPHASIS.has(cat);
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategoryTab(cat)}
                className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                  active
                    ? "bg-accent-soft text-accent"
                    : emphasize
                      ? "text-fg hover:text-accent"
                      : "text-fg-muted hover:text-fg"
                }`}
              >
                {cat}
                <span className="ml-1 text-xs opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {roleList.length > 0 ? (
        <HubListSearch
          value={query}
          onChange={setQuery}
          placeholder="제목·요약·서식·로고·증명 등 분류 검색"
          label="문서 검색"
          resultCount={list.length}
          totalCount={byCategory.length}
        />
      ) : null}

      {loadError ? (
        <p className="text-sm text-red-400" role="alert">
          {loadError}
        </p>
      ) : null}

      {list.length === 0 && !loadError ? (
        <div className="space-y-2 text-sm text-fg-muted">
          <p>
            {roleList.length === 0
              ? "등록된 문서가 없습니다."
              : categoryTab !== "all" && byCategory.length === 0
                ? `「${categoryTab}」분류에 아직 문서가 없습니다.`
                : "검색 결과가 없습니다."}
          </p>
          {canManageContent(role) &&
          mode === "authenticated" &&
          (roleList.length === 0 ||
            (categoryTab !== "all" && byCategory.length === 0)) ? (
            <p>
              관리자는{" "}
              <Link href={newHref} className="text-accent hover:opacity-80">
                문서 등록
              </Link>
              에서 분류를 고른 뒤 파일이나 링크를 올리면 됩니다.
            </p>
          ) : null}
        </div>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {list.map((d) => {
            const logoSlug = resolveBrandLogoSlug({
              id: d.id,
              fileName: d.fileName,
              url: d.url || d.openUrl,
              category: d.category,
            });
            const thumbSrc = logoSlug ? brandLogoPngPath(logoSlug) : null;
            return (
              <li key={d.id}>
                <Link
                  href={`/hub/docs/${d.id}`}
                  className="flex flex-col gap-3 py-5 transition-opacity hover:opacity-90 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
                >
                  <div className="flex min-w-0 items-start gap-4">
                    {thumbSrc ? (
                      <span className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded border border-line bg-white p-1.5">
                        {/* eslint-disable-next-line @next/next/no-img-element -- 목록 썸네일 */}
                        <img
                          src={thumbSrc}
                          alt=""
                          className="max-h-full max-w-full object-contain"
                        />
                      </span>
                    ) : null}
                    <div className="min-w-0">
                      <p className="text-xs text-fg-muted">
                        <CategoryLabel category={d.category} />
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
                  </div>
                  <time
                    className="shrink-0 text-xs text-fg-muted sm:self-center"
                    dateTime={d.updated}
                  >
                    갱신 {d.updated}
                  </time>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
