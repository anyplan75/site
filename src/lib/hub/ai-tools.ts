/**
 * 허브 에이전트용 읽기 도구 — RLS 범위만. 쓰기·외부 스크래핑 없음.
 * 도구 프롬프트·실행은 서버 전용.
 */

import "server-only";

import { listHubDocuments } from "@/lib/hub/documents";
import { listHubNotices } from "@/lib/hub/notices";
import { listHubProjects } from "@/lib/hub/projects";
import { listShareItems } from "@/lib/hub/visibility";

export const HUB_AGENT_TOOL_NAMES = [
  "search_notices",
  "search_schedule",
  "search_documents",
  "search_projects",
] as const;

export type HubAgentToolName = (typeof HUB_AGENT_TOOL_NAMES)[number];

export function isHubAgentToolName(value: string): value is HubAgentToolName {
  return (HUB_AGENT_TOOL_NAMES as readonly string[]).includes(value);
}

/** 모델에 넣는 도구 안내 (제공자 공통 JSON 프로토콜) */
export const HUB_AGENT_TOOLS_PROMPT = `필요하면 아래 도구로 허브 자료를 더 조회한 뒤 답하세요. 추측하지 마세요.
도구 호출 형식(한 번에 하나만):
===TOOL_CALL===
{"name":"search_notices","arguments":{"query":"키워드"}}
===END===
도구 결과 다음 턴에서 이어서 답하거나 다른 도구를 호출하세요.
최종 답에는 TOOL_CALL 블록을 넣지 마세요.

도구 목록:
- search_notices: 공지 검색. arguments: { "query": string }
- search_schedule: 일정·업무 검색. arguments: { "query": string }
- search_documents: 문서 검색. arguments: { "query": string }
- search_projects: 프로젝트 검색. arguments: { "query": string }`;

function matchQuery(hay: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  const h = hay.toLowerCase();
  return tokens.every((t) => h.includes(t));
}

export async function runHubAgentTool(
  name: HubAgentToolName,
  args: Record<string, unknown>,
): Promise<string> {
  const query = String(args.query ?? args.q ?? "").trim().slice(0, 120);

  switch (name) {
    case "search_notices": {
      const { notices, error } = await listHubNotices();
      if (error) return `오류: ${error}`;
      const hits = notices
        .filter((n) =>
          matchQuery(`${n.title} ${n.body} ${n.audience}`, query),
        )
        .slice(0, 8)
        .map(
          (n) =>
            `- [${n.date}] ${n.title} (대상:${n.audience}) :: ${n.body.slice(0, 200)}`,
        );
      if (hits.length === 0) return query ? `공지 검색 결과 없음: ${query}` : "공지 없음";
      return `공지 ${hits.length}건:\n${hits.join("\n")}`;
    }
    case "search_schedule": {
      const { items, error } = await listShareItems();
      if (error) return `오류: ${error}`;
      const hits = items
        .filter((s) =>
          matchQuery(
            `${s.title} ${s.body} ${s.whenLabel} ${s.place} ${s.kind}`,
            query,
          ),
        )
        .slice(0, 10)
        .map(
          (s) =>
            `- [${s.kind}/${s.status}] ${s.title} · ${s.whenLabel || "-"} · ${s.place || "-"} :: ${s.body.slice(0, 160)}`,
        );
      if (hits.length === 0)
        return query ? `일정·업무 검색 결과 없음: ${query}` : "일정·업무 없음";
      return `일정·업무 ${hits.length}건:\n${hits.join("\n")}`;
    }
    case "search_documents": {
      const { documents, error } = await listHubDocuments();
      if (error) return `오류: ${error}`;
      const hits = documents
        .filter((d) =>
          matchQuery(
            `${d.title} ${d.summary} ${d.category} ${d.visibility}`,
            query,
          ),
        )
        .slice(0, 8)
        .map(
          (d) =>
            `- ${d.title} (${d.category}, ${d.visibility}) :: ${d.summary.slice(0, 160)}`,
        );
      if (hits.length === 0)
        return query ? `문서 검색 결과 없음: ${query}` : "문서 없음";
      return `문서 ${hits.length}건:\n${hits.join("\n")}`;
    }
    case "search_projects": {
      const { projects, error } = await listHubProjects();
      if (error) return `오류: ${error}`;
      const hits = projects
        .filter((p) => matchQuery(`${p.name} ${p.summary ?? ""}`, query))
        .slice(0, 8)
        .map(
          (p) =>
            `- ${p.name}${p.summary ? ` :: ${p.summary.slice(0, 140)}` : ""}`,
        );
      if (hits.length === 0)
        return query ? `프로젝트 검색 결과 없음: ${query}` : "프로젝트 없음";
      return `프로젝트 ${hits.length}건:\n${hits.join("\n")}`;
    }
  }
}

export function extractToolCall(
  text: string,
): { name: HubAgentToolName; arguments: Record<string, unknown> } | null {
  const block =
    text.match(/===TOOL_CALL===\s*([\s\S]*?)\s*===END===/) ||
    text.match(/```tool\s*([\s\S]*?)```/i);
  if (!block?.[1]) return null;
  try {
    const raw = JSON.parse(block[1].trim()) as {
      name?: string;
      arguments?: Record<string, unknown>;
      args?: Record<string, unknown>;
    };
    const name = String(raw.name ?? "").trim();
    if (!isHubAgentToolName(name)) return null;
    const arguments_ =
      raw.arguments && typeof raw.arguments === "object"
        ? raw.arguments
        : raw.args && typeof raw.args === "object"
          ? raw.args
          : {};
    return { name, arguments: arguments_ };
  } catch {
    return null;
  }
}
