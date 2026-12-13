/**
 * 문서함 로고 미리보기.
 * 원본이 투명이면 체커가 비쳐 투명으로 보이고,
 * 원본에 검정 등 배경이 있으면 그 배경이 그대로 덮어 보입니다.
 * (강제 투명·강제 흰 칸 없음)
 */

type HubLogoPreviewProps = {
  src: string;
  alt: string;
  /** 목록 썸네일 | 상세 큰 미리보기 */
  variant?: "thumb" | "detail";
};

export function HubLogoPreview({
  src,
  alt,
  variant = "thumb",
}: HubLogoPreviewProps) {
  if (variant === "detail") {
    return (
      <div className="hub-logo-preview-surface overflow-hidden rounded-md border border-line p-6">
        {/* eslint-disable-next-line @next/next/no-img-element -- 공개 정적 PNG 미리보기 */}
        <img
          src={src}
          alt={alt}
          className="relative z-[1] mx-auto h-auto max-h-48 w-auto max-w-full object-contain"
        />
      </div>
    );
  }

  return (
    <span className="hub-logo-preview-surface flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded border border-line p-1.5">
      {/* eslint-disable-next-line @next/next/no-img-element -- 목록 썸네일 */}
      <img
        src={src}
        alt={alt}
        className="relative z-[1] max-h-full max-w-full object-contain"
      />
    </span>
  );
}
