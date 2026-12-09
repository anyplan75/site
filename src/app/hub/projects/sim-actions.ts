"use server";

import { revalidatePath } from "next/cache";
import {
  addSimPlacement,
  createSimSpace,
  deleteSimPlacement,
  deleteSimSpace,
} from "@/lib/hub/sim";

export type SimActionState = {
  ok?: boolean;
  error?: string;
  id?: string;
};

function revalidateSim(projectId: string, spaceId?: string) {
  revalidatePath(`/hub/projects/${projectId}`);
  revalidatePath(`/hub/projects/${projectId}/sim`);
  if (spaceId) {
    revalidatePath(`/hub/projects/${projectId}/sim/${spaceId}`);
  }
}

export async function createSimSpaceAction(
  _prev: SimActionState,
  formData: FormData,
): Promise<SimActionState> {
  const projectId = String(formData.get("projectId") ?? "").trim();
  const title = String(formData.get("title") ?? "");
  const summary = String(formData.get("summary") ?? "");
  const widthCells = Number(formData.get("widthCells") ?? 24);
  const depthCells = Number(formData.get("depthCells") ?? 16);

  const result = await createSimSpace({
    projectId,
    title,
    summary,
    widthCells: Number.isFinite(widthCells) ? widthCells : 24,
    depthCells: Number.isFinite(depthCells) ? depthCells : 16,
  });
  if (!result.ok) return { ok: false, error: result.error };

  revalidateSim(projectId, result.id);
  return { ok: true, id: result.id };
}

export async function addSimPlacementAction(
  _prev: SimActionState,
  formData: FormData,
): Promise<SimActionState> {
  const projectId = String(formData.get("projectId") ?? "").trim();
  const spaceId = String(formData.get("spaceId") ?? "").trim();
  const catalogId = String(formData.get("catalogId") ?? "").trim();
  const x = Number(formData.get("x") ?? 0);
  const y = Number(formData.get("y") ?? 0);
  const qty = Number(formData.get("qty") ?? 1);
  const label = String(formData.get("label") ?? "");
  const rotationDeg = Number(formData.get("rotationDeg") ?? 0);

  const result = await addSimPlacement({
    spaceId,
    catalogId,
    x: Number.isFinite(x) ? x : 0,
    y: Number.isFinite(y) ? y : 0,
    qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
    label,
    rotationDeg: [0, 90, 180, 270].includes(rotationDeg) ? rotationDeg : 0,
  });
  if (!result.ok) return { ok: false, error: result.error };

  revalidateSim(projectId, spaceId);
  return { ok: true, id: result.id };
}

export async function deleteSimPlacementAction(
  _prev: SimActionState,
  formData: FormData,
): Promise<SimActionState> {
  const projectId = String(formData.get("projectId") ?? "").trim();
  const spaceId = String(formData.get("spaceId") ?? "").trim();
  const placementId = String(formData.get("placementId") ?? "").trim();

  const result = await deleteSimPlacement(placementId);
  if (!result.ok) return { ok: false, error: result.error, id: placementId };

  revalidateSim(projectId, spaceId);
  return { ok: true, id: placementId };
}

export async function deleteSimSpaceAction(
  _prev: SimActionState,
  formData: FormData,
): Promise<SimActionState> {
  const projectId = String(formData.get("projectId") ?? "").trim();
  const spaceId = String(formData.get("spaceId") ?? "").trim();

  const result = await deleteSimSpace(spaceId);
  if (!result.ok) return { ok: false, error: result.error, id: spaceId };

  revalidateSim(projectId);
  return { ok: true, id: spaceId };
}
