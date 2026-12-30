import type { Metadata } from "next";
import { SmartSeriesPage } from "@/components/smart/SmartSeriesPage";

export const metadata: Metadata = {
  title: "Smart 시리즈",
  description:
    "(주)에니플랜이 개발 중인 Smart 시리즈 프로그램을 소개합니다.",
  openGraph: {
    title: "Smart 시리즈 · Anyplan",
    description:
      "(주)에니플랜이 개발 중인 Smart 시리즈 프로그램을 소개합니다.",
    url: "https://app.anyplan.me",
    siteName: "Anyplan",
    locale: "ko_KR",
    type: "website",
  },
};

export default function SmartPage() {
  return <SmartSeriesPage />;
}
