#!/usr/bin/env bash
# 원격 Supabase에 대기 중 마이그레이션을 적용합니다.
# SQL Editor Run 반복 대신 이 스크립트(또는 GitHub Action)를 사용하세요.
#
# 필요 env (값은 코드/채팅에 넣지 말 것 — Cursor/GitHub Secrets만):
#   SUPABASE_ACCESS_TOKEN   권장 — Management API용. URL 경로면 생략 가능
#   SUPABASE_DB_PASSWORD    필수(CI) — Database settings 비밀번호
#   SUPABASE_PROJECT_ID     선택 — 기본값 nqmbkdxjhnsccdqowwbj (anyplan.me site)
#
# 사용:
#   npm run db:push
#   npm run db:push:dry
#
# 참고: `supabase link`는 스코프 토큰에 project_admin_read 가 필요해 CI에서 자주 실패합니다.
# 이 스크립트는 link 없이 --remote=<ref|url> + DB 비밀번호로 push 합니다.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "${ROOT}"

PROJECT_REF="${SUPABASE_PROJECT_ID:-nqmbkdxjhnsccdqowwbj}"
DRY_RUN=0
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=1
fi

IN_CI=0
if [[ "${CI:-}" == "true" || "${GITHUB_ACTIONS:-}" == "true" ]]; then
  IN_CI=1
fi

urlencode() {
  python3 -c 'import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1], safe=""))' "$1"
}

print_secret_help() {
  cat >&2 <<'EOF'

준님이 할 일(값 채팅 붙여넣기 금지):
  1) Supabase Dashboard → Project Settings → Database 에서 DB 비밀번호 확인/재설정
  2) GitHub repo Settings → Secrets and variables → Actions
     - SUPABASE_DB_PASSWORD  (필수)
     - SUPABASE_ACCESS_TOKEN (권장 · Account → Access Tokens)
  3) (선택) Cursor Cloud Agents Secrets에도 같은 이름 등록
  4) Actions 탭에서 Supabase DB Push 수동 실행
EOF
}

if [[ -z "${SUPABASE_DB_PASSWORD:-}" ]]; then
  if [[ "${IN_CI}" -eq 1 ]]; then
    echo "SUPABASE_DB_PASSWORD 시크릿이 없습니다. CI에서는 DB 비밀번호로만 안전하게 push 합니다." >&2
    print_secret_help
    exit 1
  fi
  if [[ -z "${SUPABASE_ACCESS_TOKEN:-}" ]]; then
    echo "SUPABASE_DB_PASSWORD 또는 SUPABASE_ACCESS_TOKEN 이 필요합니다." >&2
    print_secret_help
    exit 1
  fi
  echo "경고: SUPABASE_DB_PASSWORD 없음. Access Token 권한(database_write 등)에 의존합니다." >&2
fi

if [[ -z "${SUPABASE_ACCESS_TOKEN:-}" && -z "${SUPABASE_DB_PASSWORD:-}" ]]; then
  echo "시크릿이 없습니다." >&2
  print_secret_help
  exit 1
fi

bash "${ROOT}/scripts/check-migration-safety.sh"

PUSH_ARGS=(db push --yes)
if [[ "${DRY_RUN}" -eq 1 ]]; then
  PUSH_ARGS+=(--dry-run)
  echo "드라이런: 적용될 마이그레이션만 확인합니다."
else
  echo "마이그레이션 적용(db push --yes --remote)…"
fi

# db reset / --include-all 사용 금지. 대기 중 마이그레이션만 적용.
# link 생략: 스코프 PAT의 project_admin_read 요구를 피함.
run_push() {
  local remote_target="$1"
  shift
  # GitHub Actions 등에서 IPv6 이슈가 있으면 https DNS 로 폴백 가능
  npx --yes supabase@latest "${PUSH_ARGS[@]}" --remote="${remote_target}" "$@"
}

echo "프로젝트 대상: ${PROJECT_REF} (link 생략)"

set +e
if [[ -n "${SUPABASE_DB_PASSWORD:-}" ]]; then
  # 1차: project ref + 비밀번호 (토큰 스코프와 무관하게 DB 접속)
  run_push "${PROJECT_REF}" --password "${SUPABASE_DB_PASSWORD}"
  status=$?
  if [[ "${status}" -ne 0 ]]; then
    echo "ref+password push 실패 → 직접 DB URL 로 재시도합니다." >&2
    encoded="$(urlencode "${SUPABASE_DB_PASSWORD}")"
    db_url="postgresql://postgres:${encoded}@db.${PROJECT_REF}.supabase.co:5432/postgres"
    run_push "${db_url}"
    status=$?
  fi
else
  # 로컬: 비밀번호 없이 토큰만으로 시도 (database_write 등 필요)
  run_push "${PROJECT_REF}"
  status=$?
fi
set -e

if [[ "${status}" -ne 0 ]]; then
  cat >&2 <<'EOF'
db push 실패.

자주 있는 원인:
  - SUPABASE_DB_PASSWORD 미등록/오타
  - 스코프 Access Token에 project_admin_read 만 있고 link를 쓰는 옛 스크립트 (이 스크립트는 link 안 씀)
  - 토큰만 쓰고 비밀번호가 없을 때 database_write 권한 부족
EOF
  print_secret_help
  exit "${status}"
fi

if [[ "${DRY_RUN}" -eq 0 ]]; then
  echo "완료. 상태 확인: npx supabase migration list --remote=${PROJECT_REF}"
fi
