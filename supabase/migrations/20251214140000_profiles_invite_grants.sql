-- 멤버 초대 후 profiles upsert 가 42501 permission denied 로 실패하는 문제 수정
-- 원인: invite 경로는 service_role 클라이언트를 쓰지만, profiles 테이블에
--       service_role GRANT(및 authenticated INSERT)가 없음. RLS 우회여도 GRANT는 필요.
-- 적용: npm run db:push (또는 main 머지 후 GitHub Action Supabase DB Push)

-- 스키마 사용
grant usage on schema public to authenticated;
grant usage on schema public to service_role;

-- 초대(Auth Admin + profiles upsert)용 — select/insert/update 모두 필요
grant select, insert, update on table public.profiles to service_role;

-- 관리자 세션 폴백·목록용 — 기존 select/update + 신규 행 insert
grant select, insert, update on table public.profiles to authenticated;

-- 관리자: 새 멤버 프로필 행 삽입 (service_role 없이도 가능하도록)
drop policy if exists "profiles_insert_admin" on public.profiles;
create policy "profiles_insert_admin"
  on public.profiles
  for insert
  to authenticated
  with check (public.is_hub_admin());

comment on table public.profiles is
  '[에니플랜]_멤버프로필 — Auth 사용자와 1:1, 허브 역할 저장 (service_role·admin INSERT 허용)';
