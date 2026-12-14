-- [참고용] 실제 적용은 supabase/migrations + npm run db:push (SQL Editor Run 금지)
-- 에니플랜 멤버 허브 — 최소 핫픽스 (배너 원인 42501 / 0A000)
-- Supabase Dashboard → SQL Editor → 전부 붙여넣고 Run (한 번이면 됨)
-- 프로젝트: nqmbkdxjhnsccdqowwbj
--
-- 원인:
--   profiles.select [42501] permission denied for table profiles
--   my_hub_profile [0A000] INSERT is not allowed in a non-volatile function
-- 조치:
--   GRANT SELECT(/UPDATE) ON profiles + my_hub_profile 을 VOLATILE 로 재정의

grant usage on schema public to authenticated;
grant usage on schema public to service_role;
grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update on table public.profiles to service_role;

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

-- 배포 확인 (SQL Editor에서는 auth.uid()=null 이라 select my_hub_profile() 은 null 이 정상)
-- select provolatile from pg_proc where proname = 'my_hub_profile';  -- 'v' = volatile
