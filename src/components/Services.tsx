const services = [
  {
    id: "video",
    title: "기획·홍보 영상",
    body: "브랜드와 행사의 메시지를 영상으로 정리합니다. 콘셉트부터 촬영·편집까지 흐름을 맞춰 드립니다.",
  },
  {
    id: "photo",
    title: "미디어 사진",
    body: "행사·제품·현장 분위기를 사진으로 담습니다. 홍보·보도·아카이브에 바로 쓸 수 있게 정리합니다.",
  },
  {
    id: "rental",
    title: "음향·조명·LED 렌탈·설치",
    body: "현장 규모에 맞는 장비 구성과 설치를 맡깁니다. 셋업부터 운영·철수까지 현장을 안정적으로 지원합니다.",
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
          Anyplan은 영상·사진·현장 기술을 따로따로가 아니라, 행사와 홍보 목표에
          맞춰 함께 설계합니다.
        </p>

        <ul className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          {services.map((service, index) => (
            <li key={service.id} className="relative">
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
      </div>
    </section>
  );
}
