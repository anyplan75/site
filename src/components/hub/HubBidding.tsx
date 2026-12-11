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
  deleteAllBidNoticesAction,
  deletePastBidNoticesAction,
  updateBidMemoAction,
  updateBidStatusAction,
} from "@/app/hub/bidding/actions";
import { canAccessBidding, canManageBiddingCollect } from "@/lib/hub/roles";
import {
  BID_BIZ_LABEL,
  BID_COLLECT_SCOPE_LABEL,
  BID_COLLECT_SCOPES,
  BID_REGION_OPTIONS,
  BID_STATUSES,
  BID_STATUS_LABEL,
  formatBidBudget,
  formatBidDateTime,
  isBidDeadlinePassed,
  isBidDeadlineSoon,
  noticeRegionTabKey,
  noticeShortRegion,
  type BidCollectScope,
  type BidNoticeRecord,
  type BidSettings,
  type BidStatus,
} from "@/lib/hub/bidding-shared";

type TabId = BidStatus | "all";
type ScopeTabId = BidCollectScope;

type SortId =
  | "deadline_asc"
  | "deadline_desc"
  | "budget_desc"
  | "budget_asc"
  | "collected_desc"
  | "title_asc";

const TABS: { id: TabId; label: string }[] = [
  { id: "new", label: "신규" },
  { id: "watch", label: "관심" },
  { id: "join", label: "참여선택" },
  { id: "submitted", label: "제출완료" },
  { id: "excluded", label: "제외" },
  { id: "all", label: "전체" },
];

const SORT_OPTIONS: { id: SortId; label: string }[] = [
  { id: "deadline_asc", label: "마감 임박순" },
  { id: "deadline_desc", label: "마감 늦은순" },
  { id: "budget_desc", label: "예산 큰순" },
  { id: "budget_asc", label: "예산 작은순" },
  { id: "collected_desc", label: "최근 수집순" },
  { id: "title_asc", label: "공고명순" },
];

function noticeBudget(n: BidNoticeRecord): number {
  return n.budgetAmount ?? n.presmptPrice ?? -1;
}

function noticeTime(iso: string | null): number {
  if (!iso) return Number.POSITIVE_INFINITY;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
}

/** 마감 임박순: 남은 공고(가까운 마감) → 마감 지남 → 마감 없음 */
function compareDeadlineAsc(a: BidNoticeRecord, b: BidNoticeRecord): number {
  const now = Date.now();
  const ta = noticeTime(a.bidClseDt);
  const tb = noticeTime(b.bidClseDt);
  const aOpen = Number.isFinite(ta) && ta >= now;
  const bOpen = Number.isFinite(tb) && tb >= now;
  if (aOpen !== bOpen) return aOpen ? -1 : 1;
  if (ta !== tb) return ta - tb;
  return a.title.localeCompare(b.title, "ko");
}

