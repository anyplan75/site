import Image from "next/image";

const services = [
  {
    id: "planning",
    title: "행사 기획",
    body: "행사 콘셉트와 흐름을 설계합니다. 목표·메시지·운영 동선을 정리해 영상·사진·현장 기술과 한 방향으로 맞춥니다.",
    image: {
      src: "/promo/hero-stage.jpg",
      alt: "야간 무대 LED 행사 현장",
      width: 1600,
      height: 1067,
    },
  },
  {
    id: "video",
    title: "기획·홍보 영상",
    body: "브랜드와 행사의 메시지를 영상으로 정리합니다. 콘셉트부터 촬영·편집까지 흐름을 맞춰 드립니다.",
    image: {
      src: "/promo/trail-night.jpg",
      alt: "야간 아웃도어 행사 현장",
      width: 1024,
      height: 682,
    },
  },
  {
    id: "photo",
    title: "미디어 사진",
    body: "행사·제품·현장 분위기를 사진으로 담습니다. 홍보·보도·아카이브에 바로 쓸 수 있게 정리합니다.",
    image: {
      src: "/promo/live-band.jpg",
      alt: "라이브 밴드 공연 무대",
      width: 1600,
      height: 1067,
    },
  },
  {
    id: "rental",
    title: "음향·조명·LED 렌탈·설치",
    body: "현장 규모에 맞는 장비 구성과 설치를 맡깁니다. 셋업부터 운영·철수까지 현장을 안정적으로 지원합니다.",
    image: {
      src: "/promo/service-av-speakers.jpg",
      alt: "현장 스피커·음향 장비",
      width: 1024,
      height: 682,
    },
  },
];

const avExtras = [
  {
    src: "/promo/service-av-wing.jpg",
    alt: "Behringer WING 디지털 믹서 콘솔",
    width: 1600,
    height: 1067,
    label: "믹서 콘솔",
  },
  {
    src: "/promo/service-av-power.jpg",
    alt: "현장 전원·케이블 셋업",
    width: 4000,
    height: 2667,
    label: "전원·셋업",
  },
];

export function Services() {
  return (
    <section
      id="services"
      className="border-t border-line bg-bg px-5 py-20 sm:px-8 sm:py-28"
      aria-labelledby="services-heading"
    >
      <div className="mx-auto max-w-6xl">
        <p className="mb-3 text-sm font-medium tracking-wide text-accent">
          서비스
        </p>
        <h2
          id="services-heading"
          className="max-w-2xl font-[family-name:var(--font-syne)] text-3xl font-semibold tracking-tight text-fg sm:text-4xl"
        >
          필요한 것만 명확하게
        </h2>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-fg-muted">
          에니플랜은 영상·사진·현장 기술을 따로따로가 아니라, 행사와 홍보 목표에
          맞춰 함께 설계합니다.
        </p>

        <ul className="mt-14 grid gap-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {services.map((service, index) => (
            <li key={service.id} className="relative">
              <div className="relative mb-5 aspect-[3/2] overflow-hidden">
                <Image
                  src={service.image.src}
                  alt={service.image.alt}
                  width={service.image.width}
                  height={service.image.height}
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  className="h-full w-full object-cover transition-transform duration-700 ease-out hover:scale-[1.03]"
                />
              </div>
              <p className="font-[family-name:var(--font-syne)] text-sm text-cool">
                {String(index + 1).padStart(2, "0")}
              </p>
              <h3 className="mt-3 text-xl font-semibold text-fg">
                {service.title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-fg-muted sm:text-base">
                {service.body}
              </p>
            </li>
          ))}
        </ul>

        {/* AV 렌탈 보조 시각: WING 믹서·전원/셋업 */}
        <div className="mt-16 grid gap-4 sm:grid-cols-2">
          {avExtras.map((shot) => (
            <figure key={shot.src} className="relative">
              <div className="relative aspect-[16/10] overflow-hidden">
                <Image
                  src={shot.src}
                  alt={shot.alt}
                  width={shot.width}
                  height={shot.height}
                  sizes="(max-width: 640px) 100vw, 50vw"
                  className="h-full w-full object-cover"
                />
              </div>
              <figcaption className="mt-3 text-sm text-fg-muted">
                {shot.label}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
