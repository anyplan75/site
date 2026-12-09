"use server";

import { revalidatePath } from "next/cache";
import {
  addProjectMember,
  createHubProject,
  removeProjectMember,
  updateHubProject,
} from "@/lib/hub/projects";
import { isHubProjectStatus } from "@/lib/hub/project-meta";

export type ProjectActionState = {
  ok?: boolean;
  error?: string;
  id?: string;
};

/** 관리자가 프로젝트를 만듭니다. */
export async function createHubProjectAction(
  _prev: ProjectActionState,
  formData: FormData,
): Promise<ProjectActionState> {
  const name = String(formData.get("name") ?? "");
  const summary = String(formData.get("summary") ?? "");
  const statusRaw = String(formData.get("status") ?? "active").trim();
  const status = isHubProjectStatus(statusRaw) ? statusRaw : "active";

  const result = await createHubProject({ name, summary, status });
  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidatePath("/hub/projects");
  return { ok: true, id: result.id };
}

/** 관리자·임원이 프로젝트 정보를 수정합니다. */
export async function updateHubProjectAction(
  _prev: ProjectActionState,
  formData: FormData,
): Promise<ProjectActionState> {
  const projectId = String(formData.get("projectId") ?? "").trim();
  const name = String(formData.get("name") ?? "");
  const summary = String(formData.get("summary") ?? "");
  const statusRaw = String(formData.get("status") ?? "active").trim();
  const status = isHubProjectStatus(statusRaw) ? statusRaw : "active";

  const result = await updateHubProject({
    projectId,
    name,
    summary,
    status,
  });
  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidatePath("/hub/projects");
  revalidatePath(`/hub/projects/${projectId}`);
  return { ok: true, id: projectId };
}

/** 관리자·임원이 멤버를 프로젝트에 배정합니다. */
export async function addHubProjectMemberAction(
  _prev: ProjectActionState,
  formData: FormData,
): Promise<ProjectActionState> {
  const projectId = String(formData.get("projectId") ?? "").trim();
  const profileId = String(formData.get("profileId") ?? "").trim();

  const result = await addProjectMember(projectId, profileId);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidatePath("/hub/projects");
  revalidatePath(`/hub/projects/${projectId}`);
  return { ok: true, id: projectId };
}

/** 관리자·임원이 프로젝트에서 멤버를 뺍니다. */
export async function removeHubProjectMemberAction(
  _prev: ProjectActionState,
  formData: FormData,
): Promise<ProjectActionState> {
  const projectId = String(formData.get("projectId") ?? "").trim();
  const profileId = String(formData.get("profileId") ?? "").trim();

  const result = await removeProjectMember(projectId, profileId);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidatePath("/hub/projects");
  revalidatePath(`/hub/projects/${projectId}`);
  return { ok: true, id: projectId };
}
