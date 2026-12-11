/**
 * 입찰 분석 전용 AI (허브 비서와 모듈 분리, 제공자 재사용).
 * anyplan.me·에니플랜 입찰 업무 한정.
 */

import { completeWithBestProvider } from "@/lib/hub/ai-providers";
import { isAnyAiProviderConfigured } from "@/lib/hub/ai-env";

export type BidCompanyProfile = {
  companyName: string;
  capabilities: string;
  licenses: string;
  regions: string;
  notes: string;
};

export type BidDocsChecklist = {
  fixed: { name: string; matchHint: string; note: string }[];
  draft: { name: string; note: string }[];
  ondemand: { name: string; note: string }[];
};

export type BidAiAnalysis = {
  qualifyOk: boolean;
  qualifySummary: string;
  taskSummary: string;
  scheduleSummary: string;
  docsChecklist: BidDocsChecklist;
  docsChecklistMd: string;
  proposalOutline: string;
  proposalDraftMd: string;
  provider: string;
  model: string;
};

const SYSTEM = `당신은 (주)에니플랜(anyplan.me) 입찰·제안 업무 전용 한국어 도우미입니다.
범위: 나라장터·공공입찰·에니플랜 사업(영상·미디어·음향·조명·LED 렌탈·설치 등)만.
거부: 잡담, 무관한 법률 자문 대행, 비밀서류 위조 지시.
규칙:
- 허위 자격·실적을 지어내지 마세요. 불확실하면 부족하다고 적으세요.
- 사업자등록증·통장사본·인감 등 민감 고정서류는 서버에 없다고 가정하고, fixed 목록에는 로컬 파일 매칭 힌트(파일명 키워드)만 적으세요.
- 출력은 반드시 JSON 한 덩어리만.`;

function buildDocsMd(docs: BidDocsChecklist): string {
  const lines: string[] = ["# 제출 서류 점검표", ""];
  lines.push("## 1. 고정서류 (로컬만 · 서버 미보관)");
  for (const d of docs.fixed) {
    lines.push(`- [ ] ${d.name} — 매칭: ${d.matchHint || "—"} (${d.note || ""})`);
  }
  lines.push("", "## 2. 초안 작성 서류");
  for (const d of docs.draft) {
    lines.push(`- [ ] ${d.name} — ${d.note || ""}`);
  }
  lines.push("", "## 3. 공고별 추가 서류");
  for (const d of docs.ondemand) {
    lines.push(`- [ ] ${d.name} — ${d.note || ""}`);
  }
  lines.push(
    "",
    "> 민감 고정서류는 로컬 assembler의 FIXED_DOCS_DIR에서만 복사합니다.",
  );
  return lines.join("\n");
}

function parseJsonBlock(text: string): Record<string, unknown> | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = (fenced?.[1] ?? text).trim();
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function asItems(
  v: unknown,
): { name: string; matchHint?: string; note?: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => {
      if (!x || typeof x !== "object") return null;
      const o = x as Record<string, unknown>;
      const name = String(o.name ?? "").trim();
      if (!name) return null;
      return {
        name,
        matchHint: String(o.matchHint ?? o.match_hint ?? "").trim(),
        note: String(o.note ?? "").trim(),
      };
    })
    .filter(Boolean) as { name: string; matchHint?: string; note?: string }[];
}

export async function analyzeBidWithAi(input: {
  title: string;
  agency: string;
  region: string;
  budgetLabel: string;
  deadline: string;
  extractedText: string;
  extractNote: string;
  profile: BidCompanyProfile;
}): Promise<BidAiAnalysis> {
  if (!isAnyAiProviderConfigured()) {
    throw new Error(
      "AI API 키가 없습니다. ANTHROPIC_API_KEY / OPENAI_API_KEY / GOOGLE_GENERATIVE_AI_API_KEY 중 하나를 등록하세요.",
    );
  }

  const user = `다음 공고를 에니플랜 자격 프로필과 대조해 JSON으로 답하세요.

공고명: ${input.title}
발주/수요: ${input.agency}
지역: ${input.region}
예산: ${input.budgetLabel}
마감: ${input.deadline}
첨부추출메모: ${input.extractNote}

[회사 비민감 프로필]
상호: ${input.profile.companyName}
역량: ${input.profile.capabilities}
면허/자격: ${input.profile.licenses}
가능지역: ${input.profile.regions}
메모: ${input.profile.notes}

[첨부·공고 텍스트]
${input.extractedText.slice(0, 24000) || "(텍스트 없음 — 원문 직접 확인 필요)"}

JSON 스키마:
{
  "qualifyOk": true|false,
  "qualifySummary": "자격 충족 여부 2~4문장",
  "taskSummary": "과업 요약 5줄(줄바꿈 포함)",
  "scheduleSummary": "일정·마감 요약",
  "docs": {
    "fixed": [{"name":"사업자등록증","matchHint":"사업자등록","note":"로컬 고정"}],
    "draft": [{"name":"제안서","note":"..."}],
    "ondemand": [{"name":"...","note":"..."}]
  },
  "proposalOutline": "목차 줄글",
  "proposalDraftMd": "제안서 초안 마크다운"
}`;

  const result = await completeWithBestProvider("summary", [
    { role: "system", content: SYSTEM },
    { role: "user", content: user },
  ]);

  const parsed = parseJsonBlock(result.text);
  if (!parsed) {
    throw new Error("AI 응답 JSON을 해석하지 못했습니다.");
  }

  const docsRaw = (parsed.docs ?? parsed.docsChecklist ?? {}) as Record<
    string,
    unknown
  >;
  const docsChecklist: BidDocsChecklist = {
    fixed: asItems(docsRaw.fixed).map((d) => ({
      name: d.name,
      matchHint: d.matchHint ?? "",
      note: d.note ?? "",
    })),
    draft: asItems(docsRaw.draft).map((d) => ({
      name: d.name,
      note: d.note ?? "",
    })),
    ondemand: asItems(docsRaw.ondemand).map((d) => ({
      name: d.name,
      note: d.note ?? "",
    })),
  };

  if (docsChecklist.fixed.length === 0) {
    docsChecklist.fixed = [
      {
        name: "사업자등록증",
        matchHint: "사업자등록",
        note: "로컬 FIXED_DOCS_DIR",
      },
      {
        name: "통장사본",
        matchHint: "통장",
        note: "로컬 FIXED_DOCS_DIR",
      },
    ];
  }

  return {
    qualifyOk: Boolean(parsed.qualifyOk),
    qualifySummary: String(parsed.qualifySummary ?? "").trim(),
    taskSummary: String(parsed.taskSummary ?? "").trim(),
    scheduleSummary: String(parsed.scheduleSummary ?? "").trim(),
    docsChecklist,
    docsChecklistMd: buildDocsMd(docsChecklist),
    proposalOutline: String(parsed.proposalOutline ?? "").trim(),
    proposalDraftMd: String(parsed.proposalDraftMd ?? "").trim(),
    provider: result.provider,
    model: result.model,
  };
}
