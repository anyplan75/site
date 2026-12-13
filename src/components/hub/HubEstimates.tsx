"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import {
  HubListSearch,
  matchesHubSearch,
} from "@/components/hub/HubListSearch";
import {
  useHubRole,
  useHubTabAccess,
} from "@/components/hub/HubRoleContext";
import {
  ESTIMATE_STATUS_LABEL,
  formatWon,
  type HubEstimateRecord,
} from "@/lib/hub/estimate-shared";
import { HUB_VISIBILITY_LABEL } from "@/lib/hub/document-shared";
import { canManageContent } from "@/lib/hub/roles";

type Props = {
  estimates: HubEstimateRecord[];
  loadError?: string | null;
  mode: "mock" | "authenticated";
};

export function HubEstimates({
  estimates,
  loadError = null,
  mode,
}: Props) {
  const { role } = useHubRole();
  const estimatesAccess = useHubTabAccess("estimates");
  const canEditEstimates =
    estimatesAccess.canEdit ||
    (mode === "mock" && canManageContent(role));
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"all" | "draft" | "published" | "competitive">(
    "all",
  );
  const deferredQuery = useDeferredValue(query);

  const filtered = useMemo(() => {
    let list = estimates;
    if (tab === "draft") list = list.filter((e) => e.status === "draft");
    if (tab === "published")
      list = list.filter((e) => e.status === "published");
    if (tab === "competitive") list = list.filter((e) => e.isCompetitive);
    return list.filter((e) =>
      matchesHubSearch(
        deferredQuery,
        e.title,
        e.estimateNo,
        e.eventName,
        e.recipient,
        e.issuer?.displayName ?? "",
        ESTIMATE_STATUS_LABEL[e.status],
        e.isCompetitive ? "대비견적" : "",
      ),
    );
  }, [estimates, tab, deferredQuery]);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
              견적서
            </h1>
            <p className="max-w-xl text-base text-fg-muted">
              음향·영상·조명 통합 서식으로 작성하고 PDF로 저장·발행합니다.
              발행본은 문서함 「견적」 분류에도 올라갑니다.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/hub/docs?category=%EA%B2%AC%EC%A0%81"
              className="rounded-md border border-line px-3 py-1.5 text-sm text-fg-muted transition-opacity hover:opacity-80"
            >
              문서함 견적
            </Link>
            {canEditEstimates ? (
              mode === "authenticated" ? (
                <Link
                  href="/hub/estimates/new"
                  className="rounded-md border border-accent px-3 py-1.5 text-sm text-accent transition-opacity hover:opacity-80"
                >
                  견적 작성
                </Link>
              ) : (
                <p className="text-sm text-fg-muted">
                  mock — Auth 연결 후 작성이 열립니다.
                </p>
              )
            ) : null}
          </div>
        </div>
      </header>

      {loadError ? (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-fg">
          {loadError}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["all", "전체"],
            ["draft", "작성중"],
            ["published", "발행"],
            ["competitive", "대비견적"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={
              tab === key
                ? "rounded-md bg-accent/15 px-3 py-1.5 text-sm font-medium text-accent"
                : "rounded-md border border-line px-3 py-1.5 text-sm text-fg-muted"
            }
          >
            {label}
          </button>
        ))}
      </div>

      <HubListSearch
        value={query}
        onChange={setQuery}
        placeholder="견적번호·건명·수신처·공급자 검색"
      />

      {filtered.length === 0 ? (
        <p className="text-sm text-fg-muted">표시할 견적이 없습니다.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {filtered.map((e) => (
            <li key={e.id} className="py-4">
              <Link
                href={`/hub/estimates/${e.id}`}
                className="group block space-y-1 transition-opacity hover:opacity-90"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold text-fg group-hover:text-accent">
                    {e.title}
                  </h2>
                  <span className="text-sm tabular-nums text-fg">
                    {formatWon(e.totalAmount)}원
                  </span>
                </div>
                <p className="text-sm text-fg-muted">
                  {e.estimateNo}
                  {" · "}
                  {ESTIMATE_STATUS_LABEL[e.status]}
                  {e.isCompetitive ? " · 대비견적" : ""}
                  {" · "}
                  {e.issuer?.displayName ?? "공급자 미지정"}
                  {" · "}
                  {HUB_VISIBILITY_LABEL[e.visibility]}
                  {" · "}
                  {e.updated}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
