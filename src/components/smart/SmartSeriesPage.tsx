import { BrandMark } from "@/components/BrandMark";
import { SMART_SERIES_APPS } from "@/lib/smart-series";

const CONTACT_EMAIL = "anyplan@me.com";

export function SmartSeriesPage() {
  return (
    <>
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <a href="#top" className="transition-opacity hover:opacity-80">
            <BrandMark surface="dark" />
          </a>
          <nav
            className="hidden items-center gap-7 text-sm text-fg-muted md:flex"
            aria-label="주요 메뉴"
          >
            <a href="#apps" className="transition-colors hover:text-fg">
              앱
            </a>
            <a href="#contact" className="transition-colors hover:text-fg">
              문의
            </a>
            <a
              href="https://anyplan.me"
              className="transition-colors hover:text-fg"
            >
              회사 소개
            </a>
          </nav>
          <a
            href="#contact"
            className="rounded-md bg-accent px-3.5 py-2 text-sm font-semibold text-navy transition-transform hover:-translate-y-0.5"
          >
            문의하기
          </a>
        </div>
      </header>

      <main className="flex-1">
        <section
          id="top"
          className="relative overflow-hidden px-5 pb-16 pt-28 sm:px-8 sm:pb-24 sm:pt-36"
          aria-labelledby="smart-hero-heading"
        >
          <div className="hero-beam pointer-events-none absolute -left-1/4 top-[-20%] h-[140%] w-[70%] bg-[linear-gradient(105deg,transparent_20%,rgba(4,198,153,0.12)_48%,transparent_72%)]" />
          <div className="hero-glow pointer-events-none absolute right-[-10%] top-[10%] h-[50%] w-[50%] rounded-full bg-[radial-gradient(circle,rgba(45,212,191,0.18)_0%,transparent_70%)] blur-2xl" />

          <div className="relative z-10 mx-auto w-full max-w-6xl">
            <div className="animate-rise mb-8">
              <BrandMark size="lg" surface="dark" priority />
            </div>
            <p className="animate-rise-delay-1 text-sm font-medium tracking-wide text-accent">
              Smart 시리즈 · 개발 중
            </p>
            <h1
              id="smart-hero-heading"
              className="animate-rise-delay-1 mt-3 max-w-3xl font-[family-name:var(--font-syne)] text-3xl font-semibold leading-tight tracking-tight text-fg sm:text-5xl"
            >
              현장에서 쓰는
              <br />
              Smart 시리즈
            </h1>
            <p className="animate-rise-delay-2 mt-5 max-w-xl text-base leading-relaxed text-fg-muted sm:text-lg">
              (주)에니플랜이 지금 만들고 있는 Smart 시리즈 프로그램입니다. 아래
              이름과 설명은 각 프로젝트 문서에 적힌 내용입니다.
            </p>
            <div className="animate-rise-delay-3 mt-9 flex flex-wrap items-center gap-3">
              <a
                href="#apps"
                className="inline-flex items-center justify-center rounded-md bg-accent px-5 py-3 text-sm font-semibold text-navy transition-transform hover:-translate-y-0.5"
              >
                앱 보기
              </a>
              <a
                href="#contact"
                className="inline-flex items-center justify-center rounded-md border border-line px-5 py-3 text-sm font-medium text-fg transition-colors hover:border-fg/40 hover:bg-white/5"
              >
                문의하기
              </a>
            </div>
          </div>
        </section>

        <section
          id="apps"
          className="border-t border-line bg-bg px-5 py-20 sm:px-8 sm:py-28"
          aria-labelledby="smart-apps-heading"
        >
          <div className="mx-auto max-w-6xl">
            <p className="mb-3 text-sm font-medium tracking-wide text-accent">
              앱
            </p>
            <h2
              id="smart-apps-heading"
              className="max-w-2xl font-[family-name:var(--font-syne)] text-3xl font-semibold tracking-tight text-fg sm:text-4xl"
            >
              지금 만들고 있는 프로그램
            </h2>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-fg-muted">
              저장소와 프로젝트 문서에서 확인된 Smart 시리즈만 소개합니다. 공개
              다운로드 주소는 아직 이 페이지에 두지 않았습니다.
            </p>

            <ul className="mt-14 grid gap-8 sm:grid-cols-2 lg:grid-cols-2">
              {SMART_SERIES_APPS.map((app, index) => (
                <li
                  key={app.id}
                  className="rounded-lg border border-line bg-bg-elevated px-5 py-6 sm:px-6"
                >
                  <p className="font-[family-name:var(--font-syne)] text-sm text-cool">
                    {String(index + 1).padStart(2, "0")}
                  </p>
                  <h3 className="mt-3 text-xl font-semibold text-fg">
                    {app.name}
                  </h3>
                  {app.aka ? (
                    <p className="mt-1 text-sm text-fg-muted">{app.aka}</p>
                  ) : null}
                  <p className="mt-3 text-sm leading-relaxed text-fg-muted sm:text-base">
                    {app.summary}
                  </p>
                  {app.note ? (
                    <p className="mt-3 text-sm text-accent">{app.note}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          id="contact"
          className="border-t border-line bg-bg-elevated px-5 py-20 sm:px-8 sm:py-28"
          aria-labelledby="smart-contact-heading"
        >
          <div className="mx-auto max-w-6xl">
            <p className="mb-3 text-sm font-medium tracking-wide text-accent">
              문의
            </p>
            <h2
              id="smart-contact-heading"
              className="max-w-2xl font-[family-name:var(--font-syne)] text-3xl font-semibold tracking-tight text-fg sm:text-4xl"
            >
              Smart 시리즈가 궁금하신가요?
            </h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-fg-muted">
              필요한 프로그램과 쓰실 현장을 알려 주시면 안내를 드립니다.
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="inline-flex items-center justify-center rounded-md bg-accent px-5 py-3 text-sm font-semibold text-navy transition-transform hover:-translate-y-0.5"
              >
                {CONTACT_EMAIL}로 메일 보내기
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-bg px-5 py-10 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <BrandMark surface="dark" />
          <div className="text-sm text-fg-muted">
            <p>
              문의{" "}
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="text-fg transition-colors hover:text-accent"
              >
                {CONTACT_EMAIL}
              </a>
            </p>
            <p className="mt-2">회사명 (주)에니플랜</p>
            <p className="mt-2">© 2026 Anyplan. All rights reserved.</p>
            <p className="mt-3">
              <a
                href="https://anyplan.me"
                className="text-xs text-fg-muted/80 underline-offset-2 transition-colors hover:text-fg hover:underline"
              >
                anyplan.me
              </a>
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
