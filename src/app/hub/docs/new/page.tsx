import Link from "next/link";
import { redirect } from "next/navigation";
import { HubDocumentForm } from "@/components/hub/HubDocumentForm";
import { getHubAuthSession } from "@/lib/hub/profile";

export default async function HubDocumentNewPage() {
  const session = await getHubAuthSession();

  if (!session.authConfigured || !session.signedIn) {
    redirect("/login");
  }
  if (session.role !== "admin") {
    redirect("/hub/docs");
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Link
          href="/hub/docs"
          className="text-sm text-accent transition-opacity hover:opacity-80"
        >
          ← 문서 목록
        </Link>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          문서 등록
        </h1>
        <p className="max-w-xl text-sm text-fg-muted">
          링크나 파일 주소를 등록합니다. Drive 업로드는 후속입니다.
        </p>
      </div>
      <HubDocumentForm mode="create" />
    </div>
  );
}
