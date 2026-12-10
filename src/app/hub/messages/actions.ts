"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createGroupChannel,
  deleteChannelMessage,
  ensureDmChannel,
  markChannelRead,
  sendChannelMessage,
} from "@/lib/hub/messages";
import {
  removePushSubscription,
  savePushSubscription,
} from "@/lib/hub/push";

export type MessageActionState = {
  error?: string;
  ok?: boolean;
};

export async function openDmAction(
  _prev: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const otherId = String(formData.get("otherId") ?? "").trim();
  if (!otherId) {
    return { error: "상대를 선택해 주세요." };
  }

  const { channelId, error } = await ensureDmChannel(otherId);
  if (error || !channelId) {
    return { error: error ?? "DM을 열지 못했습니다." };
  }

  revalidatePath("/hub/messages");
  redirect(`/hub/messages/${channelId}`);
}

export async function createGroupAction(
  _prev: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const title = String(formData.get("title") ?? "").trim();
  const memberIds = formData
    .getAll("memberIds")
    .map((v) => String(v).trim())
    .filter(Boolean);

  const { channelId, error } = await createGroupChannel(title, memberIds);
  if (error || !channelId) {
    return { error: error ?? "그룹을 만들지 못했습니다." };
  }

  revalidatePath("/hub/messages");
  redirect(`/hub/messages/${channelId}`);
}

export async function sendMessageAction(
  _prev: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const channelId = String(formData.get("channelId") ?? "").trim();
  const body = String(formData.get("body") ?? "");

  const { error } = await sendChannelMessage(channelId, body);
  if (error) {
    return { error };
  }

  revalidatePath(`/hub/messages/${channelId}`);
  revalidatePath("/hub/messages");
  return { ok: true };
}

export async function deleteMessageAction(
  _prev: MessageActionState,
  formData: FormData,
): Promise<MessageActionState> {
  const messageId = String(formData.get("messageId") ?? "").trim();
  const channelId = String(formData.get("channelId") ?? "").trim();

  const { error } = await deleteChannelMessage(messageId);
  if (error) {
    return { error };
  }

  if (channelId) {
    revalidatePath(`/hub/messages/${channelId}`);
  }
  revalidatePath("/hub/messages");
  return { ok: true };
}

export async function markChannelReadAction(
  channelId: string,
): Promise<MessageActionState> {
  const id = channelId.trim();
  if (!id) return { error: "대화를 찾을 수 없습니다." };

  const { error } = await markChannelRead(id);
  if (error) return { error };

  revalidatePath(`/hub/messages/${id}`);
  revalidatePath("/hub/messages");
  revalidatePath("/hub");
  return { ok: true };
}

export async function savePushSubscriptionAction(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
}): Promise<MessageActionState> {
  const { error } = await savePushSubscription(input);
  if (error) return { error };
  return { ok: true };
}

export async function removePushSubscriptionAction(
  endpoint: string,
): Promise<MessageActionState> {
  const { error } = await removePushSubscription(endpoint);
  if (error) return { error };
  return { ok: true };
}
