import Link from "next/link";
import { BrandMark } from "./BrandMark";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-bg px-5 py-10 sm:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="self-start">
          <BrandMark surface="dark" />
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
