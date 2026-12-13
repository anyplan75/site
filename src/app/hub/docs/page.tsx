import { HubDocs } from "@/components/hub/HubDocs";
import { getHubAuthSession } from "@/lib/hub/profile";
import { listMockDocuments } from "@/lib/hub/document-shared";
import { listHubDocuments } from "@/lib/hub/documents";
import { requireHubTabView } from "@/lib/hub/require-tab";

export default async function HubDocsPage() {
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    await requireHubTabView("docs");
    const { documents, error } = await listHubDocuments();
    return (
      <HubDocs
        mode="authenticated"
        documents={documents}
        loadError={error ?? null}
      />
    );
  }

  return <HubDocs mode="mock" documents={listMockDocuments("staff")} />;
}
