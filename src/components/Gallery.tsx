/**
 * 갤러리 그리드는 만들지 않습니다.
 * 대표 컷은 히어로·서비스 섹션에 배치했고, 이 영역은 자리만 유지합니다.
 */
export function Gallery() {
  return (
    <section
      id="gallery"
      className="border-t border-line bg-bg-elevated px-5 py-16 sm:px-8 sm:py-20"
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
          대표 사진은 상단 히어로와 서비스 소개에 먼저 담았습니다. 추가 컷이
          준비되면 이 영역에 모아 보여 드립니다.
        </p>
      </div>
    </section>
  );
}
