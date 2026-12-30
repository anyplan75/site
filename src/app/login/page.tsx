import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { LoginForm } from "@/app/login/LoginForm";
import { publicSiteHref } from "@/lib/app-host";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "멤버 로그인",
  description: "에니플랜 멤버 허브 로그인",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{ next?: string; error?: string }>;

async function LoginHeader() {
  const headerStore = await headers();
  const siteHref = publicSiteHref(
    headerStore.get("x-forwarded-host") ?? headerStore.get("host"),
  );

  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href={siteHref} className="transition-opacity hover:opacity-80">
          <BrandMark surface="dark" />
        </Link>
        <Link
          href={siteHref}
          className="text-sm text-fg-muted transition-colors hover:text-fg"
        >
          공개 사이트
        </Link>
      </div>
    </header>
  );
}

async function LoginBody({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next =
    params.next && params.next.startsWith("/") && !params.next.startsWith("//")
      ? params.next
      : "/hub";
  const authConfigured = isSupabaseConfigured();

  return (
    <>
      {params.error ? (
        <p className="mb-6 text-center text-sm text-red-400" role="alert">
          {params.error === "not_configured"
            ? "Auth가 아직 설정되지 않았습니다."
            : params.error}
        </p>
      ) : null}
      <LoginForm next={next} authConfigured={authConfigured} />
    </>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-bg text-fg">
      <Suspense
        fallback={
          <header className="border-b border-line">
            <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
              <BrandMark surface="dark" />
            </div>
          </header>
        }
      >
        <LoginHeader />
      </Suspense>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 py-12 sm:px-8">
        <div className="mb-8 text-center">
          <p className="text-sm text-accent">멤버 허브</p>
          <h1 className="mt-2 font-[family-name:var(--font-syne)] text-3xl font-semibold tracking-tight">
            로그인
          </h1>
          <p className="mt-3 text-sm text-fg-muted">
            사내·협력 멤버용입니다. 계정이 없으면 관리자에게 초대를 요청하세요.
          </p>
        </div>

        <Suspense
          fallback={
            <p className="text-center text-sm text-fg-muted">로그인 폼 준비 중…</p>
          }
        >
          <LoginBody searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
