import Link from "next/link";
import { redirect } from "next/navigation";
import { HubDocumentForm } from "@/components/hub/HubDocumentForm";
import { getHubAuthSession } from "@/lib/hub/profile";

type PageProps = {
  searchParams: Promise<{ category?: string }>;
};

export default async function HubDocumentNewPage({ searchParams }: PageProps) {
  const session = await getHubAuthSession();

  if (!session.authConfigured || !session.signedIn) {
    redirect("/login");
  }
  if (session.role !== "admin") {
    redirect("/hub/docs");
  }

  const params = await searchParams;
  const raw = params.category?.trim() ?? "";
  const defaultCategory = raw.length > 0 ? raw.slice(0, 80) : undefined;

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
          분류(서식·증명·회사양식·로고 등)를 고른 뒤 웹 링크·Drive 주소 또는 파일을
          올립니다.
        </p>
      </div>
      <HubDocumentForm mode="create" defaultCategory={defaultCategory} />
    </div>
  );
}
