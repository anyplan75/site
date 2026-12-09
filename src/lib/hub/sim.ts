import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import { canEditProject } from "@/lib/hub/roles";
import {
  isHubSimCategory,
  type HubSimCategory,
} from "@/lib/hub/sim-meta";
import {
  buildEquipmentList,
  type SimListLine,
} from "@/lib/hub/sim-list";

export type { HubSimCategory } from "@/lib/hub/sim-meta";
export {
  HUB_SIM_CATEGORIES,
  HUB_SIM_CATEGORY_LABEL,
  isHubSimCategory,
} from "@/lib/hub/sim-meta";
export { buildEquipmentList } from "@/lib/hub/sim-list";
export type { SimListLine as HubSimListLine } from "@/lib/hub/sim-list";

async function createBearerClient() {
  const cookieClient = await createServerSupabaseClient();
  const { data, error } = await cookieClient.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error(
      error?.message ||
        "로그인 세션 토큰이 없습니다. 다시 로그인해 주세요.",
    );
  }
  return createAuthedSupabaseClient(token);
}

export type HubSimCatalogItem = {
  id: string;
  code: string;
  name: string;
  category: HubSimCategory;
  widthCells: number;
  depthCells: number;
  notes: string;
};

export type HubSimAccessoryRule = {
  catalogId: string;
  accessoryName: string;
  accessoryCategory: HubSimCategory;
  qtyPerUnit: number;
};

export type HubSimSpace = {
  id: string;
  projectId: string;
  title: string;
  summary: string;
  widthCells: number;
  depthCells: number;
  updatedAt: string;
  placementCount: number;
};

export type HubSimPlacement = {
  id: string;
  spaceId: string;
  catalogId: string;
  catalogName: string;
  catalogCategory: HubSimCategory;
  widthCells: number;
  depthCells: number;
  label: string;
  x: number;
  y: number;
  rotationDeg: number;
  qty: number;
};

const SQL_HINT =
  "supabase/sim.sql 을 Supabase SQL Editor에서 실행했는지 확인해 주세요. (projects.sql 선행)";

/** 서버용 래퍼 — 배치·규칙으로 설치 목록 생성 */
export function listLinesFromPlacements(
  placements: HubSimPlacement[],
  rules: HubSimAccessoryRule[],
): SimListLine[] {
  return buildEquipmentList(
    placements.map((p) => ({
      catalogId: p.catalogId,
      catalogName: p.catalogName,
      catalogCategory: p.catalogCategory,
      qty: p.qty,
    })),
    rules,
  );
}

