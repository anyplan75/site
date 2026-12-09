const CONTACT_EMAIL = "anyplan@me.com";

export function Contact() {
  return (
    <section
      id="contact"
      className="border-t border-line bg-bg-elevated px-5 py-20 sm:px-8 sm:py-28"
      aria-labelledby="contact-heading"
    >
      <div className="mx-auto max-w-6xl">
        <p className="mb-3 text-sm font-medium tracking-wide text-accent">
          문의
        </p>
        <h2
          id="contact-heading"
          className="max-w-2xl font-[family-name:var(--font-syne)] text-3xl font-semibold tracking-tight text-fg sm:text-4xl"
        >
          다음 행사를 함께 준비할까요?
        </h2>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-fg-muted">
          일정·장소·필요 장비나 영상 범위를 알려 주시면, 맞춤 안내를
          드립니다.
        </p>

        <div className="mt-10 flex flex-wrap items-center gap-4">
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="inline-flex items-center justify-center rounded-md bg-accent px-5 py-3 text-sm font-semibold text-[#121212] transition-transform hover:-translate-y-0.5"
          >
            {CONTACT_EMAIL}로 메일 보내기
          </a>
          <p className="text-sm text-fg-muted">
            보통 영업일 기준으로 답변드립니다.
          </p>
        </div>
      </div>
    </section>
  );
}
