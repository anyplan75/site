#!/usr/bin/env node
/**
 * 나라장터 PPSSrch 실호출 스모크 (키 값은 출력하지 않음).
 * 사용: NARAJANGTEO_API_KEY=… node scripts/smoke-nara-api.mjs
 * 또는 .env.local 에 같은 이름 등록 후 실행.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function loadEnvLocal() {
  const p = resolve(process.cwd(), ".env.local");
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 0) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (!(k in process.env)) process.env[k] = v;
  }
}

function normalizeServiceKey(raw) {
  const key = String(raw || "").trim();
  if (!key) return "";
  try {
    return /%[0-9A-Fa-f]{2}/.test(key) ? decodeURIComponent(key) : key;
  } catch {
    return key;
  }
}

function seoulYmd(d = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  return { y: get("year"), m: get("month"), day: get("day") };
}

function buildLookbackWindow(lookbackDays = 7, now = new Date()) {
  const days = Math.min(7, Math.max(1, lookbackDays));
  const { y, m, day } = seoulYmd(now);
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

const OPS = {
  servc: "getBidPblancListInfoServcPPSSrch02",
  thng: "getBidPblancListInfoThngPPSSrch02",
};

async function callOp(op, key, bgn, end) {
  const qs = new URLSearchParams({
    type: "json",
    numOfRows: "10",
    pageNo: "1",
    inqryDiv: "1",
    inqryBgnDt: bgn,
    inqryEndDt: end,
  });
  const url = `https://apis.data.go.kr/1230000/ad/BidPublicInfoService02/${op}?serviceKey=${encodeURIComponent(key)}&${qs}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  const text = await res.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    const snip = text.replace(/\s+/g, " ").slice(0, 120).replace(/serviceKey=[^&\s"']+/gi, "serviceKey=***");
    return {
      ok: false,
      http: res.status,
      resultCode: "",
      totalCount: 0,
      itemCount: 0,
      error: `JSON 아님: ${snip}`,
    };
  }
  const response = payload?.response ?? payload;
  const header = response?.header ?? {};
  const body = response?.body ?? {};
  const resultCode = String(header.resultCode ?? "");
  const totalCount = Number(body.totalCount ?? 0) || 0;
  const itemsWrap = body.items?.item ?? body.items ?? body.item;
  let itemCount = 0;
  if (Array.isArray(itemsWrap)) itemCount = itemsWrap.length;
  else if (itemsWrap && typeof itemsWrap === "object") itemCount = 1;
  return {
    ok: res.ok && (resultCode === "00" || resultCode === "0" || resultCode === "03"),
    http: res.status,
    resultCode,
    totalCount: resultCode === "03" ? 0 : totalCount,
    itemCount,
    error: null,
  };
}

loadEnvLocal();
const raw = process.env.NARAJANGTEO_API_KEY;
if (!raw?.trim()) {
  console.error("SKIP: NARAJANGTEO_API_KEY 없음 (.env.local / 환경변수)");
  process.exit(2);
}
const key = normalizeServiceKey(raw);
const { inqryBgnDt, inqryEndDt } = buildLookbackWindow(7);
console.log(`window ${inqryBgnDt}~${inqryEndDt} (key_len=${key.length})`);

let sum = 0;
for (const [name, op] of Object.entries(OPS)) {
  const r = await callOp(op, key, inqryBgnDt, inqryEndDt);
  console.log(
    `${name}: http=${r.http} resultCode=${r.resultCode || "?"} totalCount=${r.totalCount} items=${r.itemCount}${r.error ? ` err=${r.error}` : ""}`,
  );
  sum += r.totalCount;
}

if (sum <= 0) {
  console.error("FAIL: API totalCount 합 0");
  process.exit(1);
}
console.log(`OK: API totalCount 합 ${sum}`);
