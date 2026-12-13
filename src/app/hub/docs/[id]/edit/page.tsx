import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { HubDocumentForm } from "@/components/hub/HubDocumentForm";
import { checkCanEditHubDocument } from "@/lib/hub/document-permissions";
import { getHubAuthSession } from "@/lib/hub/profile";
import { getHubDocument } from "@/lib/hub/documents";
import { requireHubTabView } from "@/lib/hub/require-tab";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function HubDocumentEditPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getHubAuthSession();

  if (!session.authConfigured || !session.signedIn) {
    redirect("/login");
  }

  await requireHubTabView("docs");

  const { canEdit } = await checkCanEditHubDocument(id);
  if (!canEdit) {
    redirect(`/hub/docs/${id}`);
  }

  const { document, error } = await getHubDocument(id);
  if (error && !document) {
    return (
      <p className="text-sm text-red-400" role="alert">
        {error}
      </p>
    );
  }
  if (!document) notFound();

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Link
          href={`/hub/docs/${id}`}
          className="text-sm text-accent transition-opacity hover:opacity-80"
        >
          ← 문서로 돌아가기
        </Link>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          문서 수정
        </h1>
      </div>
      <HubDocumentForm mode="edit" document={document} />
    </div>
  );
}
