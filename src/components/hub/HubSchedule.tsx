"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import {
  HubListSearch,
  matchesHubSearch,
} from "@/components/hub/HubListSearch";
import { useHubRole } from "@/components/hub/HubRoleContext";
import {
  HubShareVisibility,
  type PickerMember,
  type PickerProject,
  type ShareItemView,
} from "@/components/hub/HubShareVisibility";
import {
  HUB_SHARE_KIND_LABEL,
} from "@/lib/hub/visibility-meta";
import { canEditProject } from "@/lib/hub/roles";

type HubScheduleProps = {
  mode: "mock" | "authenticated";
  items: ShareItemView[];
  members: PickerMember[];
  projects: PickerProject[];
  loadError?: string | null;
};

type ViewMode = "month" | "week" | "list";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;

/** whenLabel 앞의 YYYY-MM-DD 를 캘린더 키로 씁니다. */
export function dayKeyFromWhenLabel(whenLabel: string): string | null {
  const m = whenLabel.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

function seoulParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
  };
}

function todayKeySeoul() {
  const { year, month, day } = seoulParts();
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function monthLabel(year: number, monthIndex: number) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "long",
  }).format(new Date(Date.UTC(year, monthIndex, 1, 12)));
}

function dayKeyFromYmd(year: number, monthIndex: number, day: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function buildMonthCells(year: number, monthIndex: number) {
  const first = new Date(Date.UTC(year, monthIndex, 1, 12));
  const startWeekday = first.getUTCDay();
  const daysInMonth = new Date(
    Date.UTC(year, monthIndex + 1, 0, 12),
  ).getUTCDate();
  const cells: ({ day: number; key: string } | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({ day, key: dayKeyFromYmd(year, monthIndex, day) });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function weekKeysForDay(dayKey: string): string[] {
  const [y, m, d] = dayKey.split("-").map(Number);
  const utcNoon = new Date(Date.UTC(y, m - 1, d, 12));
  const weekday = utcNoon.getUTCDay();
  const sunday = new Date(utcNoon);
  sunday.setUTCDate(utcNoon.getUTCDate() - weekday);
  return Array.from({ length: 7 }, (_, i) => {
    const cur = new Date(sunday);
    cur.setUTCDate(sunday.getUTCDate() + i);
    return `${cur.getUTCFullYear()}-${String(cur.getUTCMonth() + 1).padStart(2, "0")}-${String(cur.getUTCDate()).padStart(2, "0")}`;
  });
}

function weekRangeLabel(keys: string[]) {
  if (keys.length < 7) return "";
  const fmt = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      month: "long",
      day: "numeric",
    }).format(new Date(Date.UTC(y, m - 1, d, 12)));
  };
  const startY = keys[0].slice(0, 4);
  const endY = keys[6].slice(0, 4);
  if (startY === endY) {
    return `${startY}년 ${fmt(keys[0])} – ${fmt(keys[6])}`;
  }
  return `${fmt(keys[0])} – ${fmt(keys[6])}`;
}

function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const cur = new Date(Date.UTC(y, m - 1, d, 12));
  cur.setUTCDate(cur.getUTCDate() + deltaDays);
  return `${cur.getUTCFullYear()}-${String(cur.getUTCMonth() + 1).padStart(2, "0")}-${String(cur.getUTCDate()).padStart(2, "0")}`;
}

function timeHint(whenLabel: string): string {
  const m = whenLabel.trim().match(/^\d{4}-\d{2}-\d{2}\s+(\d{1,2}:\d{2})/);
  return m ? m[1] : "";
}