export async function listSimCatalog(): Promise<{
  items: HubSimCatalogItem[];
  rules: HubSimAccessoryRule[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { items: [], rules: [], error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { items: [], rules: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const [{ data: catalog, error: cErr }, { data: rules, error: rErr }] =
      await Promise.all([
        supabase
          .from("hub_sim_catalog")
          .select("id, code, name, category, width_cells, depth_cells, notes")
          .order("sort_order", { ascending: true }),
        supabase
          .from("hub_sim_accessory_rules")
          .select(
            "catalog_id, accessory_name, accessory_category, qty_per_unit",
          ),
      ]);

    if (cErr || rErr) {
      const err = cErr || rErr!;
      return {
        items: [],
        rules: [],
        error:
          err.code === "42P01" || err.code === "42501"
            ? `카탈로그를 읽을 수 없습니다. ${SQL_HINT}`
            : `카탈로그 오류: ${err.message}`,
      };
    }

    const items = (catalog ?? [])
      .map((row) => {
        const r = row as {
          id: string;
          code: string;
          name: string;
          category: string;
          width_cells: number;
          depth_cells: number;
          notes: string | null;
        };
        if (!isHubSimCategory(r.category)) return null;
        return {
          id: r.id,
          code: r.code,
          name: r.name,
          category: r.category,
          widthCells: r.width_cells,
          depthCells: r.depth_cells,
          notes: r.notes ?? "",
        } satisfies HubSimCatalogItem;
      })
      .filter((x): x is HubSimCatalogItem => x !== null);

    const ruleList: HubSimAccessoryRule[] = (rules ?? [])
      .map((row) => {
        const r = row as {
          catalog_id: string;
          accessory_name: string;
          accessory_category: string;
          qty_per_unit: number;
        };
        if (!isHubSimCategory(r.accessory_category)) return null;
        return {
          catalogId: r.catalog_id,
          accessoryName: r.accessory_name,
          accessoryCategory: r.accessory_category,
          qtyPerUnit: r.qty_per_unit,
        };
      })
      .filter((x): x is HubSimAccessoryRule => x !== null);

    return { items, rules: ruleList };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { items: [], rules: [], error: message };
  }
}

export async function listSimSpaces(projectId: string): Promise<{
  spaces: HubSimSpace[];
  error?: string;
}> {
  if (!projectId) {
    return { spaces: [], error: "프로젝트를 찾을 수 없습니다." };
  }
  if (!isSupabaseConfigured()) {
    return { spaces: [], error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { spaces: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_sim_spaces")
      .select(
        "id, project_id, title, summary, width_cells, depth_cells, updated_at, hub_sim_placements(count)",
      )
      .eq("project_id", projectId)
      .order("updated_at", { ascending: false });

    if (error) {
      return {
        spaces: [],
        error:
          error.code === "42P01" || error.code === "42501"
            ? `시뮬 공간을 읽을 수 없습니다. ${SQL_HINT}`
            : `목록 오류: ${error.message}`,
      };
    }

    const spaces = (data ?? []).map((row) => {
      const r = row as {
        id: string;
        project_id: string;
        title: string;
        summary: string | null;
        width_cells: number;
        depth_cells: number;
        updated_at: string;
        hub_sim_placements?: { count: number }[] | null;
      };
      return {
        id: r.id,
        projectId: r.project_id,
        title: r.title,
        summary: r.summary ?? "",
        widthCells: r.width_cells,
        depthCells: r.depth_cells,
        updatedAt: r.updated_at,
        placementCount: Array.isArray(r.hub_sim_placements)
          ? Number(r.hub_sim_placements[0]?.count ?? 0)
          : 0,
      } satisfies HubSimSpace;
    });

    return { spaces };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { spaces: [], error: message };
  }
}

export async function getSimSpace(spaceId: string): Promise<{
  space: HubSimSpace | null;
  placements: HubSimPlacement[];
  error?: string;
}> {
  if (!spaceId) {
    return { space: null, placements: [], error: "공간을 찾을 수 없습니다." };
  }
  if (!isSupabaseConfigured()) {
    return {
      space: null,
      placements: [],
      error: "Auth가 설정되지 않았습니다.",
    };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { space: null, placements: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data: spaceRow, error: spaceErr } = await supabase
      .from("hub_sim_spaces")
      .select(
        "id, project_id, title, summary, width_cells, depth_cells, updated_at",
      )
      .eq("id", spaceId)
      .maybeSingle();

    if (spaceErr) {
      return {
        space: null,
        placements: [],
        error:
          spaceErr.code === "42P01" || spaceErr.code === "42501"
            ? `공간을 읽을 수 없습니다. ${SQL_HINT}`
            : `공간 오류: ${spaceErr.message}`,
      };
    }
    if (!spaceRow) {
      return {
        space: null,
        placements: [],
        error: "공간이 없거나 볼 권한이 없습니다.",
      };
    }

    const { data: placeRows, error: placeErr } = await supabase
      .from("hub_sim_placements")
      .select(
        "id, space_id, catalog_id, label, x, y, rotation_deg, qty, hub_sim_catalog(name, category, width_cells, depth_cells)",
      )
      .eq("space_id", spaceId)
      .order("created_at", { ascending: true });

    if (placeErr) {
      return {
        space: mapSpace(spaceRow, 0),
        placements: [],
        error: `배치를 불러오지 못했습니다: ${placeErr.message}`,
      };
    }

    const placements: HubSimPlacement[] = (placeRows ?? [])
      .map((row) => {
        const r = row as {
          id: string;
          space_id: string;
          catalog_id: string;
          label: string | null;
          x: number;
          y: number;
          rotation_deg: number;
          qty: number;
          hub_sim_catalog:
            | {
                name: string;
                category: string;
                width_cells: number;
                depth_cells: number;
              }
            | {
                name: string;
                category: string;
                width_cells: number;
                depth_cells: number;
              }[]
            | null;
        };
        const cat = Array.isArray(r.hub_sim_catalog)
          ? r.hub_sim_catalog[0]
          : r.hub_sim_catalog;
        if (!cat || !isHubSimCategory(cat.category)) return null;
        return {
          id: r.id,
          spaceId: r.space_id,
          catalogId: r.catalog_id,
          catalogName: cat.name,
          catalogCategory: cat.category,
          widthCells: cat.width_cells,
          depthCells: cat.depth_cells,
          label: r.label ?? "",
          x: r.x,
          y: r.y,
          rotationDeg: r.rotation_deg,
          qty: r.qty,
        } satisfies HubSimPlacement;
      })
      .filter((x): x is HubSimPlacement => x !== null);

    return {
      space: mapSpace(spaceRow, placements.length),
      placements,
    };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { space: null, placements: [], error: message };
  }
}

function mapSpace(
  row: unknown,
  placementCount: number,
): HubSimSpace {
  const r = row as {
    id: string;
    project_id: string;
    title: string;
    summary: string | null;
    width_cells: number;
    depth_cells: number;
    updated_at: string;
  };
  return {
    id: r.id,
    projectId: r.project_id,
    title: r.title,
    summary: r.summary ?? "",
    widthCells: r.width_cells,
    depthCells: r.depth_cells,
    updatedAt: r.updated_at,
    placementCount,
  };
}

export async function createSimSpace(input: {
  projectId: string;
  title: string;
  summary?: string;
  widthCells?: number;
  depthCells?: number;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const projectId = input.projectId.trim();
  const title = input.title.trim();
  if (!projectId) return { ok: false, error: "프로젝트를 찾을 수 없습니다." };
  if (!title) return { ok: false, error: "공간 이름을 입력해 주세요." };

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { ok: false, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_sim_spaces")
      .insert({
        project_id: projectId,
        title,
        summary: (input.summary ?? "").trim(),
        width_cells: input.widthCells ?? 24,
        depth_cells: input.depthCells ?? 16,
        created_by: session.userId,
      })
      .select("id")
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error:
          error.code === "42501" || error.code === "42P01"
            ? `공간 생성이 거부되었습니다. ${SQL_HINT}`
            : `생성 실패: ${error.message}`,
      };
    }
    if (!data?.id) return { ok: false, error: "공간이 생성되지 않았습니다." };
    return { ok: true, id: data.id as string };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

export async function addSimPlacement(input: {
  spaceId: string;
  catalogId: string;
  x: number;
  y: number;
  qty?: number;
  label?: string;
  rotationDeg?: number;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  if (!input.spaceId || !input.catalogId) {
    return { ok: false, error: "공간과 장비를 선택해 주세요." };
  }
  if (input.x < 0 || input.y < 0) {
    return { ok: false, error: "좌표가 올바르지 않습니다." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { ok: false, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_sim_placements")
      .insert({
        space_id: input.spaceId,
        catalog_id: input.catalogId,
        x: input.x,
        y: input.y,
        qty: input.qty ?? 1,
        label: (input.label ?? "").trim(),
        rotation_deg: input.rotationDeg ?? 0,
        created_by: session.userId,
      })
      .select("id")
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error:
          error.code === "42501" || error.code === "42P01"
            ? `배치가 거부되었습니다. ${SQL_HINT}`
            : `배치 실패: ${error.message}`,
      };
    }
    if (!data?.id) return { ok: false, error: "배치가 저장되지 않았습니다." };
    return { ok: true, id: data.id as string };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

export async function deleteSimPlacement(
  placementId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!placementId.trim()) {
    return { ok: false, error: "배치를 찾을 수 없습니다." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { ok: false, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { error } = await supabase
      .from("hub_sim_placements")
      .delete()
      .eq("id", placementId);
    if (error) {
      return { ok: false, error: `삭제 실패: ${error.message}` };
    }
    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

export async function deleteSimSpace(
  spaceId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!spaceId.trim()) {
    return { ok: false, error: "공간을 찾을 수 없습니다." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn || !session.role || !canEditProject(session.role)) {
    return {
      ok: false,
      error: "관리자·임원만 공간을 삭제할 수 있습니다.",
    };
  }

  try {
    const supabase = await createBearerClient();
    const { error } = await supabase
      .from("hub_sim_spaces")
      .delete()
      .eq("id", spaceId);
    if (error) {
      return { ok: false, error: `삭제 실패: ${error.message}` };
    }
    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}
