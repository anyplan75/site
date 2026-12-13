"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  useHubRole,
  useHubTabAccess,
} from "@/components/hub/HubRoleContext";
import { useHubAppMode } from "@/components/hub/useHubAppMode";
import { HubLogoPreview } from "@/components/hub/HubLogoPreview";
import {
  brandLogoEpsFileName,
  brandLogoEpsPath,
  brandLogoPngFileName,
  brandLogoPngPath,
  resolveBrandLogoSlug,
} from "@/lib/hub/brand-logo-assets";
import {
  DOCUMENT_CATEGORY_EMPHASIS,
  DOCUMENT_SOURCE_LABEL,
  HUB_VISIBILITY_LABEL,
  type HubDocumentRecord,
} from "@/lib/hub/document-shared";
import { HubDocumentPermissions } from "@/components/hub/HubDocumentPermissions";
import { canManageContent, canManagePermissions } from "@/lib/hub/roles";
import type { HubMemberRow } from "@/lib/hub/member-rows";
import type { HubDocumentPermissionEntry } from "@/lib/hub/document-permissions-shared";
import {
  deleteHubDocumentAction,
  type DocumentFormState,
} from "@/app/hub/docs/actions";

type HubDocumentDetailProps = {
  document: HubDocumentRecord;
  mode: "mock" | "authenticated";
  /** 서버 can_edit_hub_document 결과 (없으면 탭 수정만) */
  canEditDocument?: boolean;
  members?: HubMemberRow[];
  permissionRows?: HubDocumentPermissionEntry[];
};

function formatBytes(n: number | null): string {
  if (n == null || !Number.isFinite(n) || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function HubDocumentDetail({
  document: doc,
  mode,
  canEditDocument,
  members = [],
  permissionRows = [],
}: HubDocumentDetailProps) {
  const { role } = useHubRole();
  const docsAccess = useHubTabAccess("docs");
  const canEditDocs =
    (canEditDocument ?? docsAccess.canEdit) ||
    (mode === "mock" && canManageContent(role));
  const canManageDocAcl =
    canManagePermissions(role) ||
    (mode === "mock" && canManagePermissions(role));
  const isApp = useHubAppMode();
  const [state, formAction, pending] = useActionState<
    DocumentFormState,
    FormData
  >(deleteHubDocumentAction, {});

  const brandSlug = resolveBrandLogoSlug({
    id: doc.id,
    fileName: doc.fileName,
    url: doc.url || doc.openUrl,
    category: doc.category,
  });
  const previewSrc = brandSlug ? brandLogoPngPath(brandSlug) : null;
  const pngHref = brandSlug
    ? brandLogoPngPath(brandSlug)
    : doc.openUrl || doc.url;
  const pngFileName = brandSlug
    ? brandLogoPngFileName(brandSlug)
    : doc.fileName;
  const epsHref = brandSlug ? brandLogoEpsPath(brandSlug) : null;
  const epsFileName = brandSlug ? brandLogoEpsFileName(brandSlug) : null;

  const openHref = doc.openUrl || doc.url;
  const hasFile =
    Boolean(doc.storagePath) || Boolean(openHref) || Boolean(brandSlug);
  const isPngDownload = Boolean(brandSlug) ||
    doc.mimeType === "image/png" ||
    doc.fileName.toLowerCase().endsWith(".png") ||
    doc.category === "로고";
  const openLabel = isPngDownload
    ? "PNG 다운로드"
    : doc.sourceType === "file" || doc.storagePath
      ? "파일 열기"
      : "링크 열기";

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
          <span
            className={
              DOCUMENT_CATEGORY_EMPHASIS.has(doc.category)
                ? "font-medium text-accent"
                : undefined
            }
          >
            {doc.category}
          </span>
          <span>{HUB_VISIBILITY_LABEL[doc.visibility]}</span>
          <span>{DOCUMENT_SOURCE_LABEL[doc.sourceType]}</span>
          <time dateTime={doc.updated}>갱신 {doc.updated}</time>
        </div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          {doc.title}
        </h1>
        {canEditDocs && mode === "authenticated" ? (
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

      {previewSrc ? (
        <HubLogoPreview
          src={previewSrc}
          alt={`${doc.title} 미리보기`}
          variant="detail"
        />
      ) : null}

      {hasFile ? (
        <div className="space-y-3">
          {doc.fileName && !brandSlug ? (
            <p className="text-sm text-fg-muted">
              {doc.fileName}
              {doc.byteSize ? (
                <span> · {formatBytes(doc.byteSize)}</span>
              ) : null}
              {doc.storagePath ? <span> · Storage</span> : null}
            </p>
          ) : null}
          {brandSlug ? (
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {pngHref ? (
                <a
                  href={pngHref}
                  download={pngFileName || undefined}
                  className="text-accent transition-opacity hover:opacity-80"
                >
                  PNG 다운로드 →
                </a>
              ) : null}
              {epsHref && epsFileName ? (
                <a
                  href={epsHref}
                  download={epsFileName}
                  className="text-accent transition-opacity hover:opacity-80"
                >
                  EPS 다운로드 ({brandSlug}) →
                </a>
              ) : null}
            </div>
          ) : openHref ? (
            <p>
              <a
                href={openHref}
                download={
                  isPngDownload && doc.fileName ? doc.fileName : undefined
                }
                {...(isApp || isPngDownload
                  ? {}
                  : { target: "_blank", rel: "noopener noreferrer" })}
                className="text-accent transition-opacity hover:opacity-80"
              >
                {openLabel} →
              </a>
            </p>
          ) : (
            <p className="text-sm text-fg-muted">
              저장된 파일이 있으나 지금 열 주소를 만들지 못했습니다. 잠시 후
              다시 열어 주세요.
            </p>
          )}
          {brandSlug ? (
            <p className="text-sm text-fg-muted">
              PNG는 바로 쓰기용, EPS는 Illustrator·Affinity 등에서 수정용
              원본입니다. 파일명: {brandLogoPngFileName(brandSlug)} ·{" "}
              {brandLogoEpsFileName(brandSlug)}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-fg-muted">
          연결된 파일이나 주소가 없습니다.
        </p>
      )}

      {mode === "authenticated" && canManageDocAcl ? (
        <HubDocumentPermissions
          documentId={doc.id}
          members={members}
          initialRows={permissionRows}
          canManage
        />
      ) : null}
    </article>
  );
}
