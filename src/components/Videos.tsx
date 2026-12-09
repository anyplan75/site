type PromoVideo = {
  id: string;
  title: string;
  /** 재생을 시작할 초 (없으면 처음부터) */
  start?: number;
};

/** 공개 게시일 최신순 (YouTube datePublished 기준) */
const videos: PromoVideo[] = [
  {
    id: "6EoSq9AfWPs",
    title: "서귀포의 밤을 밝힌 2026 금토금토 새연쇼",
  },
  {
    id: "MNA4zKBSppM",
    title: "2025 KOREA50K DDC 동두천 Official Film",
    start: 21,
  },
  {
    id: "bKEcDmg71HY",
    title: "2024 WTR SALOMON OFFICIAL VIDEO",
    start: 16,
  },
];

function embedSrc(id: string, start?: number) {
  const params = new URLSearchParams({ rel: "0" });
  if (start != null && start > 0) {
    params.set("start", String(start));
  }
  return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
}

/** 공개 랜딩용 홍보 영상 섹션 (YouTube privacy-enhanced 임베드) */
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
          브랜드와 현장의 순간을 담은 작업을 소개합니다.
        </p>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {videos.map((video) => (
            <div key={video.id} className="space-y-3">
              <div className="relative aspect-video overflow-hidden rounded-sm border border-line bg-[linear-gradient(160deg,#171c24_0%,#0b0d10_100%)]">
                <iframe
                  className="absolute inset-0 h-full w-full"
                  src={embedSrc(video.id, video.start)}
                  title={video.title}
                  loading="lazy"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
              <h3 className="text-lg font-semibold text-fg">{video.title}</h3>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
