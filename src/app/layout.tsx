import type { Metadata } from "next";
import { Noto_Sans_KR, Syne } from "next/font/google";
import "./globals.css";

const syne = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

const notoSansKr = Noto_Sans_KR({
  variable: "--font-noto",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://anyplan.me"),
  title: {
    default: "Anyplan — 영상·미디어·행사 기술",
    template: "%s · Anyplan",
  },
  description:
    "Anyplan은 기획·홍보 영상, 미디어 사진, 행사 음향·조명·LED 렌탈과 설치를 제공합니다.",
  openGraph: {
    title: "Anyplan — 영상·미디어·행사 기술",
    description:
      "기획·홍보 영상부터 미디어 사진, 음향·조명·LED 렌탈·설치까지.",
    url: "https://anyplan.me",
    siteName: "Anyplan",
    locale: "ko_KR",
    type: "website",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${syne.variable} ${notoSansKr.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-bg text-fg">{children}</body>
    </html>
  );
}
