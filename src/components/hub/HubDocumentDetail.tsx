"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  DOCUMENT_SOURCE_LABEL,
  HUB_VISIBILITY_LABEL,
  type HubDocumentRecord,
} from "@/lib/hub/document-shared";
import { canManageContent } from "@/lib/hub/roles";
import {
  deleteHubDocumentAction,
  type DocumentFormState,
} from "@/app/hub/docs/actions";

type HubDocumentDetailProps = {
  document: HubDocumentRecord;
  mode: "mock" | "authenticated";
};

export function HubDocumentDetail({
  document: doc,
  mode,
}: HubDocumentDetailProps) {
  const { role } = useHubRole();
  const [state, formAction, pending] = useActionState<
    DocumentFormState,
    FormData
  >(deleteHubDocumentAction, {});

  return (
    <article className="mx-auto max-w-2xl space-y-8">
      <div className="space-y-3">
        <Link
          href="/hub/docs"
          className="text-sm text-accent transition-opacity hover:opacity-80"
        >
          ← 문서 목록
        </Link>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-fg-muted">
          <span>{doc.category}</span>
          <span>{HUB_VISIBILITY_LABEL[doc.visibility]}</span>
          <span>{DOCUMENT_SOURCE_LABEL[doc.sourceType]}</span>
          <time dateTime={doc.updated}>갱신 {doc.updated}</time>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          {doc.title}
        </h1>
        {canManageContent(role) && mode === "authenticated" ? (
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href={`/hub/docs/${doc.id}/edit`}
              className="text-sm text-accent transition-opacity hover:opacity-80"
            >
              수정
            </Link>
            <form action={formAction}>
              <input type="hidden" name="id" value={doc.id} />
              <button
                type="submit"
                disabled={pending}
                className="text-sm text-fg-muted transition-opacity hover:opacity-80 disabled:opacity-50"
                onClick={(e) => {
                  if (!window.confirm("이 문서를 삭제할까요?")) {
                    e.preventDefault();
                  }
                }}
              >
                {pending ? "삭제 중…" : "삭제"}
              </button>
            </form>
          </div>
        ) : null}
        {state.error ? (
          <p className="text-sm text-red-400" role="alert">
            {state.error}
          </p>
        ) : null}
      </div>

      {doc.summary ? (
        <p className="text-base leading-relaxed text-fg-muted">{doc.summary}</p>
      ) : null}

      {doc.url ? (
        <p>
          <a
            href={doc.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent transition-opacity hover:opacity-80"
          >
            {doc.sourceType === "file" ? "파일 열기" : "링크 열기"} →
          </a>
        </p>
      ) : (
        <p className="text-sm text-fg-muted">
          연결된 주소가 없습니다. Drive 연동 후 파일을 붙일 수 있습니다.
        </p>
      )}
    </article>
  );
}
