"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_SOURCE_LABEL,
  DOCUMENT_SOURCE_TYPES,
  HUB_VISIBILITIES,
  HUB_VISIBILITY_LABEL,
  isDocumentCategory,
  type DocumentSourceType,
  type HubDocumentRecord,
  type HubVisibility,
} from "@/lib/hub/document-shared";
import { HUB_DOCS_MAX_BYTES } from "@/lib/hub/doc-storage";
import {
  createHubDocumentAction,
  updateHubDocumentAction,
  type DocumentFormState,
} from "@/app/hub/docs/actions";

type HubDocumentFormProps =
  | { mode: "create"; defaultCategory?: string }
  | { mode: "edit"; document: HubDocumentRecord };

function formatBytes(n: number | null): string {
  if (n == null || !Number.isFinite(n) || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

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
  const initialCategory =
    doc?.category ??
    (props.mode === "create" && props.defaultCategory
      ? props.defaultCategory
      : "일반");
  const knownInitial = isDocumentCategory(initialCategory);
  const [categoryChoice, setCategoryChoice] = useState<string>(
    knownInitial ? initialCategory : "__custom__",
  );
  const [customCategory, setCustomCategory] = useState(
    knownInitial ? "" : initialCategory,
  );
  const [sourceType, setSourceType] =
    useState<DocumentSourceType>(defaultSource);
  const [clearStorage, setClearStorage] = useState(false);
  const hasStoredFile = Boolean(doc?.storagePath) && !clearStorage;
  const maxMb = Math.round(HUB_DOCS_MAX_BYTES / (1024 * 1024));
  const categoryValue =
    categoryChoice === "__custom__"
      ? customCategory.trim() || "일반"
      : categoryChoice;

  return (
    <form action={formAction} className="mx-auto max-w-2xl space-y-6">
      {isEdit ? <input type="hidden" name="id" value={doc!.id} /> : null}
      {clearStorage ? (
        <input type="hidden" name="clearStorage" value="1" />
      ) : null}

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

      <input type="hidden" name="category" value={categoryValue} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="doc-category" className="block text-sm text-fg">
            분류
          </label>
          <select
            id="doc-category"
            value={categoryChoice}
            onChange={(e) => setCategoryChoice(e.target.value)}
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          >
            {DOCUMENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            <option value="__custom__">기타 (직접 입력)</option>
          </select>
          {categoryChoice === "__custom__" ? (
            <input
              id="doc-category-custom"
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              maxLength={80}
              className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
              placeholder="예: 현장, 연락처…"
              aria-label="기타 분류 이름"
            />
          ) : (
            <p className="text-xs text-fg-muted">
              서식·증명·회사양식·로고는 목록 탭에서 바로 찾을 수 있습니다.
            </p>
          )}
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
            value={sourceType}
            onChange={(e) =>
              setSourceType(e.target.value as DocumentSourceType)
            }
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
          >
            {DOCUMENT_SOURCE_TYPES.map((t) => (
              <option key={t} value={t}>
                {DOCUMENT_SOURCE_LABEL[t]}
              </option>
            ))}
          </select>
        </div>

        {sourceType === "link" ? (
          <div className="space-y-2">
            <label htmlFor="doc-url" className="block text-sm text-fg">
              웹 주소 (선택)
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
        ) : (
          <div className="space-y-2 sm:col-span-2">
            <label htmlFor="doc-file" className="block text-sm text-fg">
              파일 업로드
            </label>
            {hasStoredFile ? (
              <div className="rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg">
                <p>
                  현재 파일:{" "}
                  <span className="text-accent">
                    {doc!.fileName || "저장된 파일"}
                  </span>
                  {doc!.byteSize ? (
                    <span className="text-fg-muted">
                      {" "}
                      ({formatBytes(doc!.byteSize)})
                    </span>
                  ) : null}
                </p>
                <button
                  type="button"
                  className="mt-2 text-xs text-fg-muted underline-offset-2 hover:underline"
                  onClick={() => setClearStorage(true)}
                >
                  저장된 파일 제거
                </button>
              </div>
            ) : null}
            <input
              id="doc-file"
              name="file"
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.txt,.csv,.jpg,.jpeg,.png,.webp,.gif,.mp4,.mp3,.wav,application/pdf,image/*,text/plain,text/csv"
              className="block w-full text-sm text-fg file:mr-3 file:rounded-md file:border file:border-line file:bg-bg-elevated file:px-3 file:py-1.5 file:text-sm file:text-fg"
            />
            <p className="text-xs text-fg-muted">
              PDF·Office·이미지·ZIP 등, 최대 {maxMb}MB. 새 파일을 고르면 기존
              Storage 파일을 교체합니다.
            </p>
            <div className="space-y-2 pt-2">
              <label htmlFor="doc-url-file" className="block text-sm text-fg">
                또는 외부 파일 주소 (선택)
              </label>
              <input
                id="doc-url-file"
                name="url"
                type="url"
                defaultValue={doc?.url ?? ""}
                maxLength={2000}
                className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
                placeholder="https://drive.google.com/…"
              />
              <p className="text-xs text-fg-muted">
                Google Drive 등 외부 공유 링크를 쓸 때도 여기에 넣습니다.
              </p>
            </div>
          </div>
        )}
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
