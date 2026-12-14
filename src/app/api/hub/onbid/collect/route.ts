import { NextResponse } from "next/server";
import { runOnbidCollect } from "@/lib/hub/onbid-collect";
import { canUseServiceRoleForOnbidCollect } from "@/lib/hub/onbid";
import { getHubAuthSession } from "@/lib/hub/profile";
import { canManageOnbidCollect } from "@/lib/hub/roles";
import {
  getOnbidApiKeySource,
  isOnbidApiKeyConfigured,
} from "@/lib/hub/onbid-env";
import { build_onbid_alert_summary } from "@/lib/hub/onbid";

export const maxDuration = 120;

function cronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization") ?? "";
  return auth === `Bearer ${secret}`;
}

/**
 * 온비드 공매 수집.
 * - Vercel Cron: Authorization Bearer CRON_SECRET + SERVICE_ROLE
 * - 관리자 세션: 「지금 즉시 수집」
 * 키 값은 응답·로그에 포함하지 않습니다.
 */
export async function POST(request: Request) {
  const isCron = cronAuthorized(request);
  let useServiceRole = false;

  if (isCron) {
    if (!canUseServiceRoleForOnbidCollect()) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "cron 수집에는 Supabase Secret 키(SUPABASE_SECRET_KEY 권장)가 필요합니다 (이름은 시크릿만).",
        },
        { status: 503 },
      );
    }
    useServiceRole = true;
  } else {
    const session = await getHubAuthSession();
    const role = session.role ?? "staff";
    if (!session.signedIn || !canManageOnbidCollect(role)) {
      return NextResponse.json(
        { ok: false, error: "관리자만 즉시 수집할 수 있습니다." },
        { status: 401 },
      );
    }
  }

  const result = await runOnbidCollect({ useServiceRole });
  const alert = await build_onbid_alert_summary({ useServiceRole });

  return NextResponse.json({
    ok: result.ok,
    skipped: result.skipped,
    mock: result.mock,
    message: result.message,
    fetched: result.fetched,
    inserted: result.inserted,
    updated: result.updated,
    unchanged: result.unchanged,
    filteredOut: result.filteredOut,
    apiTotalCount: result.apiTotalCount,
    apiKeyConfigured: isOnbidApiKeyConfigured(),
    /** 이름만 — 값 없음 */
    apiKeySource: getOnbidApiKeySource(),
    mockDeleted: result.mockDeleted,
    alertSummary: alert.message,
  });
}

export async function GET(request: Request) {
  return POST(request);
}
