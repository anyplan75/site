"use server";

import { revalidatePath } from "next/cache";
import { runBidCollect } from "@/lib/hub/bidding-collect";
import {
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

  revalidatePath("/hub/bidding");
  return { ok: true, message: "상태를 바꿨습니다." };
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
  return { ok: true, message: "메모를 저장했습니다." };
}
