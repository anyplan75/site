import type { CapacitorConfig } from "@capacitor/cli";

/**
 * 허브는 Vercel Next.js(SSR·서버 액션)라 정적보내기 대신
 * 프로덕션 URL을 WebView로 연다. Auth·쿠키 도메인이 anyplan.me로 유지된다.
 */
const config: CapacitorConfig = {
  appId: "com.anyplan75.hub",
  appName: "에니플랜 허브",
  webDir: "ios-www",
  server: {
    url: "https://anyplan.me/hub",
    cleartext: false,
  },
  ios: {
    contentInset: "automatic",
    backgroundColor: "#070b14",
    allowsLinkPreview: false,
    scrollEnabled: true,
  },
};

export default config;
