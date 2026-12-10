import Link from "next/link";
import { redirect } from "next/navigation";
import { HubNoticeForm } from "@/components/hub/HubNoticeForm";
import {
  NOTICE_AUDIENCE_LABEL,
  parseNoticeAudienceHint,
} from "@/lib/hub/notice-shared";
import { getHubAuthSession } from "@/lib/hub/profile";

type PageProps = {
  searchParams: Promise<{ title?: string; body?: string; audience?: string }>;
};

export default async function HubNoticeNewPage({ searchParams }: PageProps) {
  const session = await getHubAuthSession();
  const params = await searchParams;

  if (!session.authConfigured || !session.signedIn) {
    redirect("/login?next=/hub/notices/new");
  }

  if (session.role !== "admin") {
    redirect("/hub/notices");
  }

  const draftTitle = (params.title ?? "").slice(0, 200);
  const draftBody = (params.body ?? "").slice(0, 8000);
  const draftAudience = parseNoticeAudienceHint(params.audience);
  const fromAssistant = Boolean(draftTitle || draftBody || draftAudience);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <Link
          href="/hub/notices"
          className="text-sm text-accent transition-opacity hover:opacity-80"
        >
          ← 공지 목록
        </Link>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          새 공지 작성
        </h1>
        <p className="max-w-xl text-sm text-fg-muted">
          관리자 세션으로 저장됩니다. SERVICE_ROLE 키는 쓰지 않습니다.
          {fromAssistant
            ? ` AI 비서가 채운 초안을 검토한 뒤 저장하세요.${
                draftAudience
                  ? ` 권장 공개 대상: ${NOTICE_AUDIENCE_LABEL[draftAudience]}.`
                  : ""
              }`
            : null}
        </p>
      </header>
      <HubNoticeForm
        mode="create"
        draftTitle={draftTitle}
        draftBody={draftBody}
        draftAudience={draftAudience}
      />
    </div>
  );
}
