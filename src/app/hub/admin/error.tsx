"use client";

import Link from "next/link";
import { useEffect } from "react";

/** /hub/admin 구간 에러 — 검은 전역 화면 대신 허브 안에서 복구 */
export default function HubAdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[hub/admin]", error.digest ?? error.message);
  }, [error]);

  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
        관리 화면 오류
      </h1>
      <p className="max-w-xl text-base leading-relaxed text-fg-muted">
        멤버·역할 관리를 불러오지 못했습니다. 잠시 후 다시 시도하거나 허브
        홈으로 돌아가 주세요.
      </p>
      {error.digest ? (
        <p className="font-mono text-xs text-fg-muted">코드: {error.digest}</p>
      ) : null}
      <div className="flex flex-wrap gap-3 text-sm">
        <button
          type="button"
          onClick={reset}
          className="rounded-md border border-line px-3 py-1.5 text-fg transition-colors hover:border-accent hover:text-accent"
        >
          다시 시도
        </button>
        <Link
          href="/hub"
          className="rounded-md px-3 py-1.5 text-accent transition-opacity hover:opacity-80"
        >
          허브 홈으로
        </Link>
      </div>
    </div>
  );
}
