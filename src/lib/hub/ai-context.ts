/**
 * AI 비서에 넘길 허브 컨텍스트 — 호출자 세션 RLS 범위만.
 */

import { listHubDocuments } from "@/lib/hub/documents";
import { listHubNotices } from "@/lib/hub/notices";
import { listHubProjects } from "@/lib/hub/projects";
import { listShareItems } from "@/lib/hub/visibility";
import type { HubRole } from "@/lib/hub/roles";
import { HUB_ROLE_LABEL, canSeeNotices } from "@/lib/hub/roles";

export async function buildHubAiContext(role: HubRole): Promise<string> {
  const lines: string[] = [
    `현재 사용자 역할: ${HUB_ROLE_LABEL[role]} (${role})`,
    "아래는 이 멤버가 열람 가능한 허브 자료 요약입니다. 없는 내용은 지어내지 마세요.",
  ];

  if (canSeeNotices(role)) {
    const { notices, error } = await listHubNotices();
    if (error) {
      lines.push(`공지 로드 메모: ${error}`);
    } else {
      const slice = notices.slice(0, 8);
      lines.push(`최근 공지 (${slice.length}건):`);
      if (slice.length === 0) lines.push("- (없음)");
      for (const n of slice) {
        lines.push(
          `- [${n.date}] ${n.title} (대상:${n.audience}${n.pinned ? ",고정" : ""}) :: ${n.body.slice(0, 240)}`,
        );
      }
    }
  } else {
    lines.push("공지 메뉴: 이 역할은 공지 목록에 접근하지 않습니다.");
  }

  const { items, error: scheduleError } = await listShareItems();
  if (scheduleError) {
    lines.push(`일정·업무 로드 메모: ${scheduleError}`);
  } else {
    const slice = items.slice(0, 12);
    lines.push(`일정·업무 (${slice.length}건):`);
    if (slice.length === 0) lines.push("- (없음)");
    for (const s of slice) {
      lines.push(
        `- [${s.kind}/${s.status}] ${s.title} · 언제:${s.whenLabel || "-"} · 어디:${s.place || "-"} :: ${s.body.slice(0, 180)}`,
      );
    }
  }

  const { documents, error: docsError } = await listHubDocuments();
  if (docsError) {
    lines.push(`문서 로드 메모: ${docsError}`);
  } else {
    const slice = documents.slice(0, 8);
    lines.push(`문서 (${slice.length}건):`);
    if (slice.length === 0) lines.push("- (없음)");
    for (const d of slice) {
      lines.push(
        `- ${d.title} (${d.category}, ${d.visibility}, ${d.sourceType}) :: ${d.summary.slice(0, 160)}`,
      );
    }
  }

  const { projects, error: projectsError } = await listHubProjects();
  if (projectsError) {
    lines.push(`프로젝트 로드 메모: ${projectsError}`);
  } else {
    const slice = projects.slice(0, 8);
    lines.push(`프로젝트 (${slice.length}건):`);
    if (slice.length === 0) lines.push("- (없음)");
    for (const p of slice) {
      lines.push(
        `- ${p.name}${p.summary ? ` :: ${p.summary.slice(0, 120)}` : ""}`,
      );
    }
  }

  return lines.join("\n");
}
