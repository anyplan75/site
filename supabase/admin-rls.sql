-- [참고용] 실제 적용은 supabase/migrations + npm run db:push (SQL Editor Run 금지)
-- 에니플랜 멤버 허브 — 관리자 역할 조회·변경용 RLS 확장
-- 이미 schema.sql 을 실행한 프로젝트에만 이 파일을 추가로 실행하세요.
-- (신규면 schema.sql 최신본만 실행하면 됩니다.)
--
-- 준님: Supabase Dashboard → SQL Editor → New query 에 붙여넣고 Run
-- SERVICE_ROLE 키 없이, 로그인한 관리자(role=admin) 세션으로 동작합니다.

-- 현재 사용자가 관리자인지 (RLS 재귀 방지용 security definer)
create or replace function public.is_hub_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
  );
$$;

revoke all on function public.is_hub_admin() from public;
grant execute on function public.is_hub_admin() to authenticated;

-- 관리자: 전체 멤버 읽기
drop policy if exists "profiles_select_admin" on public.profiles;
create policy "profiles_select_admin"
  on public.profiles
  for select
  to authenticated
  using (public.is_hub_admin());

-- 관리자: 역할 포함 전체 행 수정
drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin"
  on public.profiles
  for update
  to authenticated
  using (public.is_hub_admin())
  with check (public.is_hub_admin());

-- 본인이 자신의 role 을 올리는 것 방지 (관리자·서비스 롤만 허용)
-- auth.uid() 가 null 이면 서비스 롤 등 상승 경로로 보고 통과
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role then
    if auth.uid() is not null and not public.is_hub_admin() then
      raise exception '역할은 관리자만 변경할 수 있습니다.';
    end if;
  end if;
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function public.protect_profile_role();

comment on function public.is_hub_admin() is '[에니플랜]_관리자여부 — profiles.role=admin 이면 true';

-- 현재 로그인 사용자의 프로필 보장 + 역할 읽기 (RLS 우회, auth.uid() 범위만)
-- 허브 서버가 profiles select 가 비어도(정책·고아 행) 본인 역할을 읽을 수 있게 합니다.
-- 테이블 권한 (RLS와 별개 — 없으면 select/upsert 가 42501 permission denied)
grant usage on schema public to authenticated;
grant usage on schema public to service_role;
grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update on table public.profiles to service_role;

drop policy if exists "profiles_insert_admin" on public.profiles;
create policy "profiles_insert_admin"
  on public.profiles
  for insert
  to authenticated
  with check (public.is_hub_admin());

-- INSERT/UPDATE 가 있으므로 STABLE 금지 → VOLATILE (아니면 0A000)
create or replace function public.my_hub_profile()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  result jsonb;
begin
  if uid is null then
    return null;
  end if;

  insert into public.profiles (id, email, display_name, role)
  select
    u.id,
    u.email,
    coalesce(
      u.raw_user_meta_data->>'display_name',
      split_part(coalesce(u.email, ''), '@', 1)
    ),
    'staff'::public.hub_role
  from auth.users u
  where u.id = uid
  on conflict (id) do nothing;

  -- 이메일이 비어 있으면 auth.users 기준으로 채움 (역할은 바꾸지 않음)
  update public.profiles p
  set
    email = coalesce(p.email, u.email),
    updated_at = now()
  from auth.users u
  where p.id = uid
    and u.id = uid
    and p.email is null
    and u.email is not null;

  select jsonb_build_object(
    'role', p.role,
    'email', p.email,
    'display_name', p.display_name
  )
  into result
  from public.profiles p
  where p.id = uid;

  return result;
end;
$$;

revoke all on function public.my_hub_profile() from public;
grant execute on function public.my_hub_profile() to authenticated;

comment on function public.my_hub_profile() is '[에니플랜]_내허브프로필 — 본인 profiles 보장·역할 JSON 반환 (VOLATILE)';
