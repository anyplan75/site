/**
 * 나라장터 첨부파일 메타 조회 + 텍스트 추출.
 * 바이너리는 메모리에서만 처리하고 DB/Storage에 저장하지 않습니다.
 */

import JSZip from "jszip";
import {
  BID_ATCH_FILE_OPERATION,
  BID_PUBLIC_INFO_BASE,
} from "@/lib/hub/bidding-api";
import { getNarajangteoApiKey } from "@/lib/hub/bidding-env";
import {
  BID_BIZ_BSNS_DIV_CD,
  type BidBizType,
} from "@/lib/hub/bidding-shared";

export type BidAttachmentMeta = {
  name: string;
  url: string;
  docDiv: string;
  atchSno: string;
};

export type BidExtractResult = {
  ok: boolean;
  note: string;
  text: string;
  attachments: BidAttachmentMeta[];
};

const MANUAL_NOTE = "[원문 직접 확인 필요]";
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_TEXT = 80_000;

function asRecord(v: unknown): Record<string, unknown> | null {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    return v as Record<string, unknown>;
  }
  return null;
}

function str(v: unknown): string {
  return v == null ? "" : String(v).trim();
}

function extractItems(payload: unknown): Record<string, unknown>[] {
  const root = asRecord(payload);
  if (!root) return [];
  const response = asRecord(root.response) ?? root;
  const body = asRecord(response.body) ?? response;
  const itemsWrap = body.items ?? body.item;
  if (!itemsWrap) return [];
  if (Array.isArray(itemsWrap)) {
    return itemsWrap
      .map((x) => asRecord(x))
      .filter((x): x is Record<string, unknown> => Boolean(x));
  }
  const wrap = asRecord(itemsWrap);
  if (!wrap) return [];
  const inner = wrap.item;
  if (Array.isArray(inner)) {
    return inner
      .map((x) => asRecord(x))
      .filter((x): x is Record<string, unknown> => Boolean(x));
  }
  const one = asRecord(inner);
  return one ? [one] : [];
}

