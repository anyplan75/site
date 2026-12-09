import Image from "next/image";

type BrandMarkProps = {
  size?: "sm" | "lg";
  /** light: 밝은 배경용(네이비 워드마크) / dark: 어두운 배경용 */
  surface?: "light" | "dark";
  className?: string;
  priority?: boolean;
};

const SIZE = {
  sm: {
    className: "h-8 w-auto max-w-[9rem] object-contain",
    width: 220,
    height: 60,
  },
  lg: {
    className: "h-12 w-auto max-w-[16rem] object-contain sm:h-16 sm:max-w-[20rem] md:h-[4.5rem] md:max-w-[24rem]",
    width: 440,
    height: 121,
  },
} as const;

/**
 * 공식 anyplan 워드마크 (네이비/밝은 워드마크 + 틸 화살표 a).
 * 밝은 면에는 light, 어두운 면에는 dark 에셋을 씁니다.
 */
export function BrandMark({
  size = "sm",
  surface = "dark",
  className = "",
  priority = false,
}: BrandMarkProps) {
  const dim = SIZE[size];
  const src =
    surface === "light"
      ? "/brand/anyplan-logo-light.png"
      : "/brand/anyplan-logo-dark.png";

  return (
    <span className={`inline-flex shrink-0 ${className}`.trim()}>
      <Image
        src={src}
        alt="anyplan"
        width={dim.width}
        height={dim.height}
        className={dim.className}
        style={{ width: "auto" }}
        priority={priority}
      />
    </span>
  );
}