function sortNotices(
  items: BidNoticeRecord[],
  sort: SortId,
): BidNoticeRecord[] {
  const out = [...items];
  out.sort((a, b) => {
    switch (sort) {
      case "deadline_asc":
        return compareDeadlineAsc(a, b);
      case "deadline_desc": {
        const ta = noticeTime(a.bidClseDt);
        const tb = noticeTime(b.bidClseDt);
        const aMissing = !Number.isFinite(ta);
        const bMissing = !Number.isFinite(tb);
        if (aMissing !== bMissing) return aMissing ? 1 : -1;
        if (ta !== tb) return tb - ta;
        return a.title.localeCompare(b.title, "ko");
      }
      case "budget_desc":
        return noticeBudget(b) - noticeBudget(a);
      case "budget_asc": {
        const ba = noticeBudget(a);
        const bb = noticeBudget(b);
        const aMissing = ba < 0;
        const bMissing = bb < 0;
        if (aMissing !== bMissing) return aMissing ? 1 : -1;
        return ba - bb;
      }
      case "collected_desc": {
        const ca = noticeTime(a.collectedAt);
        const cb = noticeTime(b.collectedAt);
        if (ca !== cb) return cb - ca;
        return a.title.localeCompare(b.title, "ko");
      }
      case "title_asc":
        return a.title.localeCompare(b.title, "ko");
      default:
        return 0;
    }
  });
  return out;
}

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
  const [scopeTab, setScopeTab] = useState<ScopeTabId>("jeju");
  const [tab, setTab] = useState<TabId>("new");
  /** "all" = 전체(전국 포함), 그 외는 시·도 short — 전국(제주참여가능) 목록에서만 */
  const [regionTab, setRegionTab] = useState<string>("all");
  const [sort, setSort] = useState<SortId>("deadline_asc");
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

  const byScope = notices.filter((n) => n.collectScope === scopeTab);

  const byStatus =
    tab === "all" ? byScope : byScope.filter((n) => n.status === tab);

  // 시·도만 탭 — 참가제한이 전국이어도 기관명에서 시·도 추론
  const regionOrder = new Map(
    BID_REGION_OPTIONS.filter((r) => r.short !== "전국" && r.short !== "기타").map(
      (r, i) => [r.short, i] as const,
    ),
  );
  const regionCounts = new Map<string, number>();
  for (const n of byStatus) {
    const key = noticeRegionTabKey(n);
    if (!key) continue;
    regionCounts.set(key, (regionCounts.get(key) ?? 0) + 1);
  }
  const regionTabs = [...regionCounts.keys()].sort((a, b) => {
    const ia = regionOrder.get(a) ?? 1000;
    const ib = regionOrder.get(b) ?? 1000;
    if (ia !== ib) return ia - ib;
    return a.localeCompare(b, "ko");
  });

  const activeRegion =
    regionTab === "all" || regionCounts.has(regionTab) ? regionTab : "all";

  const byRegion =
    activeRegion === "all"
      ? byStatus
      : byStatus.filter((n) => noticeRegionTabKey(n) === activeRegion);

  const filtered = byRegion.filter((n) =>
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
  const list = sortNotices(filtered, sort);

  function runCollect() {
    startTransition(async () => {
      // route maxDuration 활용 (서버 액션보다 긴 수집에 유리)
      try {
        const res = await fetch("/api/hub/bidding/collect", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
        });
        const data = (await res.json()) as {
          ok?: boolean;
          message?: string;
          error?: string;
          apiTotalCount?: number;
        };
        const text = data.ok
          ? (data.message ?? null)
          : (data.error ?? data.message ?? "수집 실패");
        setFlash(text);
      } catch {
        // 폴백: 서버 액션
        const res = await collectBidNoticesAction({}, new FormData());
        setFlash(
          res.ok
            ? (res.message ?? null)
            : (res.error ?? res.message ?? "수집 실패"),
        );
      }
      // 신규 탭이 비어 보여도 전체가 있을 수 있음 → 전체로 전환
      setTab("all");
      router.refresh();
    });
  }

  function runDeletePast() {
    if (
      !window.confirm(
        "마감이 지났거나 취소된 공고를 삭제할까요? (분석·토큰도 함께 삭제)",
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await deletePastBidNoticesAction({}, new FormData());
      setFlash(res.ok ? (res.message ?? null) : (res.error ?? "삭제 실패"));
      setTab("all");
      router.refresh();
    });
  }

  function runDeleteAll() {
    if (
      !window.confirm(
        "수집된 입찰 공고를 모두 삭제할까요? 이 작업은 되돌릴 수 없습니다.",
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await deleteAllBidNoticesAction({}, new FormData());
      setFlash(res.ok ? (res.message ?? null) : (res.error ?? "삭제 실패"));
      setTab("all");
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
              목적사업 키워드로 「제주」와 「전국(제주참여가능)」을 따로 모읍니다.
              사업자등록증·통장 등 민감 고정서류는 서버에 올리지 않습니다.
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
              <>
                <button
                  type="button"
                  disabled={pending || mode !== "authenticated"}
                  onClick={runDeletePast}
                  className="rounded-md border border-line px-3 py-1.5 text-sm text-fg-muted transition-opacity hover:opacity-80 disabled:opacity-40"
                >
                  지난 공고 삭제
                </button>
                <button
                  type="button"
                  disabled={pending || mode !== "authenticated"}
                  onClick={runDeleteAll}
                  className="rounded-md border border-line px-3 py-1.5 text-sm text-fg-muted transition-opacity hover:opacity-80 disabled:opacity-40"
                >
                  목록 비우기
                </button>
                <button
                  type="button"
                  disabled={pending || mode !== "authenticated"}
                  onClick={runCollect}
                  className="rounded-md border border-accent px-3 py-1.5 text-sm text-accent transition-opacity hover:opacity-80 disabled:opacity-40"
                >
                  {pending ? "수집 중…" : "지금 즉시 수집"}
                </button>
              </>
            ) : null}
          </div>
        </div>

        <div
          className={`rounded-md border px-3 py-2 text-sm ${
            !apiKeyConfigured || settings.lastCollectOk === false
              ? "border-red-400/50 text-red-400"
              : "border-line text-fg-muted"
          }`}
          role="status"
        >
          <p>
            API 키:{" "}
            <strong className="text-fg">
              {apiKeyConfigured ? "등록됨" : "미등록 (Vercel Production 확인)"}
            </strong>
            {" · "}
            필터: 제주지역{" "}
            {settings.regions.length > 0
              ? settings.regions.join(",")
              : "50(강제)"}
            , 키워드{" "}
            {settings.keywords.length > 0
              ? settings.keywords.slice(0, 5).join(", ")
              : "없음"}
            {settings.excludeKeywords.length > 0
              ? `, 제외 ${settings.excludeKeywords.length}`
              : ""}
            {" · "}
            목록 제주{" "}
            {notices.filter((n) => n.collectScope === "jeju").length} · 전국개방{" "}
            {
              notices.filter((n) => n.collectScope === "nationwide_open")
                .length
            }
            {mode === "mock" ? " · mock 미리보기" : ""}
          </p>
          <p className="mt-1">
            최근 수집:{" "}
            {settings.lastCollectAt
              ? formatBidDateTime(settings.lastCollectAt)
              : "없음"}
            {settings.lastCollectOk == null
              ? ""
              : settings.lastCollectOk
                ? " · 성공"
                : " · 실패"}
            {settings.lastCollectMessage
              ? ` — ${settings.lastCollectMessage}`
              : ""}
          </p>
        </div>
        {flash ? (
          <p
            className={`text-sm ${flash.includes("실패") || flash.includes("오류") || flash.includes("미설정") ? "text-red-400" : "text-fg"}`}
            role="status"
          >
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
        aria-label="수집 범위"
      >
        {BID_COLLECT_SCOPES.map((scope) => {
          const count = notices.filter((n) => n.collectScope === scope).length;
          const active = scopeTab === scope;
          return (
            <button
              key={scope}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setScopeTab(scope);
                setRegionTab("all");
              }}
              className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                active
                  ? "bg-accent-soft text-accent"
                  : "text-fg-muted hover:text-fg"
              }`}
            >
              {BID_COLLECT_SCOPE_LABEL[scope]}
              <span className="ml-1 text-xs opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      <div
        className="flex flex-wrap gap-2 border-b border-line pb-3"
        role="tablist"
        aria-label="입찰 상태"
      >
        {TABS.map((t) => {
          const count =
            t.id === "all"
              ? byScope.length
              : byScope.filter((n) => n.status === t.id).length;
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

      {byStatus.length > 0 ? (
        <div
          className="flex flex-wrap gap-2 border-b border-line pb-3"
          role="tablist"
          aria-label="지역"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeRegion === "all"}
            onClick={() => setRegionTab("all")}
            className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
              activeRegion === "all"
                ? "bg-accent-soft text-accent"
                : "text-fg-muted hover:text-fg"
            }`}
          >
            전체
            <span className="ml-1 text-xs opacity-70">{byStatus.length}</span>
          </button>
          {regionTabs.map((key) => {
            const count = regionCounts.get(key) ?? 0;
            const active = activeRegion === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRegionTab(key)}
                className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                  active
                    ? "bg-accent-soft text-accent"
                    : "text-fg-muted hover:text-fg"
                }`}
              >
                {key}
                <span className="ml-1 text-xs opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {byRegion.length > 0 ? (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-[12rem] flex-1">
            <HubListSearch
              value={query}
              onChange={setQuery}
              placeholder="공고명·기관·지역·메모 검색"
              label="입찰 검색"
              resultCount={list.length}
              totalCount={byRegion.length}
            />
          </div>
          <label className="flex flex-col gap-1 text-xs text-fg-muted">
            정렬
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortId)}
              className="rounded-md border border-line bg-transparent px-2 py-1.5 text-sm text-fg outline-none focus:border-accent"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      {list.length === 0 ? (
        <p className="text-sm text-fg-muted">
          {byStatus.length === 0
            ? notices.length === 0
              ? "저장된 공고가 없습니다. 「수집 설정」에서 키워드·지역을 비우거나 완화한 뒤 「지금 즉시 수집」을 다시 눌러 보세요. 위 배너에 최근 수집 건수·오류가 표시됩니다."
              : "이 상태 탭에 공고가 없습니다. 「전체」 상태 탭을 확인해 보세요."
            : byRegion.length === 0
              ? "이 지역에 공고가 없습니다. 「전체」를 확인해 보세요."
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
                      {` · ${noticeShortRegion(n)}`}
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
