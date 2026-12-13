"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readOptionalUploadFile } from "@/lib/hub/doc-storage";
import { isHubVisibility } from "@/lib/hub/document-shared";
import {
  buildDefaultPayload,
  defaultRates,
  nextEstimateNo,
  todayQuoteDate,
  type EstimateDept,
  type EstimateInput,
  type EstimatePayload,
} from "@/lib/hub/estimate-shared";
import {
  cloneCompetitiveEstimate,
  createHubEstimate,
  deleteHubEstimate,
  publishHubEstimate,
  updateHubEstimate,
  upsertEstimateIssuer,
} from "@/lib/hub/estimates";

export type EstimateFormState = {
  ok?: boolean;
  error?: string;
  id?: string;
};

function parsePayload(raw: string): EstimatePayload {
  try {
    const parsed = JSON.parse(raw) as EstimatePayload;
    if (parsed?.departments?.audio && parsed?.departments?.video) {
      return parsed;
    }
  } catch {
    /* fall through */
  }
  return buildDefaultPayload();
}

function readEstimateFields(formData: FormData): EstimateInput | { error: string } {
  const visibilityRaw = String(formData.get("visibility") ?? "internal").trim();
  if (!isHubVisibility(visibilityRaw)) {
    return { error: "올바른 공개 범위를 선택해 주세요." };
  }

  const rates = defaultRates();
  const overheadRate = Number(formData.get("overheadRate") ?? rates.overheadRate);
  const profitRate = Number(formData.get("profitRate") ?? rates.profitRate);
  const vatRate = Number(formData.get("vatRate") ?? rates.vatRate);
  const discountAmount = Number(formData.get("discountAmount") ?? 0);

  return {
    estimateNo: String(formData.get("estimateNo") ?? ""),
    title: String(formData.get("title") ?? ""),
    visibility: visibilityRaw,
    issuerId: String(formData.get("issuerId") ?? "").trim() || null,
    isCompetitive: String(formData.get("isCompetitive") ?? "") === "1",
    sourceEstimateId: String(formData.get("sourceEstimateId") ?? "").trim() || null,
    recipient: String(formData.get("recipient") ?? ""),
    eventName: String(formData.get("eventName") ?? ""),
    eventDates: String(formData.get("eventDates") ?? ""),
    eventPlace: String(formData.get("eventPlace") ?? ""),
    quoteDate: String(formData.get("quoteDate") ?? ""),
    overheadRate,
    profitRate,
    vatRate,
    discountAmount,
    payload: parsePayload(String(formData.get("payloadJson") ?? "")),
    notes: String(formData.get("notes") ?? ""),
  };
}

function revalidateEstimatePaths(id?: string) {
  revalidatePath("/hub");
  revalidatePath("/hub/docs");
  revalidatePath("/hub/estimates");
  if (id) {
    revalidatePath(`/hub/estimates/${id}`);
    revalidatePath(`/hub/estimates/${id}/edit`);
    revalidatePath(`/hub/estimates/${id}/print`);
  }
}

export async function createHubEstimateAction(
  _prev: EstimateFormState,
  formData: FormData,
): Promise<EstimateFormState> {
  const fields = readEstimateFields(formData);
  if ("error" in fields) return { ok: false, error: fields.error };

  const result = await createHubEstimate(fields);
  if (!result.ok || !result.id) {
    return { ok: false, error: result.error ?? "저장에 실패했습니다." };
  }
  revalidateEstimatePaths(result.id);
  redirect(`/hub/estimates/${result.id}`);
}

export async function updateHubEstimateAction(
  _prev: EstimateFormState,
  formData: FormData,
): Promise<EstimateFormState> {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { ok: false, error: "견적 ID가 없습니다." };

  const fields = readEstimateFields(formData);
  if ("error" in fields) return { ok: false, error: fields.error };

  const result = await updateHubEstimate(id, fields);
  if (!result.ok) {
    return { ok: false, error: result.error ?? "저장에 실패했습니다." };
  }
  revalidateEstimatePaths(id);
  redirect(`/hub/estimates/${id}`);
}

export async function deleteHubEstimateAction(
  formData: FormData,
): Promise<void> {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;
  await deleteHubEstimate(id);
  revalidateEstimatePaths(id);
  redirect("/hub/estimates");
}

export async function cloneCompetitiveEstimateAction(
  _prev: EstimateFormState,
  formData: FormData,
): Promise<EstimateFormState> {
  const sourceId = String(formData.get("sourceId") ?? "").trim();
  const issuerId = String(formData.get("issuerId") ?? "").trim();
  if (!sourceId) return { ok: false, error: "원본 견적 ID가 없습니다." };
  if (!issuerId) return { ok: false, error: "대비견적 사업자를 선택해 주세요." };

  const result = await cloneCompetitiveEstimate(sourceId, issuerId);
  if (!result.ok || !result.id) {
    return { ok: false, error: result.error ?? "대비견적 생성에 실패했습니다." };
  }
  revalidateEstimatePaths(result.id);
  redirect(`/hub/estimates/${result.id}/edit`);
}

export async function publishHubEstimateAction(
  _prev: EstimateFormState,
  formData: FormData,
): Promise<EstimateFormState> {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { ok: false, error: "견적 ID가 없습니다." };

  const visibilityRaw = String(formData.get("visibility") ?? "internal").trim();
  if (!isHubVisibility(visibilityRaw)) {
    return { ok: false, error: "올바른 공개 범위를 선택해 주세요." };
  }

  const pdfFile = readOptionalUploadFile(formData, "pdf");
  const result = await publishHubEstimate(id, {
    visibility: visibilityRaw,
    pdfFile,
  });
  if (!result.ok) {
    return { ok: false, error: result.error ?? "발행에 실패했습니다." };
  }

  revalidateEstimatePaths(id);
  if (result.documentId) {
    revalidatePath(`/hub/docs/${result.documentId}`);
    redirect(`/hub/docs/${result.documentId}`);
  }
  redirect(`/hub/estimates/${id}`);
}

export async function createEstimateIssuerAction(
  _prev: EstimateFormState,
  formData: FormData,
): Promise<EstimateFormState> {
  const result = await upsertEstimateIssuer({
    displayName: String(formData.get("displayName") ?? ""),
    representative: String(formData.get("representative") ?? ""),
    bizNo: String(formData.get("bizNo") ?? ""),
    address: String(formData.get("address") ?? ""),
    bizType: String(formData.get("bizType") ?? ""),
    contact: String(formData.get("contact") ?? ""),
    validityNote: String(formData.get("validityNote") ?? ""),
    code: String(formData.get("code") ?? ""),
    isPrimary: false,
  });
  if (!result.ok) {
    return { ok: false, error: result.error ?? "저장 실패" };
  }
  revalidatePath("/hub/estimates");
  revalidatePath("/hub/estimates/new");
  return { ok: true, id: result.id };
}

/** 새 견적 기본값 프리필용 (클라에서 import 가능하도록 재export) */
export async function getEstimateDefaultsAction(): Promise<{
  estimateNo: string;
  quoteDate: string;
  payload: EstimatePayload;
  rates: ReturnType<typeof defaultRates>;
  depts: EstimateDept[];
}> {
  return {
    estimateNo: nextEstimateNo(),
    quoteDate: todayQuoteDate(),
    payload: buildDefaultPayload(),
    rates: defaultRates(),
    depts: ["audio", "video", "lighting"],
  };
}
