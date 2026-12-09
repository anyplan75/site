import { notFound, redirect } from "next/navigation";
import { HubDocumentDetail } from "@/components/hub/HubDocumentDetail";
import { getHubAuthSession } from "@/lib/hub/profile";
import { getMockDocument } from "@/lib/hub/document-shared";
import { getHubDocument } from "@/lib/hub/documents";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function HubDocumentPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const { document, error } = await getHubDocument(id);
    if (error && !document) {
      return (
        <p className="text-sm text-red-400" role="alert">
          {error}
        </p>
      );
    }
    if (!document) notFound();
    return <HubDocumentDetail mode="authenticated" document={document} />;
  }

  if (session.authConfigured && !session.signedIn) {
    redirect("/login");
  }

  const mock = getMockDocument(id, "staff");
  if (!mock) notFound();
  return <HubDocumentDetail mode="mock" document={mock} />;
}
