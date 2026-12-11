"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useHubRole } from "@/components/hub/HubRoleContext";
import { saveBidSettingsAction } from "@/app/hub/bidding/actions";
import {
  canAccessBidding,
  canManageBiddingCollect,
} from "@/lib/hub/roles";
import {
  BID_BIZ_LABEL,
  BID_BIZ_TYPES,
  BID_REGION_OPTIONS,
  formatBidDateTime,
  type BidSettings,
} from "@/lib/hub/bidding-shared";

type Props = {
  settings: BidSettings;
  mode: "mock" | "authenticated";
  apiKeyConfigured: boolean;
  loadError?: string | null;
};

export function HubBiddingSettings({
  settings,
  mode,
  apiKeyConfigured,
  loadError = null,
}: Props) {
  const { role } = useHubRole();
  const router = useRouter();
  const allowed = canAccessBidding(role);
  const canEdit = canManageBiddingCollect(role) && mode === "authenticated";
  const [state, action, pending] = useActionState(saveBidSettingsAction, {});

  useEffect(() => {
    if (!allowed) router.replace("/hub");
  }, [allowed, router]);

  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);

  if (!allowed) {
    return (
      <p className="text-sm text-fg-muted">권한이 없습니다.</p>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="space-y-2">
        <p className="text-sm">
          <Link
            href="/hub/bidding"
            className="text-fg-muted underline-offset-2 hover:underline"
          >
            ← 입찰
          </Link>
        </p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          수집 설정
        </h1>
        <p className="text-base text-fg-muted">
          지역·키워드로 나라장터 PPSSrch를 조회합니다. 조회기간은 API 한도상
          최대 7일입니다.
        </p>
        <p className="text-xs text-fg-muted">
          NARAJANGTEO_API_KEY: {apiKeyConfigured ? "등록됨" : "미등록"} · 최근
          수집{" "}
          {settings.lastCollectAt
            ? formatBidDateTime(settings.lastCollectAt)
            : "없음"}
        </p>
        {loadError ? (
          <p className="text-sm text-red-400" role="alert">
            {loadError}
          </p>
        ) : null}
        {state.error ? (
          <p className="text-sm text-red-400" role="alert">
            {state.error}
          </p>
        ) : null}
        {state.message ? (
          <p className="text-sm text-fg-muted" role="status">
            {state.message}
          </p>
        ) : null}
      </header>

      <form action={action} className="space-y-8">
        <fieldset className="space-y-3" disabled={!canEdit}>
          <legend className="text-sm font-medium text-fg">업무구분</legend>
          <div className="flex flex-wrap gap-3">
            {BID_BIZ_TYPES.map((b) => (
              <label key={b} className="flex items-center gap-2 text-sm text-fg">
                <input
                  type="checkbox"
                  name="bizTypes"
                  value={b}
                  defaultChecked={settings.bizTypes.includes(b)}
                />
                {BID_BIZ_LABEL[b]}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-3" disabled={!canEdit}>
          <legend className="text-sm font-medium text-fg">
            참가제한지역 (비우면 전국)
          </legend>
          <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
            {BID_REGION_OPTIONS.filter((r) => r.code !== "00").map((r) => (
              <label
                key={r.code}
                className="flex items-center gap-2 text-sm text-fg"
              >
                <input
                  type="checkbox"
                  name="regions"
                  value={r.code}
                  defaultChecked={settings.regions.includes(r.code)}
                />
                {r.label}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="block space-y-2">
          <span className="text-sm font-medium text-fg">
            포함 키워드 (줄 또는 쉼표)
          </span>
          <textarea
            name="keywords"
            rows={3}
            disabled={!canEdit}
            defaultValue={settings.keywords.join("\n")}
            placeholder={"영상\n음향\nLED"}
            className="w-full rounded-md border border-line bg-transparent px-3 py-2 text-sm text-fg outline-none focus:border-accent disabled:opacity-50"
          />
        </label>

        <label className="block space-y-2">
          <span className="text-sm font-medium text-fg">제외 키워드</span>
          <textarea
            name="excludeKeywords"
            rows={2}
            disabled={!canEdit}
            defaultValue={settings.excludeKeywords.join("\n")}
            className="w-full rounded-md border border-line bg-transparent px-3 py-2 text-sm text-fg outline-none focus:border-accent disabled:opacity-50"
          />
        </label>

        <label className="block space-y-2">
          <span className="text-sm font-medium text-fg">
            조회 일수 (1~7, 공고게시일시)
          </span>
          <input
            type="number"
            name="lookbackDays"
            min={1}
            max={7}
            disabled={!canEdit}
            defaultValue={settings.lookbackDays}
            className="w-28 rounded-md border border-line bg-transparent px-3 py-2 text-sm text-fg outline-none focus:border-accent disabled:opacity-50"
          />
        </label>

        {canEdit ? (
          <button
            type="submit"
            disabled={pending}
            className="rounded-md border border-accent px-4 py-2 text-sm text-accent transition-opacity hover:opacity-80 disabled:opacity-40"
          >
            {pending ? "저장 중…" : "설정 저장"}
          </button>
        ) : (
          <p className="text-sm text-fg-muted">
            {mode !== "authenticated"
              ? "Auth 연결 후 관리자가 저장할 수 있습니다."
              : "설정 변경은 관리자만 가능합니다."}
          </p>
        )}
      </form>
    </div>
  );
}
