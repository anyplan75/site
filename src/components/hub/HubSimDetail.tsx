"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import {
  addSimPlacementAction,
  deleteSimPlacementAction,
  type SimActionState,
} from "@/app/hub/projects/sim-actions";
import {
  HUB_SIM_CATEGORY_LABEL,
  type HubSimCategory,
} from "@/lib/hub/sim-meta";
import { buildEquipmentList } from "@/lib/hub/sim-list";

export type SimCatalogView = {
  id: string;
  code: string;
  name: string;
  category: HubSimCategory;
  widthCells: number;
  depthCells: number;
};

export type SimRuleView = {
  catalogId: string;
  accessoryName: string;
  accessoryCategory: HubSimCategory;
  qtyPerUnit: number;
};

export type SimPlacementView = {
  id: string;
  catalogId: string;
  catalogName: string;
  catalogCategory: HubSimCategory;
  widthCells: number;
  depthCells: number;
  label: string;
  x: number;
  y: number;
  qty: number;
};

type Props = {
  mode: "mock" | "authenticated";
  projectId: string;
  projectName: string;
  spaceId: string;
  spaceTitle: string;
  spaceSummary: string;
  widthCells: number;
  depthCells: number;
  catalog: SimCatalogView[];
  rules: SimRuleView[];
  placements: SimPlacementView[];
  canWrite: boolean;
  loadError?: string | null;
};

const CAT_COLOR: Partial<Record<HubSimCategory, string>> = {
  stage: "bg-amber-900/50 text-amber-100",
  audio: "bg-sky-900/50 text-sky-100",
  light: "bg-violet-900/40 text-violet-100",
  led: "bg-teal-900/50 text-teal-100",
  power: "bg-rose-900/40 text-rose-100",
  other: "bg-zinc-700/60 text-zinc-100",
};

