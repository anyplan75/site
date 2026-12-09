import Image from "next/image";
import { BrandMark } from "./BrandMark";

export function Hero() {
  return (
    <section
      id="top"
      className="relative flex min-h-[100svh] items-end overflow-hidden"
      aria-labelledby="hero-heading"
    >
      {/* 풀블리드 히어로: 야간 무대 LED */}
      <Image
        src="/promo/hero-stage.jpg"
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover object-center"
      />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgba(7,11,20,0.94)_0%,rgba(7,11,20,0.55)_45%,rgba(7,11,20,0.35)_100%)]" />
      <div className="hero-beam pointer-events-none absolute -left-1/4 top-[-20%] h-[140%] w-[70%] bg-[linear-gradient(105deg,transparent_20%,rgba(4,198,153,0.12)_48%,transparent_72%)]" />
      <div className="hero-glow pointer-events-none absolute right-[-10%] top-[10%] h-[50%] w-[50%] rounded-full bg-[radial-gradient(circle,rgba(45,212,191,0.18)_0%,transparent_70%)] blur-2xl" />

      <div className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-16 pt-28 sm:px-8 sm:pb-24">
        <div className="animate-rise mb-8">
          <BrandMark size="lg" surface="dark" priority />
        </div>
        <h1
          id="hero-heading"
          className="animate-rise-delay-1 max-w-3xl font-[family-name:var(--font-syne)] text-3xl font-semibold leading-tight tracking-tight text-fg sm:text-5xl"
        >
          행사와 브랜드를 빛내는
          <br />
          행사 기획·영상·미디어·현장 기술
        </h1>
        <p className="animate-rise-delay-2 mt-5 max-w-xl text-base leading-relaxed text-fg-muted sm:text-lg">
          새롭게 도약하는 이의 동반자. 행사 기획과 기획·홍보 영상부터 미디어
          사진, 음향·조명·LED 렌탈과 설치까지 에니플랜이 한 흐름으로 준비합니다.
        </p>
        <div className="animate-rise-delay-3 mt-9 flex flex-wrap items-center gap-3">
          <a
            href="#contact"
            className="inline-flex items-center justify-center rounded-md bg-accent px-5 py-3 text-sm font-semibold text-navy transition-transform hover:-translate-y-0.5"
          >
            프로젝트 문의
          </a>
          <a
            href="#services"
            className="inline-flex items-center justify-center rounded-md border border-line px-5 py-3 text-sm font-medium text-fg transition-colors hover:border-fg/40 hover:bg-white/5"
          >
            서비스 보기
          </a>
        </div>
      </div>
    </section>
  );
}
