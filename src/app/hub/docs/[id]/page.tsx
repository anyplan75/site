import { notFound, redirect } from "next/navigation";
import { HubDocumentDetail } from "@/components/hub/HubDocumentDetail";
import { getHubAuthSession } from "@/lib/hub/profile";
import { getMockDocument } from "@/lib/hub/document-shared";
import { getHubDocument } from "@/lib/hub/documents";
import {
  checkCanEditHubDocument,
  listDocumentPermissions,
} from "@/lib/hub/document-permissions";
import { listHubMembers } from "@/lib/hub/members";
import { hubMembersToRows } from "@/lib/hub/member-rows";
import { canManagePermissions } from "@/lib/hub/roles";
import { requireHubTabView } from "@/lib/hub/require-tab";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function HubDocumentPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    await requireHubTabView("docs");
    const { document, error } = await getHubDocument(id);
    if (error && !document) {
      return (
        <p className="text-sm text-red-400" role="alert">
          {error}
        </p>
      );
    }
    if (!document) notFound();

    const { canEdit } = await checkCanEditHubDocument(id);
    const manageAcl =
      session.role != null && canManagePermissions(session.role);

    let members = hubMembersToRows([]);
    let permissionRows: Awaited<
      ReturnType<typeof listDocumentPermissions>
    >["rows"] = [];

    if (manageAcl) {
      const [membersResult, permResult] = await Promise.all([
        listHubMembers({ allowExecutive: true }),
        listDocumentPermissions(id),
      ]);
      members = hubMembersToRows(membersResult.members);
      permissionRows = permResult.rows;
    }

    return (
      <HubDocumentDetail
        mode="authenticated"
        document={document}
        canEditDocument={canEdit}
        members={members}
        permissionRows={permissionRows}
      />
    );
  }

  if (session.authConfigured && !session.signedIn) {
    redirect("/login");
  }

  const mock = getMockDocument(id, "staff");
  if (!mock) notFound();
  return <HubDocumentDetail mode="mock" document={mock} />;
}
