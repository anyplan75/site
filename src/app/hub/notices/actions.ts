"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createHubNotice,
  updateHubNotice,
} from "@/lib/hub/notices";
import { isNoticeAudience } from "@/lib/hub/notice-shared";

export type NoticeFormState = {
  ok?: boolean;
  error?: string;
};

function readNoticeFields(formData: FormData) {
  const title = String(formData.get("title") ?? "");
  const body = String(formData.get("body") ?? "");
  const audienceRaw = String(formData.get("audience") ?? "internal").trim();
  const pinned = String(formData.get("pinned") ?? "") === "on";
  const publishedAtRaw = String(formData.get("publishedAt") ?? "").trim();

  if (!isNoticeAudience(audienceRaw)) {
    return { error: "올바른 공개 대상을 선택해 주세요." } as const;
  }

  return {
    title,
    body,
    audience: audienceRaw,
    pinned,
    publishedAt: publishedAtRaw || null,
  } as const;
}

/** 관리자가 새 공지를 작성합니다. */
export async function createHubNoticeAction(
  _prev: NoticeFormState,
  formData: FormData,
): Promise<NoticeFormState> {
  const fields = readNoticeFields(formData);
  if ("error" in fields) {
    return { ok: false, error: fields.error };
  }

  const result = await createHubNotice(fields);
  if (!result.ok || !result.id) {
    return { ok: false, error: result.error ?? "저장에 실패했습니다." };
  }

  revalidatePath("/hub");
  revalidatePath("/hub/notices");
  revalidatePath(`/hub/notices/${result.id}`);
  redirect(`/hub/notices/${result.id}`);
}

/** 관리자가 기존 공지를 수정합니다. */
export async function updateHubNoticeAction(
  _prev: NoticeFormState,
  formData: FormData,
): Promise<NoticeFormState> {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { ok: false, error: "공지 ID가 없습니다." };
  }

  const fields = readNoticeFields(formData);
  if ("error" in fields) {
    return { ok: false, error: fields.error };
  }

  const result = await updateHubNotice(id, fields);
  if (!result.ok) {
    return { ok: false, error: result.error ?? "저장에 실패했습니다." };
  }

  revalidatePath("/hub");
  revalidatePath("/hub/notices");
  revalidatePath(`/hub/notices/${id}`);
  revalidatePath(`/hub/notices/${id}/edit`);
  redirect(`/hub/notices/${id}`);
}
