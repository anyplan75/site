import { NextResponse } from "next/server";
import { getBidPresetsPayload } from "@/lib/hub/bidding-presets.server";
import { getHubAuthSession } from "@/lib/hub/profile";
import { canAccessBidding } from "@/lib/hub/roles";

/**
 * 입찰 설정 UI용 프리셋 (목적사업 문구·키워드).
 * 시스템 프롬프트·API 키는 포함하지 않습니다.
 * Cache-Control로 짧은 TTL — 오프라인 폴백은 클라가 이 응답을 캐시.
 */
export async function GET() {
  const session = await getHubAuthSession();
  if (!session.signedIn || !canAccessBidding(session.role ?? "staff")) {
    return NextResponse.json({ ok: false, error: "권한이 없습니다." }, { status: 401 });
  }

  const payload = getBidPresetsPayload();
  return NextResponse.json(
    { ok: true, ...payload },
    {
      headers: {
        "Cache-Control": `private, max-age=${payload.cacheTtlSeconds}`,
      },
    },
  );
}
