"use server";

import { revalidatePath } from "next/cache";
import {
  addRoomNote,
  createProjectRoom,
  deleteProjectRoom,
  deleteRoomNote,
} from "@/lib/hub/rooms";

export type RoomActionState = {
  ok?: boolean;
  error?: string;
  id?: string;
};

function revalidateRoomPaths(projectId: string, roomId?: string) {
  revalidatePath(`/hub/projects/${projectId}`);
  revalidatePath(`/hub/projects/${projectId}/rooms`);
  if (roomId) {
    revalidatePath(`/hub/projects/${projectId}/rooms/${roomId}`);
  }
}

/** 프로젝트 소속(또는 관리자·임원)이 회의실을 만듭니다. */
export async function createProjectRoomAction(
  _prev: RoomActionState,
  formData: FormData,
): Promise<RoomActionState> {
  const projectId = String(formData.get("projectId") ?? "").trim();
  const title = String(formData.get("title") ?? "");
  const summary = String(formData.get("summary") ?? "");

  const result = await createProjectRoom({ projectId, title, summary });
  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidateRoomPaths(projectId, result.id);
  return { ok: true, id: result.id };
}

/** 논의·결정 기록을 남깁니다. */
export async function addRoomNoteAction(
  _prev: RoomActionState,
  formData: FormData,
): Promise<RoomActionState> {
  const projectId = String(formData.get("projectId") ?? "").trim();
  const roomId = String(formData.get("roomId") ?? "").trim();
  const body = String(formData.get("body") ?? "");
  const isDecision = String(formData.get("isDecision") ?? "") === "on";

  const result = await addRoomNote({ roomId, body, isDecision });
  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidateRoomPaths(projectId, roomId);
  return { ok: true, id: result.id };
}

/** 기록 삭제 (본인 또는 관리자·임원) */
export async function deleteRoomNoteAction(
  _prev: RoomActionState,
  formData: FormData,
): Promise<RoomActionState> {
  const projectId = String(formData.get("projectId") ?? "").trim();
  const roomId = String(formData.get("roomId") ?? "").trim();
  const noteId = String(formData.get("noteId") ?? "").trim();

  const result = await deleteRoomNote(noteId);
  if (!result.ok) {
    return { ok: false, error: result.error, id: noteId };
  }

  revalidateRoomPaths(projectId, roomId);
  return { ok: true, id: noteId };
}

/** 회의실 삭제 (관리자·임원) */
export async function deleteProjectRoomAction(
  _prev: RoomActionState,
  formData: FormData,
): Promise<RoomActionState> {
  const projectId = String(formData.get("projectId") ?? "").trim();
  const roomId = String(formData.get("roomId") ?? "").trim();

  const result = await deleteProjectRoom(roomId);
  if (!result.ok) {
    return { ok: false, error: result.error, id: roomId };
  }

  revalidateRoomPaths(projectId);
  return { ok: true, id: roomId };
}
