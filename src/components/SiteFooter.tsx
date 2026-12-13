import Image from "next/image";
import Link from "next/link";
import { BrandMark } from "./BrandMark";

const FOOTER_ICONS = [
  {
    src: "/brand/footer-icon-1-film.png",
    alt: "",
    width: 278,
    height: 442,
    className: "h-[18px] w-auto",
  },
  {
    src: "/brand/footer-icon-2-dot.png",
    alt: "",
    width: 96,
    height: 100,
    className: "h-[7px] w-auto",
  },
  {
    src: "/brand/footer-icon-3-live-on.png",
    alt: "",
    width: 1933,
    height: 606,
    className: "h-[18px] w-auto",
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-bg px-5 py-10 sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-3 self-start">
          <BrandMark surface="dark" />
          <div
            className="flex items-center gap-2.5"
            aria-hidden="true"
          >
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
    </footer>
  );
}
