/**
 * Capacitor 허브 앱(또는 ?app=1)인지 판별한다.
 * 웹 브라우저에서는 false — 앱 전용 고정 탭·크롬 축소에만 쓴다.
 */

const STORAGE_KEY = "hub-app";

type CapacitorLike = {
  isNativePlatform?: () => boolean;
};

function markApp(): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, "1");
  } catch {
    /* private mode 등 */
  }
}

export function detectHubAppMode(): boolean {
  if (typeof window === "undefined") return false;

  try {
    if (sessionStorage.getItem(STORAGE_KEY) === "1") return true;
  } catch {
    /* ignore */
  }

  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("app") === "1") {
      markApp();
      return true;
    }
  } catch {
    /* ignore */
  }

  const cap = (window as Window & { Capacitor?: CapacitorLike }).Capacitor;
  if (cap?.isNativePlatform?.()) {
    markApp();
    return true;
  }

  if (
    typeof navigator !== "undefined" &&
    /AnyplanHubApp/i.test(navigator.userAgent)
  ) {
    markApp();
    return true;
  }

  return false;
}
