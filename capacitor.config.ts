import type { CapacitorConfig } from "@capacitor/cli";

/**
 * 허브는 Vercel Next.js(SSR·서버 액션)라 정적보내기 대신
 * 프로덕션 URL을 WebView로 연다. Auth 쿠키는 hub.anyplan.me 호스트에만 둔다.
 * ?app=1 — 웹 셸이 앱 전용 고정 탭·축소 크롬을 켠다.
 */
const config: CapacitorConfig = {
  appId: "com.anyplan75.hub",
  appName: "에니플랜 허브",
  webDir: "ios-www",
  server: {
    url: "https://hub.anyplan.me/?app=1",
    cleartext: false,
    // anyplan.me 안은 WebView 유지. 바깥은 HubStayInAppPlugin이 Safari 오픈을 막는다.
    allowNavigation: ["anyplan.me", "*.anyplan.me", "*.supabase.co"],
  },
  ios: {
    contentInset: "automatic",
    backgroundColor: "#070b14",
    allowsLinkPreview: false,
    scrollEnabled: true,
    appendUserAgent: " AnyplanHubApp/1",
  },
};

export default config;