export function HubSchedule({
  mode,
  items,
  members,
  projects,
  loadError = null,
}: HubScheduleProps) {
  const { role } = useHubRole();
  const canEdit = canEditProject(role);
  const todayKey = todayKeySeoul();
  const [view, setView] = useState<ViewMode>("month");
  const [selectedDay, setSelectedDay] = useState<string | null>(todayKey);
  const [focusDay, setFocusDay] = useState(todayKey);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  const now = seoulParts();
  const [cursorYear, setCursorYear] = useState(now.year);
  const [cursorMonth, setCursorMonth] = useState(now.month - 1);

  const filteredItems = useMemo(
    () =>
      items.filter((item) =>
        matchesHubSearch(
          deferredQuery,
          item.title,
          item.body,
          item.whenLabel,
          item.place,
          HUB_SHARE_KIND_LABEL[item.kind],
          item.status,
          ...item.audiences.map((a) => a.label),
        ),
      ),
    [items, deferredQuery],
  );

  const datedItems = useMemo(
    () =>
      filteredItems
        .map((item) => ({ item, dayKey: dayKeyFromWhenLabel(item.whenLabel) }))
        .filter(
          (x): x is { item: ShareItemView; dayKey: string } => x.dayKey !== null,
        ),
    [filteredItems],
  );

  const byDay = useMemo(() => {
    const map = new Map<string, ShareItemView[]>();
    for (const { item, dayKey } of datedItems) {
      const list = map.get(dayKey) ?? [];
      list.push(item);
      map.set(dayKey, list);
    }
    return map;
  }, [datedItems]);

  const monthCells = buildMonthCells(cursorYear, cursorMonth);
  const weekKeys = weekKeysForDay(focusDay);

  const undatedCount = filteredItems.length - datedItems.length;

  function shiftMonth(delta: number) {
    const d = new Date(Date.UTC(cursorYear, cursorMonth + delta, 1, 12));
    setCursorYear(d.getUTCFullYear());
    setCursorMonth(d.getUTCMonth());
    setSelectedDay(null);
  }

  function shiftWeek(deltaWeeks: number) {
    const next = shiftDayKey(focusDay, deltaWeeks * 7);
    setFocusDay(next);
    setSelectedDay(next);
    const [y, m] = next.split("-").map(Number);
    setCursorYear(y);
    setCursorMonth(m - 1);
  }

  function goToday() {
    const key = todayKeySeoul();
    setFocusDay(key);
    setSelectedDay(key);
    const { year, month } = seoulParts();
    setCursorYear(year);
    setCursorMonth(month - 1);
  }

  const selectedDayItems =
    selectedDay != null ? (byDay.get(selectedDay) ?? []) : [];

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
          일정·업무
        </h1>
        <p className="max-w-xl text-base text-fg-muted">
          월·주 캘린더와 목록으로 본인에게 공개된 일정·업무를 봅니다. 공개
          대상은 인원 또는 프로젝트 그룹으로 정합니다.
        </p>
        {canEdit ? (
          <p className="text-sm text-fg-muted">
            관리자·임원 — 아래에서 항목을 만들고 공개 범위를 설정하거나,{" "}
            <Link
              href="/hub/projects"
              className="text-accent transition-opacity hover:opacity-80"
            >
              프로젝트
            </Link>
            상세에서도 같은 작업을 할 수 있습니다. 캘린더에 넣으려면 「언제」에{" "}
            <span className="text-fg">YYYY-MM-DD</span> 형식을 넣어 주세요.
          </p>
        ) : null}
        {mode === "mock" ? (
          <p className="text-sm text-fg-muted">
            mock 미리보기입니다. Auth·SQL 연결 후 실제 공개 범위가 적용됩니다.
          </p>
        ) : null}
      </header>

      {items.length > 0 ? (
        <HubListSearch
          value={query}
          onChange={setQuery}
          placeholder="제목·장소·날짜·공개대상 검색"
          label="일정·업무 검색"
          resultCount={filteredItems.length}
          totalCount={items.length}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap gap-3 text-sm"
          role="tablist"
          aria-label="일정 보기"
        >
          {(
            [
              ["month", "월"],
              ["week", "주"],
              ["list", "목록"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setView(id)}
              className={
                view === id
                  ? "border-b border-accent pb-1 text-accent"
                  : "pb-1 text-fg-muted transition-opacity hover:opacity-80"
              }
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={goToday}
          className="text-sm text-fg-muted transition-opacity hover:opacity-80"
        >
          오늘
        </button>
      </div>

      {loadError && view !== "list" ? (
        <p className="text-sm text-red-400" role="alert">
          {loadError}
        </p>
      ) : null}

      {view === "month" ? (
        <section className="space-y-4" aria-label="월 캘린더">
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="text-sm text-fg-muted transition-opacity hover:opacity-80"
            >
              ← 이전 달
            </button>
            <h2 className="font-display text-lg font-semibold text-fg">
              {monthLabel(cursorYear, cursorMonth)}
            </h2>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="text-sm text-fg-muted transition-opacity hover:opacity-80"
            >
              다음 달 →
            </button>
          </div>
          <div className="grid grid-cols-7 gap-px border border-line bg-line text-xs">
            {WEEKDAYS.map((w) => (
              <div
                key={w}
                className="bg-bg py-2 text-center text-fg-muted"
              >
                {w}
              </div>
            ))}
            {monthCells.map((cell, idx) => {
              if (!cell) {
                return (
                  <div key={`e-${idx}`} className="min-h-24 bg-bg p-1.5" />
                );
              }
              const dayItems = byDay.get(cell.key) ?? [];
              const selected = selectedDay === cell.key;
              const isToday = cell.key === todayKey;
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => {
                    setSelectedDay(cell.key);
                    setFocusDay(cell.key);
                  }}
                  className={`min-h-24 bg-bg p-1.5 text-left transition-opacity hover:opacity-90 ${
                    selected ? "ring-1 ring-inset ring-accent" : ""
                  }`}
                >
                  <span
                    className={`text-xs ${
                      isToday ? "font-semibold text-accent" : "text-fg"
                    }`}
                  >
                    {cell.day}
                  </span>
                  <ul className="mt-1 space-y-0.5">
                    {dayItems.slice(0, 3).map((ev) => (
                      <li
                        key={ev.id}
                        className="truncate text-[10px] leading-snug text-accent"
                      >
                        {timeHint(ev.whenLabel)} {ev.title}
                      </li>
                    ))}
                    {dayItems.length > 3 ? (
                      <li className="text-[10px] text-fg-muted">
                        +{dayItems.length - 3}
                      </li>
                    ) : null}
                  </ul>
                </button>
              );
            })}
          </div>
          {undatedCount > 0 ? (
            <p className="text-sm text-fg-muted">
              날짜(YYYY-MM-DD)가 없는 항목 {undatedCount}건은 목록 탭에서
              확인하세요.
            </p>
          ) : null}
          {selectedDay ? (
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-fg">
                {selectedDay} 일정·업무
              </h3>
              {selectedDayItems.length === 0 ? (
                <p className="text-sm text-fg-muted">이 날 항목이 없습니다.</p>
              ) : (
                <ul className="divide-y divide-line border-y border-line">
                  {selectedDayItems.map((ev) => (
                    <li key={ev.id} className="space-y-1 py-3">
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-fg-muted">
                        <span className="text-accent">{ev.status}</span>
                        <span>{HUB_SHARE_KIND_LABEL[ev.kind]}</span>
                        <span>{ev.whenLabel}</span>
                        {ev.place ? <span>{ev.place}</span> : null}
                      </div>
                      <p className="text-fg">{ev.title}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </section>
      ) : null}

      {view === "week" ? (
        <section className="space-y-4" aria-label="주 캘린더">
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => shiftWeek(-1)}
              className="text-sm text-fg-muted transition-opacity hover:opacity-80"
            >
              ← 이전 주
            </button>
            <h2 className="font-display text-lg font-semibold text-fg">
              {weekRangeLabel(weekKeys)}
            </h2>
            <button
              type="button"
              onClick={() => shiftWeek(1)}
              className="text-sm text-fg-muted transition-opacity hover:opacity-80"
            >
              다음 주 →
            </button>
          </div>
          <div className="grid gap-px border border-line bg-line sm:grid-cols-7">
            {weekKeys.map((key, i) => {
              const dayItems = byDay.get(key) ?? [];
              const isToday = key === todayKey;
              const selected = selectedDay === key;
              const dayNum = Number(key.slice(8, 10));
              return (
                <div
                  key={key}
                  className={`min-h-40 bg-bg p-2 ${
                    selected ? "ring-1 ring-inset ring-accent" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDay(key);
                      setFocusDay(key);
                    }}
                    className="mb-2 flex w-full items-baseline justify-between gap-2 text-left"
                  >
                    <span className="text-xs text-fg-muted">
                      {WEEKDAYS[i]}
                    </span>
                    <span
                      className={`text-sm ${
                        isToday ? "font-semibold text-accent" : "text-fg"
                      }`}
                    >
                      {dayNum}
                    </span>
                  </button>
                  <ul className="space-y-2">
                    {dayItems.length === 0 ? (
                      <li className="text-[11px] text-fg-muted">없음</li>
                    ) : (
                      dayItems.map((ev) => (
                        <li
                          key={ev.id}
                          className="text-[11px] leading-snug text-fg"
                        >
                          <span className="text-accent">
                            {timeHint(ev.whenLabel) ||
                              HUB_SHARE_KIND_LABEL[ev.kind]}
                          </span>{" "}
                          {ev.title}
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {view === "list" ? (
        <HubShareVisibility
          mode={mode}
          items={filteredItems}
          members={members}
          projects={projects}
          loadError={loadError}
          title="공개된 목록"
          description="인원·프로젝트 그룹 공개 설정에 따라 필터됩니다. 회의실·시뮬레이션은 포함하지 않습니다. 캘린더 표시는 「언제」에 YYYY-MM-DD로 시작하면 됩니다."
        />
      ) : (
        <div className="border-t border-line pt-8">
          <HubShareVisibility
            mode={mode}
            items={filteredItems}
            members={members}
            projects={projects}
            loadError={null}
            title="추가·공개 범위"
            description="새 일정·업무를 만들고 공개 대상을 정합니다."
          />
        </div>
      )}
    </div>
  );
}
