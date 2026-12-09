const slots = [
  {
    title: "브랜드 홍보 영상",
    hint: "유튜브·비메오 링크가 오면 여기에 임베드합니다.",
  },
  {
    title: "행사 하이라이트",
    hint: "현장 스케치 영상을 넣어 분위기를 바로 보여 줍니다.",
  },
];

/**
 * 실제 영상 URL이 오면 iframe 또는 next-video 등으로 교체하면 됩니다.
 */
export function Videos() {
  return (
    <section
      id="videos"
      className="border-t border-line bg-bg px-5 py-20 sm:px-8 sm:py-28"
      aria-labelledby="videos-heading"
    >
      <div className="mx-auto max-w-6xl">
        <p className="mb-3 text-sm font-medium tracking-wide text-accent">
          영상
        </p>
        <h2
          id="videos-heading"
          className="font-[family-name:var(--font-syne)] text-3xl font-semibold tracking-tight text-fg sm:text-4xl"
        >
          기획·홍보 영상
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-fg-muted">
          공개 가능한 영상 링크를 주시면 이 자리에 바로 넣습니다.
        </p>

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          {slots.map((slot) => (
            <div key={slot.title} className="space-y-3">
              <div className="relative aspect-video overflow-hidden rounded-sm border border-line bg-[linear-gradient(160deg,#171c24_0%,#0b0d10_100%)]">
                <div className="absolute inset-0 flex items-center justify-center">
                  <span
                    className="flex h-14 w-14 items-center justify-center rounded-full border border-accent/50 bg-accent/15 text-accent"
                    aria-hidden="true"
                  >
                    <svg
                      width="22"
                      height="22"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M8 5.14v13.72L19 12 8 5.14z" />
                    </svg>
                  </span>
                </div>
                <p className="absolute bottom-4 left-4 text-xs text-fg-muted">
                  영상 임베드 자리
                </p>
              </div>
              <h3 className="text-lg font-semibold text-fg">{slot.title}</h3>
              <p className="text-sm text-fg-muted">{slot.hint}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