export function HubSimDetail({
  mode,
  projectId,
  projectName,
  spaceId,
  spaceTitle,
  spaceSummary,
  widthCells,
  depthCells,
  catalog,
  rules,
  placements: initialPlacements,
  canWrite,
  loadError = null,
}: Props) {
  const [placements, setPlacements] = useState(initialPlacements);
  const display = mode === "mock" ? placements : initialPlacements;
  const [selectedCatalogId, setSelectedCatalogId] = useState(
    catalog[0]?.id ?? "",
  );
  const [pendingXY, setPendingXY] = useState<{ x: number; y: number } | null>(
    null,
  );

  const [addState, addAction, addPending] = useActionState<
    SimActionState,
    FormData
  >(addSimPlacementAction, {});
  const [delState, delAction, delPending] = useActionState<
    SimActionState,
    FormData
  >(deleteSimPlacementAction, {});

  const list = useMemo(
    () =>
      buildEquipmentList(
        display.map((p) => ({
          catalogId: p.catalogId,
          catalogName: p.catalogName,
          catalogCategory: p.catalogCategory,
          qty: p.qty,
        })),
        rules,
      ),
    [display, rules],
  );

  const occupied = useMemo(() => {
    const set = new Set<string>();
    for (const p of display) {
      for (let dy = 0; dy < p.depthCells; dy++) {
        for (let dx = 0; dx < p.widthCells; dx++) {
          set.add(`${p.x + dx},${p.y + dy}`);
        }
      }
    }
    return set;
  }, [display]);

  const selected = catalog.find((c) => c.id === selectedCatalogId);

  function cellClick(x: number, y: number) {
    if (!canWrite || !selected) return;
    setPendingXY({ x, y });
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-3 text-sm">
        <Link
          href={`/hub/projects/${projectId}/sim`}
          className="text-accent hover:opacity-80"
        >
          ← 시뮬 공간 목록
        </Link>
        <Link
          href={`/hub/projects/${projectId}`}
          className="text-fg-muted hover:text-fg"
        >
          {projectName}
        </Link>
      </div>

      <header className="space-y-2">
        <p className="text-sm font-medium tracking-wide text-accent">시뮬레이션</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          {spaceTitle}
        </h1>
        {spaceSummary ? (
          <p className="max-w-2xl text-sm text-fg-muted">{spaceSummary}</p>
        ) : null}
        <p className="text-xs text-fg-muted">
          격자 {widthCells}×{depthCells} · 칸을 눌러 선택한 장비를 배치합니다.
        </p>
      </header>

      {loadError ? (
        <p className="rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-red-400">
          {loadError}
        </p>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]">
        <section className="space-y-4">
          {canWrite ? (
            <label className="block max-w-md space-y-1.5">
              <span className="text-sm text-fg-muted">배치할 장비</span>
              <select
                value={selectedCatalogId}
                onChange={(e) => setSelectedCatalogId(e.target.value)}
                className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent"
              >
                {catalog.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{HUB_SIM_CATEGORY_LABEL[c.category]}] {c.name} (
                    {c.widthCells}×{c.depthCells})
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div
            className="overflow-auto rounded-md border border-line bg-bg-elevated p-2"
            role="grid"
            aria-label="배치 격자"
          >
            <div
              className="inline-grid gap-px bg-line"
              style={{
                gridTemplateColumns: `repeat(${widthCells}, minmax(1.1rem, 1.4rem))`,
              }}
            >
              {Array.from({ length: depthCells }, (_, y) =>
                Array.from({ length: widthCells }, (_, x) => {
                  const key = `${x},${y}`;
                  const owner = display.find(
                    (p) =>
                      x >= p.x &&
                      y >= p.y &&
                      x < p.x + p.widthCells &&
                      y < p.y + p.depthCells,
                  );
                  const isOrigin = owner && owner.x === x && owner.y === y;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!canWrite}
                      onClick={() => cellClick(x, y)}
                      title={
                        owner
                          ? `${owner.catalogName}${owner.label ? ` (${owner.label})` : ""}`
                          : `${x},${y}`
                      }
                      className={`h-5 min-h-5 w-full min-w-[1.1rem] text-[0.55rem] leading-none ${
                        owner
                          ? CAT_COLOR[owner.catalogCategory] ??
                            "bg-zinc-700 text-zinc-100"
                          : "bg-bg text-fg-muted hover:bg-accent-soft"
                      } ${occupied.has(key) && !owner ? "opacity-40" : ""}`}
                    >
                      {isOrigin ? owner.catalogName.slice(0, 2) : ""}
                    </button>
                  );
                }),
              )}
            </div>
          </div>

          {pendingXY && canWrite && selected ? (
            mode === "mock" ? (
              <div className="space-y-2 rounded-md border border-line p-3">
                <p className="text-sm text-fg">
                  ({pendingXY.x}, {pendingXY.y})에 「{selected.name}」 배치
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="rounded-md border border-accent bg-accent-soft px-3 py-1.5 text-sm text-accent"
                    onClick={() => {
                      setPlacements((prev) => [
                        ...prev,
                        {
                          id: `mock-pl-${Date.now()}`,
                          catalogId: selected.id,
                          catalogName: selected.name,
                          catalogCategory: selected.category,
                          widthCells: selected.widthCells,
                          depthCells: selected.depthCells,
                          label: "",
                          x: pendingXY.x,
                          y: pendingXY.y,
                          qty: 1,
                        },
                      ]);
                      setPendingXY(null);
                    }}
                  >
                    배치 (미리보기)
                  </button>
                  <button
                    type="button"
                    className="text-sm text-fg-muted"
                    onClick={() => setPendingXY(null)}
                  >
                    취소
                  </button>
                </div>
              </div>
            ) : (
              <form
                action={addAction}
                className="space-y-3 rounded-md border border-line p-3"
              >
                <p className="text-sm text-fg">
                  ({pendingXY.x}, {pendingXY.y})에 「{selected.name}」 배치
                </p>
                <input type="hidden" name="projectId" value={projectId} />
                <input type="hidden" name="spaceId" value={spaceId} />
                <input type="hidden" name="catalogId" value={selected.id} />
                <input type="hidden" name="x" value={pendingXY.x} />
                <input type="hidden" name="y" value={pendingXY.y} />
                <label className="flex items-center gap-2 text-sm">
                  <span className="text-fg-muted">수량</span>
                  <input
                    name="qty"
                    type="number"
                    min={1}
                    max={99}
                    defaultValue={1}
                    className="w-20 rounded-md border border-line bg-bg-elevated px-2 py-1 text-fg"
                  />
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="text-fg-muted">라벨 (선택)</span>
                  <input
                    name="label"
                    className="w-full rounded-md border border-line bg-bg-elevated px-2 py-1 text-fg"
                    placeholder="예: FOH L"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={addPending}
                    className="rounded-md border border-accent bg-accent-soft px-3 py-1.5 text-sm text-accent disabled:opacity-50"
                  >
                    {addPending ? "배치 중…" : "배치"}
                  </button>
                  <button
                    type="button"
                    className="text-sm text-fg-muted"
                    onClick={() => setPendingXY(null)}
                  >
                    취소
                  </button>
                </div>
                {addState.error ? (
                  <p className="text-sm text-red-400" role="alert">
                    {addState.error}
                  </p>
                ) : null}
              </form>
            )
          ) : null}

          <ul className="divide-y divide-line border-y border-line">
            {display.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <span className="text-fg">
                  {p.catalogName}
                  {p.label ? ` · ${p.label}` : ""}
                  <span className="ml-2 text-xs text-fg-muted">
                    ({p.x},{p.y}) ×{p.qty}
                  </span>
                </span>
                {canWrite ? (
                  mode === "mock" ? (
                    <button
                      type="button"
                      className="text-xs text-fg-muted hover:text-fg"
                      onClick={() =>
                        setPlacements((prev) =>
                          prev.filter((x) => x.id !== p.id),
                        )
                      }
                    >
                      제거
                    </button>
                  ) : (
                    <form action={delAction}>
                      <input type="hidden" name="projectId" value={projectId} />
                      <input type="hidden" name="spaceId" value={spaceId} />
                      <input type="hidden" name="placementId" value={p.id} />
                      <button
                        type="submit"
                        disabled={delPending}
                        className="text-xs text-fg-muted hover:text-fg disabled:opacity-50"
                      >
                        제거
                      </button>
                    </form>
                  )
                ) : null}
              </li>
            ))}
          </ul>
          {delState.error ? (
            <p className="text-sm text-red-400" role="alert">
              {delState.error}
            </p>
          ) : null}
        </section>

        <aside className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-fg">
            설치 기기 목록
          </h2>
          <p className="text-xs leading-relaxed text-fg-muted">
            배치된 본품과, 규칙에 따른 부수 장비가 자동으로 합산됩니다.
          </p>
          {list.length === 0 ? (
            <p className="text-sm text-fg-muted">아직 배치가 없습니다.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {list.map((line) => (
                <li
                  key={`${line.kind}-${line.name}`}
                  className="flex items-baseline justify-between gap-2 border-b border-line pb-2"
                >
                  <span>
                    <span className="text-fg">{line.name}</span>
                    <span className="ml-1.5 text-xs text-fg-muted">
                      {HUB_SIM_CATEGORY_LABEL[line.category]}
                      {line.kind === "accessory" ? " · 부수" : ""}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium text-accent">
                    {line.qty}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
