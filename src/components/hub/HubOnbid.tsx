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
  collectOnbidItemsAction,
  updateOnbidMemoAction,
  updateOnbidStatusAction,
} from "@/app/hub/onbid/actions";
import { canAccessOnbid, canManageOnbidCollect } from "@/lib/hub/roles";
import {
  ONBID_SOURCE_LABEL,
  ONBID_STATUSES,
  ONBID_STATUS_LABEL,
  formatOnbidDateTime,
  formatOnbidMoney,
  formatOnbidRatio,
  isOnbidDeadlinePassed,
  isOnbidDeadlineSoon,
  isOnbidUpcoming,
  onbidCollectOutcome,
  onbidCollectOutcomeLabel,
  type OnbidItemRecord,
  type OnbidSettings,
  type OnbidStatus,
} from "@/lib/hub/onbid-shared";

type TabId = OnbidStatus | "all";

const TABS: { id: TabId; label: string }[] = [
  { id: "new", label: "신규" },
  { id: "watch", label: "관심" },
  { id: "upcoming", label: "입찰예정" },
  { id: "excluded", label: "제외" },
  { id: "all", label: "전체" },
];

type Props = {
  items: OnbidItemRecord[];
  settings: OnbidSettings;
  mode: "mock" | "authenticated";
  apiKeyConfigured: boolean;
  apiKeyStatusLabel?: string;
  loadError?: string | null;
};