export async function fetchBidAttachments(input: {
  bidNtceNo: string;
  bidNtceOrd: string;
  bizType: BidBizType;
}): Promise<BidAttachmentMeta[]> {
  const key = getNarajangteoApiKey();
  if (!key) return [];

  const qs = new URLSearchParams({
    type: "json",
    numOfRows: "50",
    pageNo: "1",
    inqryDiv: "2",
    bidNtceNo: input.bidNtceNo,
    bidNtceOrd: input.bidNtceOrd,
    bsnsDivCd: BID_BIZ_BSNS_DIV_CD[input.bizType],
  });
  // serviceKey 이중 인코딩 방지 (포털 키가 이미 % 인코딩된 경우)
  const encodedKey = /%[0-9A-Fa-f]{2}/.test(key)
    ? key
    : encodeURIComponent(key);
  const url = `${BID_PUBLIC_INFO_BASE}/${BID_ATCH_FILE_OPERATION}?serviceKey=${encodedKey}&${qs}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`첨부 API HTTP ${res.status}`);
  }
  const payload: unknown = await res.json();
  return extractItems(payload)
    .map((row) => ({
      name: str(row.atchFileNm),
      url: str(row.atchFileUrl),
      docDiv: str(row.atchDocDivNm) || str(row.docDivNm),
      atchSno: str(row.atchSno),
    }))
    .filter((a) => a.url && a.name);
}

function extOf(name: string): string {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m?.[1] ?? "";
}

function stripXml(xml: string): string {
  return xml
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

async function extractFromHwpx(buf: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(buf);
  const parts: string[] = [];
  const names = Object.keys(zip.files)
    .filter((n) => /Contents\/section\d+\.xml$/i.test(n))
    .sort();
  for (const name of names) {
    const xml = await zip.files[name].async("string");
    const t = stripXml(xml);
    if (t) parts.push(t);
  }
  return parts.join("\n");
}

async function extractFromZip(buf: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(buf);
  const parts: string[] = [];
  for (const name of Object.keys(zip.files)) {
    const file = zip.files[name];
    if (file.dir) continue;
    const e = extOf(name);
    if (!["txt", "md", "csv", "xml", "html", "htm", "hwpx"].includes(e)) {
      continue;
    }
    if (e === "hwpx") {
      const nested = await file.async("arraybuffer");
      const t = await extractFromHwpx(nested);
      if (t) parts.push(`[${name}]\n${t}`);
      continue;
    }
    const text = await file.async("string");
    const cleaned = e === "xml" || e === "html" || e === "htm" ? stripXml(text) : text;
    if (cleaned.trim()) parts.push(`[${name}]\n${cleaned.trim()}`);
  }
  return parts.join("\n\n");
}

function extractPdfRough(buf: ArrayBuffer): string {
  // 의존성 없이 스트림 텍스트 일부만 긁음 (완전 파서 아님)
  const bytes = new Uint8Array(buf);
  let raw = "";
  const limit = Math.min(bytes.length, MAX_BYTES);
  for (let i = 0; i < limit; i += 1) {
    const c = bytes[i];
    if (c === 9 || c === 10 || c === 13 || (c >= 32 && c < 127)) {
      raw += String.fromCharCode(c);
    } else {
      raw += " ";
    }
  }
  const chunks: string[] = [];
  const re = /\(([^)]{2,200})\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    const t = m[1].replace(/\\n/g, "\n").replace(/\\(.)/g, "$1").trim();
    if (t && /[\uac00-\ud7a3A-Za-z0-9]/.test(t)) chunks.push(t);
  }
  return chunks.join(" ").replace(/\s+/g, " ").trim();
}

async function downloadBuffer(url: string): Promise<ArrayBuffer | null> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return null;
  const buf = await res.arrayBuffer();
  if (buf.byteLength <= 0 || buf.byteLength > MAX_BYTES) return null;
  return buf;
}

export async function extractBidAttachmentTexts(
  attachments: BidAttachmentMeta[],
): Promise<{ text: string; ok: boolean; note: string }> {
  if (attachments.length === 0) {
    return {
      text: "",
      ok: false,
      note: `${MANUAL_NOTE} — 첨부 목록이 비어 있습니다.`,
    };
  }

  const parts: string[] = [];
  const failures: string[] = [];

  for (const att of attachments.slice(0, 12)) {
    const e = extOf(att.name);
    if (!["hwp", "hwpx", "pdf", "zip", "txt", "md"].includes(e)) {
      failures.push(`${att.name}(미지원 형식)`);
      continue;
    }
    if (e === "hwp") {
      failures.push(`${att.name}(HWP 바이너리 추출 미지원)`);
      continue;
    }

    try {
      const buf = await downloadBuffer(att.url);
      if (!buf) {
        failures.push(`${att.name}(다운로드 실패)`);
        continue;
      }
      let text = "";
      if (e === "hwpx") text = await extractFromHwpx(buf);
      else if (e === "zip") text = await extractFromZip(buf);
      else if (e === "pdf") text = extractPdfRough(buf);
      else text = new TextDecoder("utf-8", { fatal: false }).decode(buf);

      if (text.trim()) {
        parts.push(`## ${att.docDiv || "첨부"} · ${att.name}\n${text.trim()}`);
      } else {
        failures.push(`${att.name}(텍스트 없음)`);
      }
    } catch {
      failures.push(`${att.name}(추출 오류)`);
    }
  }

  const text = parts.join("\n\n").slice(0, MAX_TEXT);
  if (!text) {
    return {
      text: "",
      ok: false,
      note: `${MANUAL_NOTE} — ${failures.join(", ") || "추출 실패"}`,
    };
  }

  const note = failures.length
    ? `일부 성공. 실패: ${failures.join(", ")}. 실패분은 ${MANUAL_NOTE}`
    : "첨부 텍스트 추출 성공";
  return { text, ok: true, note };
}

/** 목록 응답의 ntceSpec* 필드로 첨부 힌트 구성 (첨부 API 실패 시 보조) */
export function attachmentsFromNoticeSnapshot(
  raw: Record<string, unknown>,
): BidAttachmentMeta[] {
  const out: BidAttachmentMeta[] = [];
  for (let i = 1; i <= 10; i += 1) {
    const name = str(raw[`ntceSpecFileNm${i}`]);
    const url = str(raw[`ntceSpecDocUrl${i}`]);
    if (name && url) {
      out.push({ name, url, docDiv: "공고규격", atchSno: String(i) });
    }
  }
  const std = str(raw.stdNtceDocUrl);
  if (std) {
    out.push({
      name: "표준공고서",
      url: std,
      docDiv: "표준공고서",
      atchSno: "std",
    });
  }
  return out;
}
