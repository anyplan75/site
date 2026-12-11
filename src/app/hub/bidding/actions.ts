"use server";

import { revalidatePath } from "next/cache";
import { runBidCollect } from "@/lib/hub/bidding-collect";
import { runBidAnalysis } from "@/lib/hub/bidding-analyze";
import {
  createBidExportToken,
  saveBidCompanyProfile,
  saveBidSettings,
  updateBidNoticeMemo,
  updateBidNoticeStatus,
} from "@/lib/hub/bidding";
import { isNarajangteoApiKeyConfigured } from "@/lib/hub/bidding-env";
import {
  BID_BIZ_TYPES,
  isBidBizType,
  isBidStatus,
  type BidBizType,
} from "@/lib/hub/bidding-shared";

export type BidActionState = {
  ok?: boolean;
  error?: string;
  message?: string;
};

function parseLines(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);
}

export async function saveBidSettingsAction(
  _prev: BidActionState,
  formData: FormData,
): Promise<BidActionState> {
  const regions = formData.getAll("regions").map(String).filter(Boolean);
  const keywords = parseLines(String(formData.get("keywords") ?? ""));
  const excludeKeywords = parseLines(
    String(formData.get("excludeKeywords") ?? ""),
  );
  const bizTypes = formData
    .getAll("bizTypes")
    .map(String)
    .filter(isBidBizType) as BidBizType[];
  const lookbackDays = Number(formData.get("lookbackDays") ?? 7);

  if (bizTypes.length === 0) {
    return {
      ok: false,
      error: `업무구분을 하나 이상 선택해 주세요. (${BID_BIZ_TYPES.join(", ")})`,
    };
  }

  const result = await saveBidSettings({
    regions,
    keywords,
    excludeKeywords,
    bizTypes,
    lookbackDays: Number.isFinite(lookbackDays) ? lookbackDays : 7,
  });

  if (!result.ok) {
    return { ok: false, error: result.error ?? "저장 실패" };
  }

  revalidatePath("/hub/bidding");
  revalidatePath("/hub/bidding/settings");
  return { ok: true, message: "설정을 저장했습니다." };
}

export async function collectBidNoticesAction(
  prev: BidActionState,
  formData: FormData,
): Promise<BidActionState> {
  void prev;
  void formData;
  const result = await runBidCollect({ useServiceRole: false });
  revalidatePath("/hub/bidding");
  revalidatePath("/hub/bidding/settings");

  if (result.skipped) {
    return {
      ok: false,
      error: result.message,
      message: `키 설정 여부: ${isNarajangteoApiKeyConfigured() ? "있음" : "없음"}`,
    };
  }

  return {
    ok: result.ok,
    error: result.ok ? undefined : result.message,
    message: result.message,
  };
}

export async function updateBidStatusAction(
  _prev: BidActionState,
  formData: FormData,
): Promise<BidActionState> {
  const id = String(formData.get("id") ?? "").trim();
  const statusRaw = String(formData.get("status") ?? "").trim();
  if (!id || !isBidStatus(statusRaw)) {
    return { ok: false, error: "상태 값이 올바르지 않습니다." };
  }

  const result = await updateBidNoticeStatus({ id, status: statusRaw });
  if (!result.ok) {
    return { ok: false, error: result.error ?? "상태 변경 실패" };
  }

  let extra = "";
  if (statusRaw === "join") {
    const analysis = await runBidAnalysis(id);
    extra = analysis.ok
      ? ` · 분석: ${analysis.message}`
      : ` · 분석 실패: ${analysis.message}`;
  }

  revalidatePath("/hub/bidding");
  revalidatePath(`/hub/bidding/${id}`);
  return { ok: true, message: `상태를 바꿨습니다.${extra}` };
}

export async function updateBidMemoAction(
  _prev: BidActionState,
  formData: FormData,
): Promise<BidActionState> {
  const id = String(formData.get("id") ?? "").trim();
  const memo = String(formData.get("memo") ?? "");
  if (!id) {
    return { ok: false, error: "공고 ID가 없습니다." };
  }

  const result = await updateBidNoticeMemo({ id, memo });
  if (!result.ok) {
    return { ok: false, error: result.error ?? "메모 저장 실패" };
  }

  revalidatePath("/hub/bidding");
  revalidatePath(`/hub/bidding/${id}`);
  return { ok: true, message: "메모를 저장했습니다." };
}

export async function runBidAnalysisAction(
  prev: BidActionState,
  formData: FormData,
): Promise<BidActionState> {
  void prev;
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { ok: false, error: "공고 ID가 없습니다." };
  const result = await runBidAnalysis(id);
  revalidatePath("/hub/bidding");
  revalidatePath(`/hub/bidding/${id}`);
  return {
    ok: result.ok,
    error: result.ok ? undefined : result.message,
    message: result.message,
  };
}

export async function saveBidCompanyProfileAction(
  prev: BidActionState,
  formData: FormData,
): Promise<BidActionState> {
  void prev;
  const result = await saveBidCompanyProfile({
    companyName: String(formData.get("companyName") ?? ""),
    capabilities: String(formData.get("capabilities") ?? ""),
    licenses: String(formData.get("licenses") ?? ""),
    regions: String(formData.get("regionsText") ?? ""),
    notes: String(formData.get("notes") ?? ""),
  });
  if (!result.ok) {
    return { ok: false, error: result.error ?? "저장 실패" };
  }
  revalidatePath("/hub/bidding/settings");
  return { ok: true, message: "자격 프로필을 저장했습니다." };
}

export async function createBidExportTokenAction(
  prev: BidActionState,
  formData: FormData,
): Promise<BidActionState & { token?: string; expiresAt?: string }> {
  void prev;
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { ok: false, error: "공고 ID가 없습니다." };
  const result = await createBidExportToken(id);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  return {
    ok: true,
    message: "로컬 조립용 토큰을 발급했습니다. 값 공유 시 주의하세요.",
    token: result.token,
    expiresAt: result.expiresAt,
  };
}
