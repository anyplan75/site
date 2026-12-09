import type { Metadata } from "next";
import { HubShell } from "@/components/hub/HubShell";

export const metadata: Metadata = {
  title: "멤버 허브",
  description: "에니플랜 멤버용 공지·문서·일정 허브 (미리보기)",
  robots: { index: false, follow: false },
};

export default function HubLayout({ children }: LayoutProps<"/hub">) {
  return <HubShell>{children}</HubShell>;
}
