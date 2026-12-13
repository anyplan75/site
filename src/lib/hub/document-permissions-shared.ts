/**
 * 문서 항목 권한 — 클라이언트 공용 타입 (서버 import 금지 경로용).
 */

import { HUB_ROLES, type HubRole } from "@/lib/hub/roles";

export type HubDocumentPermissionSubject =
  | { kind: "profile"; profileId: string }
  | { kind: "role"; role: HubRole };

export type HubDocumentPermissionEntry = {
  id?: string;
  documentId: string;
  profileId: string | null;
  role: HubRole | null;
  canView: boolean;
  canEdit: boolean;
};

export function isHubRole(value: string): value is HubRole {
  return (HUB_ROLES as readonly string[]).includes(value);
}
