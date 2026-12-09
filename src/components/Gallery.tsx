const frames = [
  {
    title: "무대 전경",
    tone: "from-[#1c2430] to-[#0f1318]",
    note: "행사 현장",
  },
  {
    title: "조명 세팅",
    tone: "from-[#2a2214] to-[#12100c]",
    note: "라이팅",
  },
  {
    title: "LED 월",
    tone: "from-[#142228] to-[#0c1014]",
    note: "디스플레이",
  },
  {
    title: "촬영 현장",
    tone: "from-[#1a1f28] to-[#0d1014]",
    note: "미디어",
  },
];

/**
 * 실제 사진이 오면 이 플레이스홀더를 이미지로 교체하면 됩니다.
 */
export function Gallery() {
  return (
    <section
      id="gallery"
      className="border-t border-line bg-bg-elevated px-5 py-20 sm:px-8 sm:py-28"
      aria-labelledby="gallery-heading"
    >
      <div className="mx-auto max-w-6xl">
        <p className="mb-3 text-sm font-medium tracking-wide text-accent">
          미디어
        </p>
        <h2
          id="gallery-heading"
          className="font-[family-name:var(--font-syne)] text-3xl font-semibold tracking-tight text-fg sm:text-4xl"
        >
          현장의 분위기
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-fg-muted">
          대표 사진이 준비되면 이 영역에 바로 넣습니다. 지금은 분위기만 먼저
          보여 드립니다.
        </p>

        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          {frames.map((frame) => (
            <figure
              key={frame.title}
              className={`relative min-h-56 overflow-hidden rounded-sm bg-gradient-to-br ${frame.tone} sm:min-h-72`}
            >
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(240,180,41,0.18),transparent_55%)]" />
              <figcaption className="absolute inset-x-0 bottom-0 flex items-end justify-between p-5">
                <div>
                  <p className="text-xs tracking-wide text-fg-muted">
                    {frame.note}
                  </p>
                  <p className="mt-1 text-lg font-medium text-fg">
                    {frame.title}
                  </p>
                </div>
                <span className="text-xs text-fg-muted">사진 예정</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
