"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  HubListSearch,
  matchesHubSearch,
} from "@/components/hub/HubListSearch";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  collectBidNoticesAction,
  updateBidMemoAction,
  updateBidStatusAction,
} from "@/app/hub/bidding/actions";
import { canAccessBidding, canManageBiddingCollect } from "@/lib/hub/roles";
import {
  BID_BIZ_LABEL,
  BID_STATUSES,
  BID_STATUS_LABEL,
  formatBidBudget,
  formatBidDateTime,
  isBidDeadlinePassed,
  isBidDeadlineSoon,
  type BidNoticeRecord,
  type BidSettings,
  type BidStatus,
} from "@/lib/hub/bidding-shared";

type TabId = BidStatus | "all";

const TABS: { id: TabId; label: string }[] = [
  { id: "new", label: "신규" },
  { id: "watch", label: "관심" },
  { id: "join", label: "참여선택" },
  { id: "submitted", label: "제출완료" },
  { id: "excluded", label: "제외" },
  { id: "all", label: "전체" },
];

type HubBiddingProps = {
  notices: BidNoticeRecord[];
  settings: BidSettings;
  loadError?: string | null;
  mode: "mock" | "authenticated";
  apiKeyConfigured: boolean;
};

export function HubBidding({
  notices,
  settings,
  loadError = null,
  mode,
  apiKeyConfigured,
}: HubBiddingProps) {
  const { role } = useHubRole();
  const router = useRouter();
  const allowed = canAccessBidding(role);
  const canCollect = canManageBiddingCollect(role);
  const [tab, setTab] = useState<TabId>("new");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [pending, startTransition] = useTransition();
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    if (!allowed) router.replace("/hub");
  }, [allowed, router]);

  if (!allowed) {
    return (
      <p className="text-sm text-fg-muted">
        이 역할에서는 입찰 메뉴를 볼 수 없습니다.
      </p>
    );
  }

  const byTab =
    tab === "all" ? notices : notices.filter((n) => n.status === tab);
  const list = byTab.filter((n) =>
    matchesHubSearch(
      deferredQuery,
      n.title,
      n.ntceInsttNm,
      n.dminsttNm,
      n.regionLabel,
      n.assigneeMemo,
      BID_BIZ_LABEL[n.bizType],
    ),
  );

  function runCollect() {
    startTransition(async () => {
      const res = await collectBidNoticesAction({}, new FormData());
      setFlash(res.message ?? res.error ?? null);
      router.refresh();
    });
  }

  function changeStatus(id: string, status: BidStatus) {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", id);
      fd.set("status", status);
      const res = await updateBidStatusAction({}, fd);
      setFlash(res.message ?? res.error ?? null);
      router.refresh();
    });
  }

  function saveMemo(id: string, memo: string) {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", id);
      fd.set("memo", memo);
      const res = await updateBidMemoAction({}, fd);
      setFlash(res.message ?? res.error ?? null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
              입찰
            </h1>
            <p className="max-w-xl text-base text-fg-muted">
              나라장터 공고를 모아 팀과 공유합니다. 사업자등록증·통장 등 민감
              고정서류는 서버에 올리지 않습니다.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/hub/bidding/settings"
              className="rounded-md border border-line px-3 py-1.5 text-sm text-fg transition-opacity hover:opacity-80"
            >
              수집 설정
            </Link>
            {canCollect ? (
              <button
                type="button"
                disabled={pending || mode !== "authenticated"}
                onClick={runCollect}
                className="rounded-md border border-accent px-3 py-1.5 text-sm text-accent transition-opacity hover:opacity-80 disabled:opacity-40"
              >
                {pending ? "수집 중…" : "지금 즉시 수집"}
              </button>
            ) : null}
          </div>
        </div>

        <p className="text-xs text-fg-muted">
          API 키({apiKeyConfigured ? "등록됨" : "미등록"}) · 최근 수집:{" "}
          {settings.lastCollectAt
            ? formatBidDateTime(settings.lastCollectAt)
            : "없음"}
          {settings.lastCollectMessage
            ? ` — ${settings.lastCollectMessage}`
            : ""}
          {mode === "mock" ? " · mock 미리보기" : ""}
        </p>
        {flash ? (
          <p className="text-sm text-fg-muted" role="status">
            {flash}
          </p>
        ) : null}
        {loadError ? (
          <p className="text-sm text-red-400" role="alert">
            {loadError}
          </p>
        ) : null}
      </header>

      <div
        className="flex flex-wrap gap-2 border-b border-line pb-3"
        role="tablist"
        aria-label="입찰 상태"
      >
        {TABS.map((t) => {
          const count =
            t.id === "all"
              ? notices.length
              : notices.filter((n) => n.status === t.id).length;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                active
                  ? "bg-accent-soft text-accent"
                  : "text-fg-muted hover:text-fg"
              }`}
            >
              {t.label}
              <span className="ml-1 text-xs opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      {byTab.length > 0 ? (
        <HubListSearch
          value={query}
          onChange={setQuery}
          placeholder="공고명·기관·지역·메모 검색"
          label="입찰 검색"
          resultCount={list.length}
          totalCount={byTab.length}
        />
      ) : null}

      {list.length === 0 ? (
        <p className="text-sm text-fg-muted">
          {byTab.length === 0
            ? "이 탭에 공고가 없습니다. 수집 설정 후 「지금 즉시 수집」을 눌러 보세요."
            : "검색 결과가 없습니다."}
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {list.map((n) => {
            const soon = isBidDeadlineSoon(n.bidClseDt);
            const passed = isBidDeadlinePassed(n.bidClseDt);
            const url = n.detailUrl || n.noticeUrl;
            return (
              <li key={n.id} className="space-y-3 py-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-fg-muted">
                      {BID_BIZ_LABEL[n.bizType]} · {n.bidNtceNo}-
                      {n.bidNtceOrd}
                      {n.ntceKindNm ? ` · ${n.ntceKindNm}` : ""}
                    </p>
                    <p className="font-medium text-fg">
                      <Link
                        href={`/hub/bidding/${n.id}`}
                        className="underline-offset-2 hover:underline"
                      >
                        {n.title || "(제목 없음)"}
                      </Link>
                      {url ? (
                        <>
                          {" · "}
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm font-normal text-accent underline-offset-2 hover:underline"
                          >
                            원문
                          </a>
                        </>
                      ) : null}
                    </p>
                    <p className="text-sm text-fg-muted">
                      {n.dminsttNm || n.ntceInsttNm || "기관 미상"}
                      {n.regionLabel ? ` · ${n.regionLabel}` : ""}
                      {" · "}
                      {formatBidBudget(n.budgetAmount ?? n.presmptPrice)}
                    </p>
                    <p
                      className={`text-sm ${
                        passed
                          ? "text-fg-muted line-through"
                          : soon
                            ? "font-medium text-accent"
                            : "text-fg-muted"
                      }`}
                    >
                      마감 {formatBidDateTime(n.bidClseDt)}
                      {soon && !passed ? " · 임박" : ""}
                      {passed ? " · 지남" : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {BID_STATUSES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={pending || n.status === s || mode !== "authenticated"}
                        onClick={() => changeStatus(n.id, s)}
                        className={`rounded px-2 py-1 text-[11px] transition-opacity ${
                          n.status === s
                            ? "bg-accent-soft text-accent"
                            : "border border-line text-fg-muted hover:text-fg disabled:opacity-40"
                        }`}
                      >
                        {BID_STATUS_LABEL[s]}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block space-y-1">
                  <span className="text-xs text-fg-muted">담당자 메모</span>
                  <textarea
                    key={`${n.id}:${n.assigneeMemo}`}
                    defaultValue={n.assigneeMemo}
                    rows={2}
                    disabled={pending || mode !== "authenticated"}
                    onBlur={(e) => {
                      if (e.target.value !== n.assigneeMemo) {
                        saveMemo(n.id, e.target.value);
                      }
                    }}
                    className="w-full resize-y rounded-md border border-line bg-transparent px-3 py-2 text-sm text-fg outline-none focus:border-accent disabled:opacity-50"
                    placeholder="팀 공유 메모"
                  />
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
