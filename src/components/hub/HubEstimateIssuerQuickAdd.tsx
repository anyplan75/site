"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import {
  createEstimateIssuerAction,
  type EstimateFormState,
} from "@/app/hub/estimates/actions";

const initial: EstimateFormState = {};

/** 대비견적용 타 사업자를 목록에 바로 추가 */
export function HubEstimateIssuerQuickAdd() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(
    createEstimateIssuerAction,
    initial,
  );

  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);

  return (
    <div className="rounded-md border border-line p-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="text-sm text-accent"
      >
        {open ? "공급자 추가 닫기" : "대비견적 사업자 추가"}
      </button>
      {open ? (
        <form action={action} className="mt-3 grid gap-3 sm:grid-cols-2">
          {state.error ? (
            <p className="sm:col-span-2 text-sm text-red-600">{state.error}</p>
          ) : null}
          {state.ok ? (
            <p className="sm:col-span-2 text-sm text-accent">
              저장했습니다. 페이지를 새로고침하면 목록에 보입니다.
            </p>
          ) : null}
          <label className="block space-y-1 text-sm sm:col-span-2">
            <span className="text-fg-muted">상호 *</span>
            <input
              name="displayName"
              required
              className="w-full rounded-md border border-line bg-bg px-3 py-2"
              placeholder="타 사업자 상호"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-fg-muted">대표</span>
            <input
              name="representative"
              className="w-full rounded-md border border-line bg-bg px-3 py-2"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-fg-muted">사업자등록번호</span>
            <input
              name="bizNo"
              className="w-full rounded-md border border-line bg-bg px-3 py-2"
            />
          </label>
          <label className="block space-y-1 text-sm sm:col-span-2">
            <span className="text-fg-muted">사업장 주소</span>
            <input
              name="address"
              className="w-full rounded-md border border-line bg-bg px-3 py-2"
            />
          </label>
          <label className="block space-y-1 text-sm sm:col-span-2">
            <span className="text-fg-muted">업태/종목</span>
            <input
              name="bizType"
              className="w-full rounded-md border border-line bg-bg px-3 py-2"
            />
          </label>
          <label className="block space-y-1 text-sm sm:col-span-2">
            <span className="text-fg-muted">연락처</span>
            <input
              name="contact"
              className="w-full rounded-md border border-line bg-bg px-3 py-2"
            />
          </label>
          <input type="hidden" name="validityNote" value="견적일로부터 30일  |  결제조건: 협의" />
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={pending}
              className="rounded-md border border-accent px-3 py-1.5 text-sm text-accent disabled:opacity-60"
            >
              {pending ? "저장 중…" : "사업자 저장"}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
