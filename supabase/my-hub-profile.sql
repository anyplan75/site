-- 에니플랜 멤버 허브 — 최소본: 본인 프로필 읽기 RPC + 권한
-- Supabase Dashboard → SQL Editor → 전부 붙여넣고 Run (한 번이면 됨)
-- 프로젝트: nqmbkdxjhnsccdqowwbj
--
-- 이 파일만으로도 허브가 profiles.role 을 읽을 수 있게 합니다.
-- (전체 admin-rls.sql 을 아직 안 돌렸거나, my_hub_profile 만 빠졌을 때)

-- 테이블 권한 (없으면 select 가 permission denied)
grant usage on schema public to authenticated;
grant select, update on table public.profiles to authenticated;

-- 본인 행 읽기 정책 (없을 때만 새로 만듦)
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'profiles'
      and policyname = 'profiles_select_own'
  ) then
    create policy "profiles_select_own"
      on public.profiles
      for select
      to authenticated
      using (auth.uid() = id);
  end if;
end $$;

-- 본인 프로필 보장 + 역할 JSON (RLS 우회, auth.uid() 범위만)
create or replace function public.my_hub_profile()
returns jsonb
language plpgsql
stable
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

comment on function public.my_hub_profile() is '[에니플랜]_내허브프로필 — 본인 profiles 보장·역할 JSON 반환';

-- 배포 확인 (SQL Editor에서는 auth.uid()=null 이라 아래는 null 이 정상)
-- select to_regprocedure('public.my_hub_profile()') is not null as rpc_installed;
