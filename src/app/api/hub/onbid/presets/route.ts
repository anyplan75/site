import { NextResponse } from "next/server";
import { getOnbidPresetsPayload } from "@/lib/hub/onbid-presets.server";
import { getHubAuthSession } from "@/lib/hub/profile";
import { canAccessOnbid } from "@/lib/hub/roles";

/**
 * 온비드 설정 UI용 기본 프리셋.
 * API 키·수집 비밀은 포함하지 않습니다.
 */
export async function GET() {
  const session = await getHubAuthSession();
  if (!session.signedIn || !canAccessOnbid(session.role ?? "staff")) {
    return NextResponse.json({ ok: false, error: "권한이 없습니다." }, { status: 401 });
  }

  const payload = getOnbidPresetsPayload();
  return NextResponse.json(
    { ok: true, ...payload },
    {
      headers: {
        "Cache-Control": `private, max-age=${payload.cacheTtlSeconds}`,
      },
    },
  );
}
