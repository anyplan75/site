/** 설치 목록 집계 — 클라이언트에서도 쓰므로 서버 전용 import 금지 */

import type { HubSimCategory } from "@/lib/hub/sim-meta";

export type SimListPlacementInput = {
  catalogId: string;
  catalogName: string;
  catalogCategory: HubSimCategory;
  qty: number;
};

export type SimListRuleInput = {
  catalogId: string;
  accessoryName: string;
  accessoryCategory: HubSimCategory;
  qtyPerUnit: number;
};

export type SimListLine = {
  name: string;
  category: HubSimCategory;
  qty: number;
  kind: "placed" | "accessory";
  fromCatalogName?: string;
};

export function buildEquipmentList(
  placements: SimListPlacementInput[],
  rules: SimListRuleInput[],
): SimListLine[] {
  const placed = new Map<string, SimListLine>();
  for (const p of placements) {
    const key = `placed:${p.catalogId}`;
    const prev = placed.get(key);
    if (prev) prev.qty += p.qty;
    else {
      placed.set(key, {
        name: p.catalogName,
        category: p.catalogCategory,
        qty: p.qty,
        kind: "placed",
      });
    }
  }

  const accessories = new Map<string, SimListLine>();
  for (const p of placements) {
    for (const r of rules.filter((x) => x.catalogId === p.catalogId)) {
      const key = `acc:${r.accessoryName}`;
      const add = r.qtyPerUnit * p.qty;
      const prev = accessories.get(key);
      if (prev) prev.qty += add;
      else {
        accessories.set(key, {
          name: r.accessoryName,
          category: r.accessoryCategory,
          qty: add,
          kind: "accessory",
          fromCatalogName: p.catalogName,
        });
      }
    }
  }

  return [...placed.values(), ...accessories.values()].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "placed" ? -1 : 1;
    return a.name.localeCompare(b.name, "ko");
  });
}
