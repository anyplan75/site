import "server-only";

import { headers } from "next/headers";
import {
  isHubHost,
  isLocalOrPreviewHost,
  normalizeHost,
} from "@/lib/app-host";
import { getHubUrl } from "@/lib/supabase/public-env";

function requestProto(host: string, forwardedProto: string | null): string {
  const fromHeader = forwardedProto?.split(",")[0]?.trim();
  if (fromHeader) return fromHeader;
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.endsWith(".localhost")
  ) {
    return "http";
  }
  return "https";
}

/**
 * 매직 링크·초대 메일이 돌아올 Auth 콜백 origin.
 * 허브 호스트·로컬·미리보기는 현재 요청 호스트, 그 외는 허브 공개 URL.
 */
export async function getHubAuthOrigin(): Promise<string> {
  const headerStore = await headers();
  const rawHost = (
    headerStore.get("x-forwarded-host") ??
    headerStore.get("host") ??
    ""
  )
    .split(",")[0]
    ?.trim();
  const host = normalizeHost(rawHost);

  if (host && (isHubHost(host) || isLocalOrPreviewHost(host))) {
    const proto = requestProto(host, headerStore.get("x-forwarded-proto"));
    return `${proto}://${rawHost || host}`.replace(/\/$/, "");
  }

  return getHubUrl().replace(/\/$/, "");
}
