type BrandMarkProps = {
  size?: "sm" | "lg";
  className?: string;
};

/**
 * 로고 자리 표시용 브랜드 마크.
 * 완성 로고가 오면 이 컴포넌트만 이미지/SVG로 바꾸면 됩니다.
 */
export function BrandMark({ size = "sm", className = "" }: BrandMarkProps) {
  const isLarge = size === "lg";

  return (
    <span
      className={`inline-flex items-center gap-3 ${className}`}
      aria-label="Anyplan"
    >
      <span
        className={`relative shrink-0 overflow-hidden rounded-[0.35rem] bg-[linear-gradient(145deg,#f0b429_0%,#c47a12_55%,#6eb4c4_100%)] ${
          isLarge ? "h-12 w-12" : "h-8 w-8"
        }`}
        aria-hidden="true"
      >
        <span className="absolute inset-[18%] rounded-[0.2rem] border border-black/25 bg-black/20" />
        <span className="absolute left-[22%] top-[28%] h-[18%] w-[56%] rounded-full bg-white/70" />
      </span>
      <span
        className={`font-[family-name:var(--font-syne)] font-bold tracking-tight text-fg ${
          isLarge ? "text-4xl sm:text-6xl md:text-7xl" : "text-lg"
        }`}
      >
        Anyplan
      </span>
    </span>
  );
}
