import { BrandMark } from "./BrandMark";

const navItems = [
  { href: "#services", label: "서비스" },
  { href: "#gallery", label: "미디어" },
  { href: "#videos", label: "영상" },
  { href: "#contact", label: "문의" },
];

export function SiteHeader() {
  return (
    <header className="absolute inset-x-0 top-0 z-20">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <a href="#top" className="transition-opacity hover:opacity-80">
          <BrandMark surface="dark" />
        </a>
        <nav
          className="hidden items-center gap-7 text-sm text-fg-muted md:flex"
          aria-label="주요 메뉴"
        >
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="transition-colors hover:text-fg"
            >
              {item.label}
            </a>
          ))}
        </nav>
        <a
          href="#contact"
          className="rounded-md bg-accent px-3.5 py-2 text-sm font-semibold text-navy transition-transform hover:-translate-y-0.5"
        >
          문의하기
        </a>
      </div>
    </header>
  );
}
