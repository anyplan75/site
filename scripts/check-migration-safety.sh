#!/usr/bin/env bash
# 마이그레이션 SQL에서 프로덕션 파괴적 DDL을 막습니다.
# ALLOW_DESTRUCTIVE_DDL=1 이면 경고만 하고 통과(수동 예외용).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MIG_DIR="${ROOT}/supabase/migrations"

if [[ ! -d "${MIG_DIR}" ]]; then
  echo "마이그레이션 폴더가 없습니다: ${MIG_DIR}" >&2
  exit 1
fi

# 금지 패턴(파괴적). DROP POLICY / DROP TRIGGER / DROP FUNCTION 은 허용.
# DROP TABLE / DROP SCHEMA / TRUNCATE / DROP COLUMN / ALTER TYPE ... DROP 등.
mapfile -t FILES < <(find "${MIG_DIR}" -type f -name '*.sql' | sort)
if [[ ${#FILES[@]} -eq 0 ]]; then
  echo "검사할 마이그레이션이 없습니다."
  exit 0
fi

FOUND=0
for f in "${FILES[@]}"; do
  # 주석 제거한 뒤 위험 키워드 검색
  hits="$(
    sed -E 's/--.*$//' "$f" \
      | tr '\n' ' ' \
      | sed -E 's|/\*.*\*/||g' \
      | grep -Eoi \
        '([[:space:]]|^)(drop[[:space:]]+table|drop[[:space:]]+schema|truncate[[:space:]]+|alter[[:space:]]+table[[:space:]]+[^;]*drop[[:space:]]+column|alter[[:space:]]+type[[:space:]]+[^;]*drop[[:space:]]+value|drop[[:space:]]+database)([[:space:]]|$)' \
      || true
  )"
  if [[ -n "${hits}" ]]; then
    FOUND=1
    echo "파괴적 DDL 의심: ${f}" >&2
    echo "  → ${hits}" >&2
  fi
done

if [[ "${FOUND}" -eq 1 ]]; then
  if [[ "${ALLOW_DESTRUCTIVE_DDL:-}" == "1" ]]; then
    echo "경고: ALLOW_DESTRUCTIVE_DDL=1 이라 통과합니다. 프로덕션에서는 수동 검토하세요." >&2
    exit 0
  fi
  echo "거부: 파괴적 DDL이 감지되었습니다. 자동 적용을 막았습니다." >&2
  echo "정말 필요하면 ALLOW_DESTRUCTIVE_DDL=1 로 재실행(권장하지 않음)." >&2
  exit 2
fi

echo "마이그레이션 안전 검사 통과 (${#FILES[@]}개 파일)."
