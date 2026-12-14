import { NextResponse } from "next/server";
import { runBidCollect } from "@/lib/hub/bidding-collect";
import { canUseServiceRoleForCollect } from "@/lib/hub/bidding";
import { getHubAuthSession } from "@/lib/hub/profile";
import { canManageBiddingCollect } from "@/lib/hub/roles";
import { isNarajangteoApiKeyConfigured } from "@/lib/hub/bidding-env";

/** 전국·7일 수집 페이지 순회·청크 저장용 (Vercel Pro) */
export const maxDuration = 120;

function cronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization") ?? "";
  return auth === `Bearer ${secret}`;
}

/**
 * 나라장터 공고 수집.
 * - Vercel Cron: Authorization Bearer CRON_SECRET + SERVICE_ROLE 로 저장
 * - 관리자 세션: 「지금 즉시 수집」
 * 키 값은 응답·로그에 포함하지 않습니다.
 */
export async function POST(request: Request) {
  const isCron = cronAuthorized(request);
  let useServiceRole = false;

  if (isCron) {
    if (!canUseServiceRoleForCollect()) {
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
    if (!session.signedIn || !canManageBiddingCollect(role)) {
      return NextResponse.json(
        { ok: false, error: "관리자만 즉시 수집할 수 있습니다." },
        { status: 401 },
      );
    }
  }

  const result = await runBidCollect({ useServiceRole });

  return NextResponse.json({
    ok: result.ok,
    skipped: result.skipped,
    message: result.message,
    fetched: result.fetched,
    inserted: result.inserted,
    updated: result.updated,
    unchanged: result.unchanged,
    filteredOut: result.filteredOut,
    apiTotalCount: result.apiTotalCount,
    apiKeyConfigured: isNarajangteoApiKeyConfigured(),
  });
}

/** Vercel Cron 은 GET 도 호출할 수 있음 */
export async function GET(request: Request) {
  return POST(request);
}
