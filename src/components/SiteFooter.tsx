import Image from "next/image";
import Link from "next/link";
import { BrandMark } from "./BrandMark";

const FOOTER_ICONS = [
  {
    src: "/brand/footer-icon-1-film.png",
    alt: "JMEDIA",
    width: 1234,
    height: 240,
    className: "h-[14px] w-auto",
  },
  {
    src: "/brand/footer-icon-2-dot.png",
    alt: "emlite",
    width: 928,
    height: 240,
    className: "h-[15.4px] w-auto",
  },
  {
    src: "/brand/footer-icon-3-live-on.png",
    alt: "LIVE ON",
    width: 765,
    height: 240,
    className: "h-[16.94px] w-auto",
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-bg px-5 py-10 sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <BrandMark surface="dark" />
          <div className="text-sm text-fg-muted">
            <p>
              문의{" "}
              <a
                href="mailto:anyplan@me.com"
                className="text-fg transition-colors hover:text-accent"
              >
                anyplan@me.com
              </a>
            </p>
            <p className="mt-2">회사명 (주)에니플랜</p>
            <p className="mt-2">© 2026 Anyplan. All rights reserved.</p>
            <p className="mt-3">
              <Link
                href="/hub"
                className="text-xs text-fg-muted/80 underline-offset-2 transition-colors hover:text-fg hover:underline"
              >
                멤버 허브
              </Link>
            </p>
          </div>
        </div>
        {/* 로고·연락 행과 분리한 풀폭 행 — 푸터 전체 가로 중앙 */}
        <div className="flex w-full flex-wrap items-center justify-center gap-3">
          {FOOTER_ICONS.map((icon) => (
            <Image
              key={icon.src}
              src={icon.src}
              alt={icon.alt}
              width={icon.width}
              height={icon.height}
              className={`${icon.className} object-contain opacity-90`}
              style={{ width: "auto" }}
            />
          ))}
        </div>
      </div>
    </footer>
  );
}