export function HubOnbid({
  items,
  settings,
  mode,
  apiKeyConfigured,
  apiKeyStatusLabel,
  loadError = null,
}: Props) {
  const { role } = useHubRole();
  const router = useRouter();
  const allowed = canAccessOnbid(role);
  const canCollect = canManageOnbidCollect(role);
  const [tab, setTab] = useState<TabId>("new");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [flash, setFlash] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!allowed) router.replace("/hub");
  }, [allowed, router]);

  if (!allowed) {
    return <p className="text-sm text-fg-muted">권한이 없습니다.</p>;
  }

  const collectOutcome = onbidCollectOutcome(settings);
  const collectLabel = onbidCollectOutcomeLabel(collectOutcome);

  const byTab = items.filter((item) => {
    if (tab === "all") return true;
    if (tab === "upcoming") {
      return item.status === "upcoming" || isOnbidUpcoming(item);
    }
    return item.status === tab;
  });

  const filtered = byTab.filter((item) =>
    matchesHubSearch(
      deferredQuery,
      item.title,
      item.orgNm,
      item.regionLabel,
      item.categoryLabel,
      item.assigneeMemo,
      ONBID_SOURCE_LABEL[item.source],
    ),
  );

  function runCollect() {
    startTransition(async () => {
      try {
        const res = await fetch("/api/hub/onbid/collect", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
        });
        const data = (await res.json()) as {
          ok?: boolean;
          message?: string;
          error?: string;
          alertSummary?: string;
        };
        const text = data.ok
          ? [data.message, data.alertSummary].filter(Boolean).join(" · ")
          : (data.error ?? data.message ?? "수집 실패");
        setFlash(text);
      } catch {
        const res = await collectOnbidItemsAction({}, new FormData());
        setFlash(res.message);
      }
      setTab("all");
      router.refresh();
    });
  }

  function changeStatus(id: string, status: OnbidStatus) {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", id);
      fd.set("status", status);
      const res = await updateOnbidStatusAction({}, fd);
      setFlash(res.message);
      router.refresh();
    });
  }

  function saveMemo(id: string, memo: string) {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("id", id);
      fd.set("memo", memo);
      const res = await updateOnbidMemoAction({}, fd);
      setFlash(res.message);
      router.refresh();
    });
  }

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
              온비드 공매/불용품
            </h1>
            <p className="max-w-xl text-base text-fg-muted">
              KAMCO 온비드 동산·차량 공매를 모읍니다. 초특가(감정가 대비 ≤50%
              또는 유찰 2회+)를 표시합니다. 나라장터 입찰과는 별도 모듈입니다.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/hub/bidding"
              className="rounded-md border border-line px-3 py-1.5 text-sm text-fg-muted transition-opacity hover:opacity-80"
            >
              나라장터 입찰
            </Link>
            <Link
              href="/hub/onbid/settings"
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

        <div
          className={`rounded-md border px-3 py-2 text-sm ${
            !apiKeyConfigured || collectOutcome === "failure"
              ? "border-red-400/50 text-red-400"
              : collectOutcome === "partial"
                ? "border-amber-500/50 text-amber-700 dark:text-amber-300"
                : "border-line text-fg-muted"
          }`}
          role="status"
        >
          <p>
            API 키:{" "}
            <strong className="text-fg">
              {apiKeyStatusLabel ??
                (apiKeyConfigured
                  ? "등록됨"
                  : "미등록 — Vercel Production에 ONBID_API_KEY 추가 후 Redeploy")}
            </strong>
            {" · "}
            지역{" "}
            {settings.regions.length > 0
              ? settings.regions.join(", ")
              : "전국"}
            {" · "}
            소스 {settings.sources.map((s) => ONBID_SOURCE_LABEL[s]).join(", ")}
            {settings.keywords.length > 0
              ? ` · 관심 ${settings.keywords.slice(0, 4).join(", ")}`
              : ""}
            {mode === "mock" ? " · 로그인 필요" : ""}
          </p>
          <p className="mt-1">
            최근 수집:{" "}
            {settings.lastCollectAt
              ? formatOnbidDateTime(settings.lastCollectAt)
              : "없음"}
            {collectLabel ? ` · ${collectLabel}` : ""}
            {settings.lastCollectMessage
              ? ` — ${settings.lastCollectMessage}`
              : ""}
          </p>
        </div>

        {loadError ? (
          <p className="text-sm text-red-400" role="alert">
            {loadError}
          </p>
        ) : null}
        {flash ? (
          <p className="text-sm text-fg" role="status">
            {flash}
          </p>
        ) : null}
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((t) => {
          const count =
            t.id === "all"
              ? items.length
              : t.id === "upcoming"
                ? items.filter(
                    (i) => i.status === "upcoming" || isOnbidUpcoming(i),
                  ).length
                : items.filter((i) => i.status === t.id).length;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md border px-3 py-1.5 text-sm transition-opacity ${
                tab === t.id
                  ? "border-accent text-accent"
                  : "border-line text-fg-muted hover:opacity-80"
              }`}
            >
              {t.label} {count}
            </button>
          );
        })}
      </div>

      <HubListSearch
        value={query}
        onChange={setQuery}
        placeholder="물건명·기관·지역·메모 검색"
      />

      <ul className="divide-y divide-line border-y border-line">
        {filtered.length === 0 ? (
          <li className="py-8 text-sm text-fg-muted">
            {apiKeyConfigured
              ? "표시할 물건이 없습니다. 설정을 확인한 뒤 「지금 즉시 수집」을 눌러 주세요."
              : "키가 없어 실수집할 수 없습니다. Vercel → Project → Settings → Environment Variables → Production에 ONBID_API_KEY 를 넣고 Redeploy 하세요. (값은 채팅에 붙이지 마세요)"}
          </li>
        ) : (
          filtered.map((item) => {
            const soon = isOnbidDeadlineSoon(item.bidEndAt);
            const passed = isOnbidDeadlinePassed(item.bidEndAt);
            return (
              <li key={item.id} className="space-y-2 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.isSuperDeal ? (
                        <span className="rounded border border-accent px-1.5 py-0.5 text-xs text-accent">
                          초특가
                        </span>
                      ) : null}
                      <span className="text-xs text-fg-muted">
                        {item.categoryLabel || ONBID_SOURCE_LABEL[item.source]}
                        {item.prptDivNm ? ` · ${item.prptDivNm}` : ""}
                      </span>
                    </div>
                    <p className="text-base font-medium text-fg">
                      {item.detailUrl ? (
                        <a
                          href={item.detailUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline-offset-2 hover:underline"
                        >
                          {item.title || "(제목 없음)"}
                        </a>
                      ) : (
                        item.title || "(제목 없음)"
                      )}
                    </p>
                    <p className="text-sm text-fg-muted">
                      {item.orgNm || "기관 미상"}
                      {item.regionLabel ? ` · ${item.regionLabel}` : ""}
                    </p>
                    <p className="text-sm text-fg">
                      감정 {formatOnbidMoney(item.apslEvlAmt)}
                      {" / "}
                      최저 {formatOnbidMoney(item.lowstBidPrc)}
                      {" · "}
                      비율 {formatOnbidRatio(item.bidRatio)}
                      {" · "}
                      유찰 {item.usbdNft}회
                      {item.pbctNsq != null ? ` · ${item.pbctNsq}회차` : ""}
                    </p>
                    <p
                      className={`text-sm ${
                        soon
                          ? "font-medium text-accent"
                          : passed
                            ? "text-fg-muted line-through"
                            : "text-fg-muted"
                      }`}
                    >
                      마감 {formatOnbidDateTime(item.bidEndAt)}
                      {soon ? " · 임박" : ""}
                      {item.pbctStatNm ? ` · ${item.pbctStatNm}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <select
                      className="rounded-md border border-line bg-transparent px-2 py-1 text-sm text-fg"
                      value={item.status}
                      disabled={pending || mode !== "authenticated"}
                      onChange={(e) =>
                        changeStatus(item.id, e.target.value as OnbidStatus)
                      }
                    >
                      {ONBID_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {ONBID_STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                    <form
                      className="flex gap-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const fd = new FormData(e.currentTarget);
                        saveMemo(item.id, String(fd.get("memo") ?? ""));
                      }}
                    >
                      <input
                        name="memo"
                        defaultValue={item.assigneeMemo}
                        placeholder="메모"
                        disabled={pending || mode !== "authenticated"}
                        className="w-36 rounded-md border border-line bg-transparent px-2 py-1 text-sm text-fg"
                      />
                      <button
                        type="submit"
                        disabled={pending || mode !== "authenticated"}
                        className="rounded-md border border-line px-2 py-1 text-xs text-fg-muted disabled:opacity-40"
                      >
                        저장
                      </button>
                    </form>
                  </div>
                </div>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}
