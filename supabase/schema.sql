-- 에니플랜 멤버 허브 — 역할·프로필 스키마 (Supabase SQL Editor에서 실행)
-- 프로젝트명 접두: [에니플랜]_ 개념으로 profiles / hub_role 사용

-- 역할: 관리자 / 임원 / 사원 / 파트너
create type public.hub_role as enum (
  'admin',
  'executive',
  'staff',
  'partner'
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  role public.hub_role not null default 'staff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is '[에니플랜]_멤버프로필 — Auth 사용자와 1:1, 허브 역할 저장';
comment on column public.profiles.role is 'admin=관리자, executive=임원, staff=사원, partner=파트너';

alter table public.profiles enable row level security;

-- 테이블 권한 (RLS와 별개 — 없으면 authenticated select 가 42501)
grant usage on schema public to authenticated;
grant select, update on table public.profiles to authenticated;

-- 본인 프로필 읽기
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- 본인 표시 이름 등 수정 (role 컬럼 변경은 protect_profile_role 트리거가 막음)
create policy "profiles_update_own_display"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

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
create policy "profiles_select_admin"
  on public.profiles
  for select
  to authenticated
  using (public.is_hub_admin());

-- 관리자: 역할 포함 전체 행 수정 (SERVICE_ROLE 키 없이 관리자 세션으로 가능)
create policy "profiles_update_admin"
  on public.profiles
  for update
  to authenticated
  using (public.is_hub_admin())
  with check (public.is_hub_admin());

-- 비관리자가 본인 role 을 올리는 것 방지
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

-- 신규 가입·초대 시 프로필 자동 생성
-- raw_user_meta_data.hub_role 이 있으면면 그 역할, 없으면 사원(staff)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta_role text := coalesce(new.raw_user_meta_data->>'hub_role', '');
  initial_role public.hub_role := 'staff';
begin
  if meta_role in ('admin', 'executive', 'staff', 'partner') then
    initial_role := meta_role::public.hub_role;
  end if;

  insert into public.profiles (id, email, display_name, role)
  values (
    new.id,
    new.email,
    coalesce(
      new.raw_user_meta_data->>'display_name',
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    initial_role
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

comment on function public.handle_new_user() is
  '[에니플랜]_신규유저프로필 — Auth 가입 시 profiles 생성, hub_role 메타 있으면 역할 반영';

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 현재 로그인 사용자의 프로필 보장 + 역할 읽기 (RLS 우회, auth.uid() 범위만)
-- INSERT/UPDATE 포함 → 반드시 VOLATILE (STABLE 이면 0A000)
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

-- 기존 DB에 schema.sql 초기본만 적용한 경우: supabase/admin-rls.sql 을 추가로 Run
-- 배너 42501/0A000 핫픽스만: supabase/my-hub-profile.sql
-- 역할 미반영 확인: supabase/verify-admin-role.sql
-- 초대 메타 역할 반영만: supabase/invite-handle-new-user.sql
-- 멤버 초대(Auth Admin)에는 SUPABASE_SERVICE_ROLE_KEY 필요(역할 변경 RLS에는 불필요, env만)
