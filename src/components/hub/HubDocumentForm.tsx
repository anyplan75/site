"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  DOCUMENT_SOURCE_LABEL,
  DOCUMENT_SOURCE_TYPES,
  HUB_VISIBILITIES,
  HUB_VISIBILITY_LABEL,
  type DocumentSourceType,
  type HubDocumentRecord,
  type HubVisibility,
} from "@/lib/hub/document-shared";
import {
  createHubDocumentAction,
  updateHubDocumentAction,
  type DocumentFormState,
} from "@/app/hub/docs/actions";

type HubDocumentFormProps =
  | { mode: "create" }
  | { mode: "edit"; document: HubDocumentRecord };

export function HubDocumentForm(props: HubDocumentFormProps) {
  const isEdit = props.mode === "edit";
  const action = isEdit ? updateHubDocumentAction : createHubDocumentAction;
  const [state, formAction, pending] = useActionState<
    DocumentFormState,
    FormData
  >(action, {});

  const doc = isEdit ? props.document : null;
  const defaultVisibility: HubVisibility = doc?.visibility ?? "internal";
  const defaultSource: DocumentSourceType = doc?.sourceType ?? "link";

  return (
    <form action={formAction} className="mx-auto max-w-2xl space-y-6">
      {isEdit ? <input type="hidden" name="id" value={doc!.id} /> : null}

      <div className="space-y-2">
        <label htmlFor="doc-title" className="block text-sm text-fg">
          제목
        </label>
        <input
          id="doc-title"
          name="title"
          required
          defaultValue={doc?.title ?? ""}
          maxLength={200}
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-fg outline-none focus:border-accent"
          placeholder="예: 브랜드 가이드 (로고·색)"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="doc-summary" className="block text-sm text-fg">
          요약
        </label>
        <textarea
          id="doc-summary"
          name="summary"
          rows={4}
          defaultValue={doc?.summary ?? ""}
          maxLength={2000}
          className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm leading-relaxed text-fg outline-none focus:border-accent"
          placeholder="한두 문장으로 어떤 문서인지 적어 주세요."
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="doc-category" className="block text-sm text-fg">
            분류
          </label>
          <input
            id="doc-category"
            name="category"
            defaultValue={doc?.category ?? "일반"}
            maxLength={80}
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
            placeholder="브랜드, 현장, 영업…"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="doc-visibility" className="block text-sm text-fg">
            공개 범위
          </label>
          <select
            id="doc-visibility"
            name="visibility"
            defaultValue={defaultVisibility}
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          >
            {HUB_VISIBILITIES.map((v) => (
              <option key={v} value={v}>
                {HUB_VISIBILITY_LABEL[v]}
              </option>
            ))}
          </select>
          <p className="text-xs text-fg-muted">
            파트너는 「전체」「파트너」만 볼 수 있습니다.
          </p>
        </div>

        <div className="space-y-2">
          <label htmlFor="doc-source" className="block text-sm text-fg">
            종류
          </label>
          <select
            id="doc-source"
            name="sourceType"
            defaultValue={defaultSource}
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          >
            {DOCUMENT_SOURCE_TYPES.map((t) => (
              <option key={t} value={t}>
                {DOCUMENT_SOURCE_LABEL[t]}
              </option>
            ))}
          </select>
          <p className="text-xs text-fg-muted">
            Drive·Storage 업로드는 후속입니다. 지금은 열 수 있는 주소를
            넣어 주세요.
          </p>
        </div>

        <div className="space-y-2">
          <label htmlFor="doc-url" className="block text-sm text-fg">
            주소 (선택)
          </label>
          <input
            id="doc-url"
            name="url"
            type="url"
            defaultValue={doc?.url ?? ""}
            maxLength={2000}
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
            placeholder="https://…"
          />
        </div>
      </div>

      {state.error ? (
        <p className="text-sm text-red-400" role="alert">
          {state.error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md border border-accent bg-accent/10 px-4 py-2 text-sm text-accent transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "저장 중…" : isEdit ? "수정 저장" : "문서 등록"}
        </button>
        <Link
          href={isEdit ? `/hub/docs/${doc!.id}` : "/hub/docs"}
          className="text-sm text-fg-muted transition-opacity hover:opacity-80"
        >
          취소
        </Link>
      </div>
    </form>
  );
}
