"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useHubRole } from "@/components/hub/HubRoleContext";
import { saveOnbidSettingsAction } from "@/app/hub/onbid/actions";
import {
  canAccessOnbid,
  canManageOnbidCollect,
} from "@/lib/hub/roles";
import {
  ONBID_DEFAULT_REGION,
  ONBID_PRPT_DIV_OPTIONS,
  ONBID_SOURCES,
  ONBID_SOURCE_LABEL,
  formatOnbidDateTime,
  type OnbidSettings,
  type OnbidSource,
} from "@/lib/hub/onbid-shared";

type Props = {
  settings: OnbidSettings;
  apiKeyConfigured: boolean;
  apiKeyStatusLabel?: string;
  loadError?: string | null;
};

export function HubOnbidSettings({
  settings,
  apiKeyConfigured,
  apiKeyStatusLabel,
  loadError = null,
}: Props) {
  const { role } = useHubRole();
  const router = useRouter();
  const allowed = canAccessOnbid(role);
  const canEdit = canManageOnbidCollect(role);
  const [state, action, pending] = useActionState(saveOnbidSettingsAction, {
    ok: false,
    message: "",
  });
  const [regionMode, setRegionMode] = useState<"jeju" | "nationwide">(
    settings.regions.length === 0 ? "nationwide" : "jeju",
  );
  const [sources, setSources] = useState<OnbidSource[]>(settings.sources);
  const [prptCds, setPrptCds] = useState<string[]>(settings.prptDivCds);

  useEffect(() => {
    if (!allowed) router.replace("/hub");
  }, [allowed, router]);

  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);

  if (!allowed) {
    return <p className="text-sm text-fg-muted">권한이 없습니다.</p>;
  }

  function toggleSource(s: OnbidSource) {
    setSources((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s],
    );
  }

  function togglePrpt(code: string) {
    setPrptCds((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code],
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="space-y-2">
        <p className="text-sm">
          <Link
            href="/hub/onbid"
            className="text-fg-muted underline-offset-2 hover:underline"
          >
            ← 온비드
          </Link>
        </p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          온비드 수집 설정
        </h1>
        <p className="text-base text-fg-muted">
          기본 지역은 제주입니다. 전국으로 바꾸면 지역 필터 없이 조회합니다.
          관심·제외 키워드와 동산/차량/(선택)불용품 소스를 고를 수 있습니다.
        </p>
        <p className="text-xs text-fg-muted">
          API 키:{" "}
          {apiKeyStatusLabel ??
            (apiKeyConfigured
              ? "등록됨"
              : "미등록 — Production ONBID_API_KEY + Redeploy")}{" "}
          · 최근 수집{" "}
          {settings.lastCollectAt
            ? formatOnbidDateTime(settings.lastCollectAt)
            : "없음"}
        </p>
        {loadError ? (
          <p className="text-sm text-red-400" role="alert">
            {loadError}
          </p>
        ) : null}
        {state.message ? (
          <p
            className={`text-sm ${state.ok ? "text-fg" : "text-red-400"}`}
            role="status"
          >
            {state.message}
          </p>
        ) : null}
      </header>

      <form action={action} className="space-y-6">
        <fieldset className="space-y-2" disabled={!canEdit || pending}>
          <legend className="text-sm font-medium text-fg">지역</legend>
          <label className="flex items-center gap-2 text-sm text-fg">
            <input
              type="radio"
              name="regionMode"
              value="jeju"
              checked={regionMode === "jeju"}
              onChange={() => setRegionMode("jeju")}
            />
            제주특별자치도 (기본)
          </label>
          <label className="flex items-center gap-2 text-sm text-fg">
            <input
              type="radio"
              name="regionMode"
              value="nationwide"
              checked={regionMode === "nationwide"}
              onChange={() => setRegionMode("nationwide")}
            />
            전국
          </label>
          {regionMode === "jeju" ? (
            <input type="hidden" name="regions" value={ONBID_DEFAULT_REGION} />
          ) : null}
        </fieldset>

        <fieldset className="space-y-2" disabled={!canEdit || pending}>
          <legend className="text-sm font-medium text-fg">수집 소스</legend>
          {ONBID_SOURCES.map((s) => (
            <label key={s} className="flex items-center gap-2 text-sm text-fg">
              <input
                type="checkbox"
                checked={sources.includes(s)}
                onChange={() => toggleSource(s)}
              />
              {ONBID_SOURCE_LABEL[s]}
              {s === "disuse" ? " (선택·정부재산 목록)" : ""}
              {s === "vehicle" ? " (별도 활용신청)" : ""}
            </label>
          ))}
          <input type="hidden" name="sources" value={sources.join(",")} />
          <p className="text-xs text-fg-muted">
            차량은 동산과 다른 OpenAPI(
            <span className="font-mono">OnbidCarListSrvc2</span>
            )라서 공공데이터포털에서 「차세대 온비드 차량 물건목록」활용신청·승인이
            따로 필요합니다. 승인 전 403이 나면 차량 체크를 끄면 동산만 안정
            수집되고, 전체 「실패」로 표시하지 않습니다.
          </p>
        </fieldset>

        <fieldset className="space-y-2" disabled={!canEdit || pending}>
          <legend className="text-sm font-medium text-fg">재산유형</legend>
          <div className="flex flex-wrap gap-3">
            {ONBID_PRPT_DIV_OPTIONS.map((o) => (
              <label
                key={o.code}
                className="flex items-center gap-1.5 text-sm text-fg"
              >
                <input
                  type="checkbox"
                  checked={prptCds.includes(o.code)}
                  onChange={() => togglePrpt(o.code)}
                />
                {o.label}
              </label>
            ))}
          </div>
          <input type="hidden" name="prptDivCds" value={prptCds.join(",")} />
        </fieldset>

        <label className="block space-y-1">
          <span className="text-sm font-medium text-fg">관심 키워드</span>
          <textarea
            name="keywords"
            rows={4}
            disabled={!canEdit || pending}
            defaultValue={settings.keywords.join("\n")}
            placeholder="한 줄 또는 쉼표로 구분 (비우면 전부 저장)"
            className="w-full rounded-md border border-line bg-transparent px-3 py-2 text-sm text-fg"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sm font-medium text-fg">제외 키워드</span>
          <textarea
            name="excludeKeywords"
            rows={3}
            disabled={!canEdit || pending}
            defaultValue={settings.excludeKeywords.join("\n")}
            placeholder="포함되면 저장하지 않음"
            className="w-full rounded-md border border-line bg-transparent px-3 py-2 text-sm text-fg"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sm font-medium text-fg">수의계약 조회</span>
          <select
            name="pvctTrgtYn"
            disabled={!canEdit || pending}
            defaultValue={settings.pvctTrgtYn}
            className="w-full rounded-md border border-line bg-transparent px-3 py-2 text-sm text-fg"
          >
            <option value="N">불가(N) — 일반 입찰</option>
            <option value="Y">가능(Y)</option>
          </select>
        </label>

        <button
          type="submit"
          disabled={!canEdit || pending}
          className="rounded-md border border-accent px-4 py-2 text-sm text-accent disabled:opacity-40"
        >
          {pending ? "저장 중…" : "설정 저장"}
        </button>
      </form>
    </div>
  );
}
