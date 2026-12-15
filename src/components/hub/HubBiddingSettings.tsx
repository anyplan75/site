"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  saveBidCompanyProfileAction,
  saveBidSettingsAction,
} from "@/app/hub/bidding/actions";
import {
  canAccessBidding,
  canManageBiddingCollect,
} from "@/lib/hub/roles";
import {
  BID_BIZ_LABEL,
  BID_BIZ_TYPES,
  BID_HQ_REGION_CODE,
  BID_HQ_REGION_LABEL,
  BID_REGION_OPTIONS,
  formatBidDateTime,
  type BidSettings,
} from "@/lib/hub/bidding-shared";

type BidCompanyProfile = {
  companyName: string;
  capabilities: string;
  licenses: string;
  regions: string;
  notes: string;
};

type Props = {
  settings: BidSettings;
  profile: BidCompanyProfile;
  mode: "mock" | "authenticated";
  apiKeyConfigured: boolean;
  loadError?: string | null;
  /** 서버에서만 조립 — 클라 모듈에 프리셋 상수 두지 않음 */
  purposeBusinessText: string;
  purposeKeywordsPreset: string[];
};

export function HubBiddingSettings({
  settings,
  profile,
  mode,
  apiKeyConfigured,
  loadError = null,
  purposeBusinessText,
  purposeKeywordsPreset,
}: Props) {
  const { role } = useHubRole();
  const router = useRouter();
  const allowed = canAccessBidding(role);
  const canEdit = canManageBiddingCollect(role) && mode === "authenticated";
  const [state, action, pending] = useActionState(saveBidSettingsAction, {});
  const [profileState, profileAction, profilePending] = useActionState(
    saveBidCompanyProfileAction,
    {},
  );
  const [regionCodes, setRegionCodes] = useState<string[]>(() =>
    settings.regions.length > 0 ? settings.regions : [BID_HQ_REGION_CODE],
  );
  const [keywordsText, setKeywordsText] = useState(() =>
    (settings.keywords.length > 0
      ? settings.keywords
      : purposeKeywordsPreset
    ).join("\n"),
  );

  useEffect(() => {
    if (!allowed) router.replace("/hub");
  }, [allowed, router]);

  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);

  function applyHqPurposePreset() {
    setRegionCodes([BID_HQ_REGION_CODE]);
    setKeywordsText(purposeKeywordsPreset.join("\n"));
  }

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
          본점({BID_HQ_REGION_LABEL} 전체·제주·서귀포)과 목적사업 키워드로
          「제주」·「전국(제주참여가능)」 두 목록을 모읍니다. 키워드·업종은
          같고 지역만 다릅니다. 무제한 전국 수집은 하지 않습니다. 조회기간은
          API 한도상 최대 7일입니다.
        </p>
        <p className="text-xs text-fg-muted leading-relaxed">
          목적사업: {purposeBusinessText}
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
        {canEdit ? (
          <div className="rounded-md border border-line px-3 py-3 space-y-2">
            <p className="text-sm font-medium text-fg">프리셋</p>
            <p className="text-xs text-fg-muted">
              본점 권역({BID_HQ_REGION_LABEL} 전체) + 목적사업 키워드를 한 번에
              채웁니다. 저장 버튼을 눌러야 DB에 반영됩니다.
            </p>
            <button
              type="button"
              onClick={applyHqPurposePreset}
              className="rounded-md border border-accent px-3 py-1.5 text-sm text-accent transition-opacity hover:opacity-80"
            >
              목적사업·제주도 본점 적용
            </button>
          </div>
        ) : null}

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
            참가제한지역
          </legend>
          <p className="text-xs text-fg-muted">
            <strong className="text-fg">
              기본: {BID_HQ_REGION_LABEL}(코드 {BID_HQ_REGION_CODE})
            </strong>
            — 「제주」목록용(제주·서귀포). 「전국(제주참여가능)」은 같은
            키워드로 별도 수집합니다. 지역을 비우면 제주도로 강제됩니다.
          </p>
          <p className="text-xs text-fg-muted">
            현재 선택:{" "}
            {regionCodes.length === 0
              ? `${BID_HQ_REGION_LABEL} (미선택 시 강제)`
              : regionCodes
                  .map(
                    (c) =>
                      BID_REGION_OPTIONS.find((r) => r.code === c)?.label ?? c,
                  )
                  .join(", ")}
          </p>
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
                  checked={regionCodes.includes(r.code)}
                  onChange={(e) => {
                    setRegionCodes((prev) =>
                      e.target.checked
                        ? [...prev, r.code]
                        : prev.filter((c) => c !== r.code),
                    );
                  }}
                />
                {r.label}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="block space-y-2">
          <span className="text-sm font-medium text-fg">
            포함 키워드 (줄 또는 쉼표) · 목적사업
          </span>
          <textarea
            name="keywords"
            rows={6}
            disabled={!canEdit}
            value={keywordsText}
            onChange={(e) => setKeywordsText(e.target.value)}
            placeholder={purposeKeywordsPreset.slice(0, 5).join("\n")}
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

      <section className="space-y-4 border-t border-line pt-8">
        <h2 className="text-xl font-medium text-fg">비민감 자격 프로필</h2>
        <p className="text-sm text-fg-muted">
          면허·역량·가능지역 텍스트만 저장합니다. 사업자등록증·통장 등 파일은
          올리지 마세요.
        </p>
        {profileState.error ? (
          <p className="text-sm text-red-400">{profileState.error}</p>
        ) : null}
        {profileState.message ? (
          <p className="text-sm text-fg-muted">{profileState.message}</p>
        ) : null}
        <form action={profileAction} className="space-y-4">
          <label className="block space-y-1 text-sm">
            <span className="text-fg">상호</span>
            <input
              name="companyName"
              disabled={!canEdit}
              defaultValue={profile.companyName}
              className="w-full rounded-md border border-line bg-transparent px-3 py-2 outline-none focus:border-accent disabled:opacity-50"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-fg">역량</span>
            <textarea
              name="capabilities"
              rows={3}
              disabled={!canEdit}
              defaultValue={profile.capabilities}
              className="w-full rounded-md border border-line bg-transparent px-3 py-2 outline-none focus:border-accent disabled:opacity-50"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-fg">면허·자격</span>
            <textarea
              name="licenses"
              rows={2}
              disabled={!canEdit}
              defaultValue={profile.licenses}
              className="w-full rounded-md border border-line bg-transparent px-3 py-2 outline-none focus:border-accent disabled:opacity-50"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-fg">가능 지역</span>
            <textarea
              name="regionsText"
              rows={2}
              disabled={!canEdit}
              defaultValue={
                profile.regions.trim()
                  ? profile.regions
                  : "제주특별자치도(제주·서귀포)"
              }
              className="w-full rounded-md border border-line bg-transparent px-3 py-2 outline-none focus:border-accent disabled:opacity-50"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-fg">메모</span>
            <textarea
              name="notes"
              rows={2}
              disabled={!canEdit}
              defaultValue={profile.notes}
              className="w-full rounded-md border border-line bg-transparent px-3 py-2 outline-none focus:border-accent disabled:opacity-50"
            />
          </label>
          {canEdit ? (
            <button
              type="submit"
              disabled={profilePending}
              className="rounded-md border border-accent px-4 py-2 text-sm text-accent disabled:opacity-40"
            >
              {profilePending ? "저장 중…" : "자격 프로필 저장"}
            </button>
          ) : null}
        </form>
      </section>
    </div>
  );
}
