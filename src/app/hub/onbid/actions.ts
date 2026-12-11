"use server";

import { revalidatePath } from "next/cache";
import { runOnbidCollect } from "@/lib/hub/onbid-collect";
import {
  saveOnbidSettings,
  updateOnbidMemo,
  updateOnbidStatus,
} from "@/lib/hub/onbid";
import {
  isOnbidSource,
  isOnbidStatus,
  type OnbidSource,
  type OnbidStatus,
} from "@/lib/hub/onbid-shared";

function splitCsv(raw: string): string[] {
  return raw
    .split(/[,|\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function collectOnbidItemsAction(
  _prev: unknown,
  _formData: FormData,
): Promise<{ ok: boolean; message: string }> {
  const result = await runOnbidCollect({ useServiceRole: false });
  revalidatePath("/hub/onbid");
  return { ok: result.ok, message: result.message };
}

export async function saveOnbidSettingsAction(
  _prev: unknown,
  formData: FormData,
): Promise<{ ok: boolean; message: string }> {
  const regionMode = String(formData.get("regionMode") ?? "jeju");
  const regions =
    regionMode === "nationwide"
      ? []
      : splitCsv(String(formData.get("regions") ?? "제주특별자치도"));
  const keywords = splitCsv(String(formData.get("keywords") ?? ""));
  const excludeKeywords = splitCsv(
    String(formData.get("excludeKeywords") ?? ""),
  );
  const sources = splitCsv(String(formData.get("sources") ?? ""))
    .filter(isOnbidSource) as OnbidSource[];
  const prptDivCds = splitCsv(String(formData.get("prptDivCds") ?? ""));
  const pvct = String(formData.get("pvctTrgtYn") ?? "N") === "Y" ? "Y" : "N";

  const res = await saveOnbidSettings({
    regions,
    keywords,
    excludeKeywords,
    sources: sources.length > 0 ? sources : ["movable", "vehicle"],
    prptDivCds:
      prptDivCds.length > 0
        ? prptDivCds
        : ["0004", "0010", "0005", "0002"],
    pvctTrgtYn: pvct,
  });
  revalidatePath("/hub/onbid");
  revalidatePath("/hub/onbid/settings");
  return {
    ok: res.ok,
    message: res.ok
      ? "온비드 설정을 저장했습니다."
      : res.error ?? "저장 실패",
  };
}

export async function updateOnbidStatusAction(
  _prev: unknown,
  formData: FormData,
): Promise<{ ok: boolean; message: string }> {
  const id = String(formData.get("id") ?? "");
  const statusRaw = String(formData.get("status") ?? "");
  if (!id || !isOnbidStatus(statusRaw)) {
    return { ok: false, message: "잘못된 요청입니다." };
  }
  const res = await updateOnbidStatus({
    id,
    status: statusRaw as OnbidStatus,
  });
  revalidatePath("/hub/onbid");
  return {
    ok: res.ok,
    message: res.ok ? "상태를 바꿨습니다." : res.error ?? "실패",
  };
}

export async function updateOnbidMemoAction(
  _prev: unknown,
  formData: FormData,
): Promise<{ ok: boolean; message: string }> {
  const id = String(formData.get("id") ?? "");
  const memo = String(formData.get("memo") ?? "");
  if (!id) return { ok: false, message: "잘못된 요청입니다." };
  const res = await updateOnbidMemo({ id, memo });
  revalidatePath("/hub/onbid");
  return {
    ok: res.ok,
    message: res.ok ? "메모를 저장했습니다." : res.error ?? "실패",
  };
}
