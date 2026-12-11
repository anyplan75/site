#!/usr/bin/env node
/** buildLookbackWindow 달력 규칙 빠른 검증 (키 불필요) */

function seoulYmdParts(d) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  return { y: get("year"), m: get("month"), day: get("day") };
}

function buildLookbackWindow(lookbackDays, now = new Date()) {
  const days = Math.min(7, Math.max(1, lookbackDays));
  const { y, m, day } = seoulYmdParts(now);
  const endUtc = Date.UTC(y, m - 1, day);
  const startUtc = Date.UTC(y, m - 1, day - (days - 1));
  const pad = (n) => String(n).padStart(2, "0");
  const end = new Date(endUtc);
  const start = new Date(startUtc);
  return {
    inqryBgnDt: `${start.getUTCFullYear()}${pad(start.getUTCMonth() + 1)}${pad(start.getUTCDate())}0000`,
    inqryEndDt: `${end.getUTCFullYear()}${pad(end.getUTCMonth() + 1)}${pad(end.getUTCDate())}2359`,
  };
}

// 고정 시각: 2026-12-11 13:58 KST = 2026-12-11 04:58 UTC
const now = new Date("2026-12-11T04:58:00Z");
const w7 = buildLookbackWindow(7, now);
const w1 = buildLookbackWindow(1, now);

function assert(cond, msg) {
  if (!cond) {
    console.error("FAIL:", msg);
    process.exit(1);
  }
}

assert(w7.inqryBgnDt === "202612050000", `7일 시작 expected 202612050000 got ${w7.inqryBgnDt}`);
assert(w7.inqryEndDt === "202612112359", `7일 종료 expected 202612112359 got ${w7.inqryEndDt}`);
assert(w1.inqryBgnDt === "202612110000", `1일 시작 got ${w1.inqryBgnDt}`);
assert(w1.inqryEndDt === "202612112359", `1일 종료 got ${w1.inqryEndDt}`);

// 구방식(now-7×24h)과 달라야 함 — 버그 회귀 방지
const legacyStart = "202612041358";
assert(w7.inqryBgnDt !== legacyStart, "구 롤링 24h 창과 달라야 함");

console.log("OK lookback window", w7);
