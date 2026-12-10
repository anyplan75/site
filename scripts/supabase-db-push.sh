#!/usr/bin/env bash
# 원격 Supabase에 대기 중 마이그레이션을 적용합니다.
# SQL Editor Run 반복 대신 이 스크립트(또는 GitHub Action)를 사용하세요.
#
# 필요 env (값은 코드/채팅에 넣지 말 것 — Cursor/GitHub Secrets만):
#   SUPABASE_ACCESS_TOKEN   필수 — Dashboard → Account → Access Tokens
#   SUPABASE_DB_PASSWORD    선택 — CI SASL 이슈 시 폴백 (Database settings 비밀번호)
#   SUPABASE_PROJECT_ID     선택 — 기본값 nqmbkdxjhnsccdqowwbj (anyplan.me site)
#
# 사용:
#   npm run db:push
#   npm run db:push:dry
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "${ROOT}"

PROJECT_REF="${SUPABASE_PROJECT_ID:-nqmbkdxjhnsccdqowwbj}"
DRY_RUN=0
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=1
fi

if [[ -z "${SUPABASE_ACCESS_TOKEN:-}" ]]; then
  cat >&2 <<'EOF'
SUPABASE_ACCESS_TOKEN 이 없습니다.

준님이 할 일(값 채팅 붙여넣기 금지):
  1) https://supabase.com/dashboard/account/tokens 에서 Access Token 발급
  2) GitHub repo Secrets / Cursor Cloud Agents Secrets 에 이름 SUPABASE_ACCESS_TOKEN 으로만 등록
  3) (권장) SUPABASE_DB_PASSWORD 도 Database 비밀번호로 등록
EOF
  exit 1
fi

bash "${ROOT}/scripts/check-migration-safety.sh"

echo "프로젝트 연결: ${PROJECT_REF}"
npx --yes supabase@latest link --project-ref "${PROJECT_REF}" --yes

if [[ "${DRY_RUN}" -eq 1 ]]; then
  echo "드라이런: 적용될 마이그레이션만 확인합니다."
  npx --yes supabase@latest db push --yes --remote --dry-run
  exit 0
fi

echo "마이그레이션 적용(db push --yes --remote)…"
# db reset / --include-all 사용 금지. 대기 중 마이그레이션만 적용.
npx --yes supabase@latest db push --yes --remote

echo "완료. 상태 확인: npx supabase migration list --remote"
