# Supabase DDL — 자동 적용

SQL Editor에서 Run을 반복하지 않습니다.  
에이전트·CI는 **마이그레이션 + `db push`** 만 사용합니다.

## 한 줄 명령

```bash
# 대기 중 마이그레이션을 원격(anyplan.me site)에 적용
npm run db:push

# 적용 전에 무엇이 나갈지만 확인
npm run db:push:dry
```

전제: 환경에 `SUPABASE_DB_PASSWORD` 가 있어야 합니다(아래 시크릿).  
`SUPABASE_ACCESS_TOKEN` 도 함께 두는 것을 권장합니다.

## 폴더 역할

| 경로 | 역할 |
|------|------|
| `migrations/*.sql` | **실제 적용 대상** (타임스탬프 순) |
| `schema.sql`, `messages.sql`, … | 참고·히스토리용 원본. 새 DDL은 여기가 아니라 `migrations/`에 추가 |
| `verify-admin-role.sql` | 진단/수동 승격용. 마이그레이션 아님 |

새 스키마 변경:

```bash
npx supabase migration new 짧은_설명
# → supabase/migrations/<timestamp>_짧은_설명.sql 편집
npm run db:push
```

## 시크릿 이름 (값 채팅 금지)

| 이름 | 어디에 | 용도 |
|------|--------|------|
| `SUPABASE_DB_PASSWORD` | GitHub Actions Secrets, Cursor Cloud Agents Secrets | **CI 필수.** `db push --remote` 가 DB에 접속할 때 사용 |
| `SUPABASE_ACCESS_TOKEN` | 동일 (권장) | Management API. 스코프 토큰이면 `link`에 `project_admin_read` 필요 → **이 레포 스크립트는 link를 쓰지 않음** |
| `SUPABASE_PROJECT_ID` | 선택 | 기본 `nqmbkdxjhnsccdqowwbj`. 다른 프로젝트에 쓸 때만 |

앱 런타임(Vercel / `bind-app-secrets`)용 기존 키(`SUPABASE_URL`, `PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` 등)와 **별개**입니다.  
`SUPABASE_ACCESS_TOKEN` / DB 비밀번호는 **웹 앱에 bind 하지 마세요.**

### 실패 run #2 교훈 (`project_admin_read`)

스코프 Access Token으로 `supabase link` 하면 `project_admin_read` 가 없을 때 바로 실패합니다.  
워크플로는 **link 없이** `db push --remote=<project-ref> --password=…` (실패 시 직접 DB URL)로 적용합니다.  
그래서 GitHub Secret **`SUPABASE_DB_PASSWORD`** 가 있어야 Action이 초록이 됩니다.

## GitHub Action

- 워크플로: `.github/workflows/supabase-db-push.yml`
- 트리거: `main`에 `supabase/migrations/**` 변경 푸시, 또는 Actions에서 `workflow_dispatch`
- 안전장치: `scripts/check-migration-safety.sh`가 `DROP TABLE` / `TRUNCATE` / `DROP COLUMN` 등을 감지하면 중단
- `db reset`·파괴적 자동 적용 없음

## 준님이 대시보드에서만 할 일

1. [Database Settings](https://supabase.com/dashboard/project/nqmbkdxjhnsccdqowwbj/settings/database)에서 DB 비밀번호 확인(모르면 Reset)  
2. (권장) [Access Tokens](https://supabase.com/dashboard/account/tokens)에서 토큰 발급  
3. GitHub → repo Settings → Secrets and variables → Actions  
   - **`SUPABASE_DB_PASSWORD`** (필수)  
   - `SUPABASE_ACCESS_TOKEN` (권장)  
4. (선택) Cursor → Cloud Agents Secrets에도 같은 이름 등록 → 에이전트가 `npm run db:push` 가능  
5. Actions 탭에서 **Supabase DB Push** 수동 실행  
6. **값을 채팅에 붙여 넣지 말 것**
