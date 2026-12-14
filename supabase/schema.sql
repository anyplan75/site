-- [참고용] 실제 적용은 supabase/migrations + npm run db:push (SQL Editor Run 금지)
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

-- 테이블 권한 (RLS와 별개 — 없으면 select/upsert 가 42501 permission denied)
-- service_role: 멤버 초대 직후 profiles upsert (Auth Admin 키)
-- authenticated: 본인·관리자 세션 조회/수정 + 관리자 신규 insert
grant usage on schema public to authenticated;
grant usage on schema public to service_role;
grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update on table public.profiles to service_role;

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

-- 관리자: 새 멤버 프로필 행 삽입 (초대 폴백)
drop policy if exists "profiles_insert_admin" on public.profiles;
create policy "profiles_insert_admin"
  on public.profiles
  for insert
  to authenticated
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

-- ---------------------------------------------------------------------------
-- 프로젝트(1차) — 기존 DB는 supabase/projects.sql 만 추가로 Run 해도 됩니다.
-- ---------------------------------------------------------------------------

-- 관리자 또는 임원
create or replace function public.is_hub_executive_or_admin()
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
      and p.role in ('admin', 'executive')
  );
$$;

revoke all on function public.is_hub_executive_or_admin() from public;
grant execute on function public.is_hub_executive_or_admin() to authenticated;

comment on function public.is_hub_executive_or_admin() is
  '[에니플랜]_임원또는관리자 — 프로젝트 수정·멤버 배정용';

-- 임원도 멤버 배정을 위해 profiles 목록을 읽을 수 있음
drop policy if exists "profiles_select_executive" on public.profiles;
create policy "profiles_select_executive"
  on public.profiles
  for select
  to authenticated
  using (public.is_hub_executive_or_admin());

-- 프로젝트
create table if not exists public.hub_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  summary text not null default '',
  status text not null default 'active'
    check (status in ('active', 'paused', 'done')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.hub_projects is
  '[에니플랜]_허브프로젝트 — 관리자 생성, 임원·관리자 수정';
comment on column public.hub_projects.status is
  'active=진행, paused=일시중지, done=완료';

create index if not exists hub_projects_updated_at_idx
  on public.hub_projects (updated_at desc);

-- 프로젝트 멤버 (프로젝트당 1회, 여러 프로젝트 중복 소속 OK)
create table if not exists public.hub_project_members (
  project_id uuid not null references public.hub_projects (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  assigned_at timestamptz not null default now(),
  assigned_by uuid references public.profiles (id) on delete set null,
  primary key (project_id, profile_id)
);

comment on table public.hub_project_members is
  '[에니플랜]_프로젝트멤버 — 한 사람이 여러 프로젝트에 소속 가능';

create index if not exists hub_project_members_profile_idx
  on public.hub_project_members (profile_id);

-- 본인이 해당 프로젝트 멤버인지
create or replace function public.is_hub_project_member(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.hub_project_members m
    where m.project_id = p_project_id
      and m.profile_id = auth.uid()
  );
$$;

revoke all on function public.is_hub_project_member(uuid) from public;
grant execute on function public.is_hub_project_member(uuid) to authenticated;

comment on function public.is_hub_project_member(uuid) is
  '[에니플랜]_프로젝트소속여부 — RLS용';

-- updated_at 자동
create or replace function public.touch_hub_project()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists hub_projects_touch on public.hub_projects;
create trigger hub_projects_touch
  before update on public.hub_projects
  for each row execute function public.touch_hub_project();

alter table public.hub_projects enable row level security;
alter table public.hub_project_members enable row level security;

grant select, insert, update, delete on public.hub_projects to authenticated;
grant select, insert, delete on public.hub_project_members to authenticated;

-- 프로젝트 SELECT: 관리자·임원 전체 / 그 외는 소속만
drop policy if exists "hub_projects_select" on public.hub_projects;
create policy "hub_projects_select"
  on public.hub_projects
  for select
  to authenticated
  using (
    public.is_hub_executive_or_admin()
    or public.is_hub_project_member(id)
  );

-- 생성: 관리자만
drop policy if exists "hub_projects_insert_admin" on public.hub_projects;
create policy "hub_projects_insert_admin"
  on public.hub_projects
  for insert
  to authenticated
  with check (public.is_hub_admin());

-- 수정: 관리자·임원
drop policy if exists "hub_projects_update_managers" on public.hub_projects;
create policy "hub_projects_update_managers"
  on public.hub_projects
  for update
  to authenticated
  using (public.is_hub_executive_or_admin())
  with check (public.is_hub_executive_or_admin());

-- 삭제: 관리자만
drop policy if exists "hub_projects_delete_admin" on public.hub_projects;
create policy "hub_projects_delete_admin"
  on public.hub_projects
  for delete
  to authenticated
  using (public.is_hub_admin());

-- 멤버 SELECT: 관리자·임원 또는 같은 프로젝트 소속
drop policy if exists "hub_project_members_select" on public.hub_project_members;
create policy "hub_project_members_select"
  on public.hub_project_members
  for select
  to authenticated
  using (
    public.is_hub_executive_or_admin()
    or public.is_hub_project_member(project_id)
  );

-- 멤버 추가: 관리자·임원
drop policy if exists "hub_project_members_insert" on public.hub_project_members;
create policy "hub_project_members_insert"
  on public.hub_project_members
  for insert
  to authenticated
  with check (public.is_hub_executive_or_admin());

-- 멤버 제거: 관리자·임원
drop policy if exists "hub_project_members_delete" on public.hub_project_members;
create policy "hub_project_members_delete"
  on public.hub_project_members
  for delete
  to authenticated
  using (public.is_hub_executive_or_admin());

-- 프로젝트(1차) SQL: supabase/projects.sql

-- 이미 profiles 만 있는 DB에 공지만 추가: supabase/notices.sql
-- 공지 CRUD는 관리자 세션+RLS (SERVICE_ROLE 불필요)

-- ========== 허브 공지 (notices) ==========
-- 공개 대상: 전체 / 사내 / 파트너
do $$
begin
  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'notice_audience'
  ) then
    create type public.notice_audience as enum ('all', 'internal', 'partner');
  end if;
end $$;

create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  audience public.notice_audience not null default 'internal',
  pinned boolean not null default false,
  published_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notices_title_not_blank check (char_length(trim(title)) > 0),
  constraint notices_body_not_blank check (char_length(trim(body)) > 0)
);

comment on table public.notices is '[에니플랜]_허브공지 — 멤버 허브 공지글';
comment on column public.notices.audience is 'all=전체, internal=사내(임원·사원·관리자), partner=파트너 대상';
comment on column public.notices.pinned is '목록 상단 고정';

create index if not exists notices_published_at_idx
  on public.notices (pinned desc, published_at desc);

alter table public.notices enable row level security;

-- 현재 로그인 사용자의 hub 역할 (RLS용, 재귀 방지)
create or replace function public.current_hub_role()
returns public.hub_role
language sql
stable
security definer
set search_path = public
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid();
$$;

revoke all on function public.current_hub_role() from public;
grant execute on function public.current_hub_role() to authenticated;

comment on function public.current_hub_role() is '[에니플랜]_내허브역할 — auth.uid() 기준 profiles.role';

-- 읽기: 로그인 멤버. 파트너는 all·partner 만. 사내(admin/executive/staff)는 전부.
drop policy if exists "notices_select_authenticated" on public.notices;
create policy "notices_select_authenticated"
  on public.notices
  for select
  to authenticated
  using (
    case public.current_hub_role()
      when 'partner' then audience in ('all', 'partner')
      when 'admin' then true
      when 'executive' then true
      when 'staff' then true
      else false
    end
  );

-- 쓰기: 관리자만 (SERVICE_ROLE 불필요)
drop policy if exists "notices_insert_admin" on public.notices;
create policy "notices_insert_admin"
  on public.notices
  for insert
  to authenticated
  with check (public.is_hub_admin());

drop policy if exists "notices_update_admin" on public.notices;
create policy "notices_update_admin"
  on public.notices
  for update
  to authenticated
  using (public.is_hub_admin())
  with check (public.is_hub_admin());

drop policy if exists "notices_delete_admin" on public.notices;
create policy "notices_delete_admin"
  on public.notices
  for delete
  to authenticated
  using (public.is_hub_admin());

-- updated_at 자동
create or replace function public.touch_notices_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists notices_touch_updated_at on public.notices;
create trigger notices_touch_updated_at
  before update on public.notices
  for each row execute function public.touch_notices_updated_at();

grant select, insert, update, delete on table public.notices to authenticated;

-- ---------------------------------------------------------------------------
-- 일정·업무 공개 범위 — 기존 DB는 supabase/visibility.sql 만 Run
-- ---------------------------------------------------------------------------

-- 일정 또는 업무 항목
create table if not exists public.hub_share_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('schedule', 'task')),
  project_id uuid references public.hub_projects (id) on delete set null,
  title text not null,
  body text not null default '',
  when_label text not null default '',
  place text not null default '',
  status text not null default '예정'
    check (status in ('예정', '진행', '완료', '보류')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.hub_share_items is
  '[에니플랜]_일정업무 — 스케줄·업무 항목, 공개 대상은 hub_share_audiences';
comment on column public.hub_share_items.kind is
  'schedule=일정, task=업무';

create index if not exists hub_share_items_kind_updated_idx
  on public.hub_share_items (kind, updated_at desc);
create index if not exists hub_share_items_project_idx
  on public.hub_share_items (project_id);

-- 공개 대상: 인원(profile) 또는 프로젝트 그룹(project = 그 프로젝트 전원)
create table if not exists public.hub_share_audiences (
  item_id uuid not null references public.hub_share_items (id) on delete cascade,
  audience_type text not null check (audience_type in ('profile', 'project')),
  audience_id uuid not null,
  primary key (item_id, audience_type, audience_id)
);

comment on table public.hub_share_audiences is
  '[에니플랜]_공개대상 — profile=특정 인원, project=프로젝트 그룹(소속 전원)';

create index if not exists hub_share_audiences_audience_idx
  on public.hub_share_audiences (audience_type, audience_id);

create or replace function public.touch_hub_share_item()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists hub_share_items_touch on public.hub_share_items;
create trigger hub_share_items_touch
  before update on public.hub_share_items
  for each row execute function public.touch_hub_share_item();

-- 현재 사용자에게 이 항목이 공개되는지
create or replace function public.can_see_share_item(p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_hub_executive_or_admin()
    or exists (
      select 1
      from public.hub_share_items i
      where i.id = p_item_id
        and i.created_by = auth.uid()
    )
    or exists (
      select 1
      from public.hub_share_audiences a
      where a.item_id = p_item_id
        and a.audience_type = 'profile'
        and a.audience_id = auth.uid()
    )
    or exists (
      select 1
      from public.hub_share_audiences a
      where a.item_id = p_item_id
        and a.audience_type = 'project'
        and public.is_hub_project_member(a.audience_id)
    );
$$;

revoke all on function public.can_see_share_item(uuid) from public;
grant execute on function public.can_see_share_item(uuid) to authenticated;

comment on function public.can_see_share_item(uuid) is
  '[에니플랜]_일정업무열람가능 — 관리자·임원·작성자·인원대상·프로젝트그룹 소속';

alter table public.hub_share_items enable row level security;
alter table public.hub_share_audiences enable row level security;

grant select, insert, update, delete on public.hub_share_items to authenticated;
grant select, insert, delete on public.hub_share_audiences to authenticated;

-- 항목 SELECT
drop policy if exists "hub_share_items_select" on public.hub_share_items;
create policy "hub_share_items_select"
  on public.hub_share_items
  for select
  to authenticated
  using (public.can_see_share_item(id));

-- 생성·수정·삭제: 관리자·임원
drop policy if exists "hub_share_items_insert" on public.hub_share_items;
create policy "hub_share_items_insert"
  on public.hub_share_items
  for insert
  to authenticated
  with check (public.is_hub_executive_or_admin());

drop policy if exists "hub_share_items_update" on public.hub_share_items;
create policy "hub_share_items_update"
  on public.hub_share_items
  for update
  to authenticated
  using (public.is_hub_executive_or_admin())
  with check (public.is_hub_executive_or_admin());

drop policy if exists "hub_share_items_delete" on public.hub_share_items;
create policy "hub_share_items_delete"
  on public.hub_share_items
  for delete
  to authenticated
  using (public.is_hub_executive_or_admin());

-- 공개 대상 SELECT: 항목을 볼 수 있으면 사람과 동일
drop policy if exists "hub_share_audiences_select" on public.hub_share_audiences;
create policy "hub_share_audiences_select"
  on public.hub_share_audiences
  for select
  to authenticated
  using (public.can_see_share_item(item_id));

drop policy if exists "hub_share_audiences_insert" on public.hub_share_audiences;
create policy "hub_share_audiences_insert"
  on public.hub_share_audiences
  for insert
  to authenticated
  with check (public.is_hub_executive_or_admin());

drop policy if exists "hub_share_audiences_delete" on public.hub_share_audiences;
create policy "hub_share_audiences_delete"
  on public.hub_share_audiences
  for delete
  to authenticated
  using (public.is_hub_executive_or_admin());

-- 공개범위 SQL: supabase/visibility.sql

-- ---------------------------------------------------------------------------
-- 실문서 — 기존 DB는 supabase/docs-schedule.sql 만 추가로 Run 해도 됩니다.
-- 일정 캘린더·공개범위는 supabase/visibility.sql
-- ---------------------------------------------------------------------------
-- 에니플랜 멤버 허브 — 실문서 테이블 + RLS
-- 준님: Supabase Dashboard → SQL Editor → New query 에 붙여넣고 Run
-- SERVICE_ROLE 키 없이, 로그인한 관리자(role=admin) 세션으로 작성·수정합니다.
--
-- 전제: profiles / hub_role / is_hub_admin() 가 이미 있음 (schema.sql 또는 admin-rls.sql)
-- 일정·업무 캘린더/목록·공개범위(인원·프로젝트 그룹)는 supabase/visibility.sql
--   (hub_share_items) 를 사용합니다. Drive·Storage 업로드는 후속.

-- 공개 범위: 전체 / 사내 / 파트너
do $$
begin
  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'hub_visibility'
  ) then
    create type public.hub_visibility as enum ('all', 'internal', 'partner');
  end if;
end $$;

-- RLS용 현재 역할 (공지 SQL에도 동일 함수가 있을 수 있음 — create or replace)
create or replace function public.current_hub_role()
returns public.hub_role
language sql
stable
security definer
set search_path = public
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid();
$$;

revoke all on function public.current_hub_role() from public;
grant execute on function public.current_hub_role() to authenticated;

comment on function public.current_hub_role() is
  '[에니플랜]_내허브역할 — auth.uid() 기준 profiles.role';

-- ---------------------------------------------------------------------------
-- 실문서
-- ---------------------------------------------------------------------------
create table if not exists public.hub_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  summary text not null default '',
  category text not null default '일반',
  visibility public.hub_visibility not null default 'internal',
  -- link=외부 링크, file=파일 URL(Drive 등). Storage 업로드는 후속.
  source_type text not null default 'link'
    check (source_type in ('link', 'file')),
  url text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hub_documents_title_not_blank check (char_length(trim(title)) > 0)
);

comment on table public.hub_documents is
  '[에니플랜]_허브문서 — 멤버 허브 실문서(링크·파일 URL)';
comment on column public.hub_documents.visibility is
  'all=전체, internal=사내(관리자·임원·사원), partner=파트너 대상';
comment on column public.hub_documents.source_type is
  'link=웹 링크, file=파일 URL(Drive 연동 전 임시)';
comment on column public.hub_documents.url is
  '열 수 있는 주소. 비어 있으면 메타만 저장';

create index if not exists hub_documents_updated_at_idx
  on public.hub_documents (updated_at desc);

create or replace function public.touch_hub_documents_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists hub_documents_touch_updated_at on public.hub_documents;
create trigger hub_documents_touch_updated_at
  before update on public.hub_documents
  for each row execute function public.touch_hub_documents_updated_at();

alter table public.hub_documents enable row level security;

grant select, insert, update, delete on table public.hub_documents to authenticated;

drop policy if exists "hub_documents_select" on public.hub_documents;
create policy "hub_documents_select"
  on public.hub_documents
  for select
  to authenticated
  using (
    case public.current_hub_role()
      when 'partner' then visibility in ('all', 'partner')
      when 'admin' then true
      when 'executive' then true
      when 'staff' then true
      else false
    end
  );

drop policy if exists "hub_documents_insert_admin" on public.hub_documents;
create policy "hub_documents_insert_admin"
  on public.hub_documents
  for insert
  to authenticated
  with check (public.is_hub_admin());

drop policy if exists "hub_documents_update_admin" on public.hub_documents;
create policy "hub_documents_update_admin"
  on public.hub_documents
  for update
  to authenticated
  using (public.is_hub_admin())
  with check (public.is_hub_admin());

drop policy if exists "hub_documents_delete_admin" on public.hub_documents;
create policy "hub_documents_delete_admin"
  on public.hub_documents
  for delete
  to authenticated
  using (public.is_hub_admin());

-- ---------------------------------------------------------------------------
-- 프로젝트 회의실 — 기존 DB는 supabase/rooms.sql 만 Run
-- ---------------------------------------------------------------------------

-- 프로젝트별 회의실(방)
create table if not exists public.hub_project_rooms (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.hub_projects (id) on delete cascade,
  title text not null,
  summary text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hub_project_rooms_title_not_blank check (char_length(trim(title)) > 0)
);

comment on table public.hub_project_rooms is
  '[에니플랜]_프로젝트회의실 — 프로젝트별 논의 방';

create index if not exists hub_project_rooms_project_updated_idx
  on public.hub_project_rooms (project_id, updated_at desc);

-- 논의·결정 기록
create table if not exists public.hub_room_notes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.hub_project_rooms (id) on delete cascade,
  body text not null,
  is_decision boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hub_room_notes_body_not_blank check (char_length(trim(body)) > 0)
);

comment on table public.hub_room_notes is
  '[에니플랜]_회의실기록 — 논의·결정 메모 (is_decision=결정)';
comment on column public.hub_room_notes.is_decision is
  'true면 결정 사항으로 표시';

create index if not exists hub_room_notes_room_created_idx
  on public.hub_room_notes (room_id, created_at asc);

create or replace function public.touch_hub_project_room()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists hub_project_rooms_touch on public.hub_project_rooms;
create trigger hub_project_rooms_touch
  before update on public.hub_project_rooms
  for each row execute function public.touch_hub_project_room();

create or replace function public.touch_hub_room_note()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists hub_room_notes_touch on public.hub_room_notes;
create trigger hub_room_notes_touch
  before update on public.hub_room_notes
  for each row execute function public.touch_hub_room_note();

-- 기록이 바뀌면 방 updated_at 갱신
create or replace function public.bump_room_on_note()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  rid uuid;
begin
  rid := coalesce(new.room_id, old.room_id);
  update public.hub_project_rooms
  set updated_at = now()
  where id = rid;
  return coalesce(new, old);
end;
$$;

drop trigger if exists hub_room_notes_bump_room on public.hub_room_notes;
create trigger hub_room_notes_bump_room
  after insert or update or delete on public.hub_room_notes
  for each row execute function public.bump_room_on_note();

-- 방이 속한 프로젝트를 볼 수 있는지
create or replace function public.can_access_project_room(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_hub_executive_or_admin()
    or public.is_hub_project_member(p_project_id);
$$;

revoke all on function public.can_access_project_room(uuid) from public;
grant execute on function public.can_access_project_room(uuid) to authenticated;

comment on function public.can_access_project_room(uuid) is
  '[에니플랜]_회의실접근 — 관리자·임원 또는 프로젝트 소속';

create or replace function public.can_access_room(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.hub_project_rooms r
    where r.id = p_room_id
      and public.can_access_project_room(r.project_id)
  );
$$;

revoke all on function public.can_access_room(uuid) from public;
grant execute on function public.can_access_room(uuid) to authenticated;

alter table public.hub_project_rooms enable row level security;
alter table public.hub_room_notes enable row level security;

grant select, insert, update, delete on public.hub_project_rooms to authenticated;
grant select, insert, update, delete on public.hub_room_notes to authenticated;

-- 방 RLS
drop policy if exists "hub_project_rooms_select" on public.hub_project_rooms;
create policy "hub_project_rooms_select"
  on public.hub_project_rooms
  for select
  to authenticated
  using (public.can_access_project_room(project_id));

drop policy if exists "hub_project_rooms_insert" on public.hub_project_rooms;
create policy "hub_project_rooms_insert"
  on public.hub_project_rooms
  for insert
  to authenticated
  with check (public.can_access_project_room(project_id));

drop policy if exists "hub_project_rooms_update" on public.hub_project_rooms;
create policy "hub_project_rooms_update"
  on public.hub_project_rooms
  for update
  to authenticated
  using (public.can_access_project_room(project_id))
  with check (public.can_access_project_room(project_id));

drop policy if exists "hub_project_rooms_delete" on public.hub_project_rooms;
create policy "hub_project_rooms_delete"
  on public.hub_project_rooms
  for delete
  to authenticated
  using (public.is_hub_executive_or_admin());

-- 기록 RLS
drop policy if exists "hub_room_notes_select" on public.hub_room_notes;
create policy "hub_room_notes_select"
  on public.hub_room_notes
  for select
  to authenticated
  using (public.can_access_room(room_id));

drop policy if exists "hub_room_notes_insert" on public.hub_room_notes;
create policy "hub_room_notes_insert"
  on public.hub_room_notes
  for insert
  to authenticated
  with check (public.can_access_room(room_id));

drop policy if exists "hub_room_notes_update" on public.hub_room_notes;
create policy "hub_room_notes_update"
  on public.hub_room_notes
  for update
  to authenticated
  using (
    public.is_hub_executive_or_admin()
    or created_by = auth.uid()
  )
  with check (
    public.is_hub_executive_or_admin()
    or created_by = auth.uid()
  );

drop policy if exists "hub_room_notes_delete" on public.hub_room_notes;
create policy "hub_room_notes_delete"
  on public.hub_room_notes
  for delete
  to authenticated
  using (
    public.is_hub_executive_or_admin()
    or created_by = auth.uid()
  );

-- 회의실 SQL: supabase/rooms.sql

-- ---------------------------------------------------------------------------
-- 무대·장비 시뮬레이션 — 기존 DB는 supabase/sim.sql 만 Run
-- ---------------------------------------------------------------------------

create or replace function public.can_access_project_room(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_hub_executive_or_admin()
    or public.is_hub_project_member(p_project_id);
$$;

revoke all on function public.can_access_project_room(uuid) from public;
grant execute on function public.can_access_project_room(uuid) to authenticated;

-- 장비 카탈로그 (배치용)
create table if not exists public.hub_sim_catalog (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  category text not null
    check (category in ('stage', 'audio', 'light', 'led', 'power', 'other')),
  width_cells int not null default 1 check (width_cells between 1 and 20),
  depth_cells int not null default 1 check (depth_cells between 1 and 20),
  notes text not null default '',
  sort_order int not null default 100
);

comment on table public.hub_sim_catalog is
  '[에니플랜]_시뮬장비카탈로그 — 무대·음향·조명·LED·전원 등';
comment on column public.hub_sim_catalog.category is
  'stage=무대, audio=음향, light=조명, led=LED, power=전원, other=기타';

-- 부수 장비 자동 채움 규칙 (본품 1대당 수량)
create table if not exists public.hub_sim_accessory_rules (
  id uuid primary key default gen_random_uuid(),
  catalog_id uuid not null references public.hub_sim_catalog (id) on delete cascade,
  accessory_name text not null,
  accessory_category text not null
    check (accessory_category in ('stage', 'audio', 'light', 'led', 'power', 'other', 'cable')),
  qty_per_unit int not null default 1 check (qty_per_unit >= 1),
  unique (catalog_id, accessory_name)
);

comment on table public.hub_sim_accessory_rules is
  '[에니플랜]_부수장비규칙 — 배치 시 설치 목록에 자동 가산';

-- 프로젝트 시뮬레이션 공간
create table if not exists public.hub_sim_spaces (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.hub_projects (id) on delete cascade,
  title text not null,
  summary text not null default '',
  width_cells int not null default 24 check (width_cells between 8 and 80),
  depth_cells int not null default 16 check (depth_cells between 8 and 60),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hub_sim_spaces_title_not_blank check (char_length(trim(title)) > 0)
);

comment on table public.hub_sim_spaces is
  '[에니플랜]_시뮬공간 — 프로젝트별 무대·장비 배치 격자';

create index if not exists hub_sim_spaces_project_idx
  on public.hub_sim_spaces (project_id, updated_at desc);

-- 배치된 장비
create table if not exists public.hub_sim_placements (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.hub_sim_spaces (id) on delete cascade,
  catalog_id uuid not null references public.hub_sim_catalog (id) on delete restrict,
  label text not null default '',
  x int not null check (x >= 0),
  y int not null check (y >= 0),
  rotation_deg int not null default 0 check (rotation_deg in (0, 90, 180, 270)),
  qty int not null default 1 check (qty between 1 and 99),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.hub_sim_placements is
  '[에니플랜]_시뮬배치 — 공간 격자 위 장비 위치';

create index if not exists hub_sim_placements_space_idx
  on public.hub_sim_placements (space_id);

create or replace function public.touch_hub_sim_space()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists hub_sim_spaces_touch on public.hub_sim_spaces;
create trigger hub_sim_spaces_touch
  before update on public.hub_sim_spaces
  for each row execute function public.touch_hub_sim_space();

create or replace function public.touch_hub_sim_placement()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists hub_sim_placements_touch on public.hub_sim_placements;
create trigger hub_sim_placements_touch
  before update on public.hub_sim_placements
  for each row execute function public.touch_hub_sim_placement();

create or replace function public.bump_sim_space_on_placement()
returns trigger language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  sid := coalesce(new.space_id, old.space_id);
  update public.hub_sim_spaces set updated_at = now() where id = sid;
  return coalesce(new, old);
end;
$$;

drop trigger if exists hub_sim_placements_bump on public.hub_sim_placements;
create trigger hub_sim_placements_bump
  after insert or update or delete on public.hub_sim_placements
  for each row execute function public.bump_sim_space_on_placement();

create or replace function public.can_access_sim_space(p_space_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.hub_sim_spaces s
    where s.id = p_space_id
      and public.can_access_project_room(s.project_id)
  );
$$;

revoke all on function public.can_access_sim_space(uuid) from public;
grant execute on function public.can_access_sim_space(uuid) to authenticated;

alter table public.hub_sim_catalog enable row level security;
alter table public.hub_sim_accessory_rules enable row level security;
alter table public.hub_sim_spaces enable row level security;
alter table public.hub_sim_placements enable row level security;

grant select on public.hub_sim_catalog to authenticated;
grant select on public.hub_sim_accessory_rules to authenticated;
grant select, insert, update, delete on public.hub_sim_spaces to authenticated;
grant select, insert, update, delete on public.hub_sim_placements to authenticated;

-- 카탈로그·규칙은 로그인 멤버 읽기 전용 (시드는 SQL로)
drop policy if exists "hub_sim_catalog_select" on public.hub_sim_catalog;
create policy "hub_sim_catalog_select"
  on public.hub_sim_catalog for select to authenticated using (true);

drop policy if exists "hub_sim_accessory_rules_select" on public.hub_sim_accessory_rules;
create policy "hub_sim_accessory_rules_select"
  on public.hub_sim_accessory_rules for select to authenticated using (true);

drop policy if exists "hub_sim_spaces_select" on public.hub_sim_spaces;
create policy "hub_sim_spaces_select"
  on public.hub_sim_spaces for select to authenticated
  using (public.can_access_project_room(project_id));

drop policy if exists "hub_sim_spaces_insert" on public.hub_sim_spaces;
create policy "hub_sim_spaces_insert"
  on public.hub_sim_spaces for insert to authenticated
  with check (public.can_access_project_room(project_id));

drop policy if exists "hub_sim_spaces_update" on public.hub_sim_spaces;
create policy "hub_sim_spaces_update"
  on public.hub_sim_spaces for update to authenticated
  using (public.can_access_project_room(project_id))
  with check (public.can_access_project_room(project_id));

drop policy if exists "hub_sim_spaces_delete" on public.hub_sim_spaces;
create policy "hub_sim_spaces_delete"
  on public.hub_sim_spaces for delete to authenticated
  using (public.is_hub_executive_or_admin());

drop policy if exists "hub_sim_placements_select" on public.hub_sim_placements;
create policy "hub_sim_placements_select"
  on public.hub_sim_placements for select to authenticated
  using (public.can_access_sim_space(space_id));

drop policy if exists "hub_sim_placements_insert" on public.hub_sim_placements;
create policy "hub_sim_placements_insert"
  on public.hub_sim_placements for insert to authenticated
  with check (public.can_access_sim_space(space_id));

drop policy if exists "hub_sim_placements_update" on public.hub_sim_placements;
create policy "hub_sim_placements_update"
  on public.hub_sim_placements for update to authenticated
  using (public.can_access_sim_space(space_id))
  with check (public.can_access_sim_space(space_id));

drop policy if exists "hub_sim_placements_delete" on public.hub_sim_placements;
create policy "hub_sim_placements_delete"
  on public.hub_sim_placements for delete to authenticated
  using (public.can_access_sim_space(space_id));

-- ---------- 시드 카탈로그 (idempotent) ----------
insert into public.hub_sim_catalog (code, name, category, width_cells, depth_cells, notes, sort_order)
values
  ('stage-deck-2x1', '무대 데크 2×1m', 'stage', 2, 1, '모듈 데크', 10),
  ('stage-ramp', '무대 경사로', 'stage', 2, 1, '', 20),
  ('spk-main', '메인 스피커', 'audio', 1, 1, '라인어레이/포인트소스', 30),
  ('spk-sub', '서브우퍼', 'audio', 1, 1, '', 40),
  ('mixer-wing', '디지털 믹서', 'audio', 2, 1, 'FOH 콘솔', 50),
  ('mic-wireless', '무선 마이크', 'audio', 1, 1, '', 60),
  ('light-moving', '무빙 라이트', 'light', 1, 1, '', 70),
  ('light-par', 'LED 파', 'light', 1, 1, '', 80),
  ('led-panel', 'LED 패널(타일)', 'led', 1, 1, '모듈 단위', 90),
  ('led-processor', 'LED 프로세서', 'led', 1, 1, '', 100),
  ('power-distro', '파워 디스트로', 'power', 1, 1, '', 110),
  ('cable-ramp', '케이블 램프', 'other', 1, 1, '', 120)
on conflict (code) do update set
  name = excluded.name,
  category = excluded.category,
  width_cells = excluded.width_cells,
  depth_cells = excluded.depth_cells,
  notes = excluded.notes,
  sort_order = excluded.sort_order;

-- 부수 장비 규칙
insert into public.hub_sim_accessory_rules (catalog_id, accessory_name, accessory_category, qty_per_unit)
select c.id, v.accessory_name, v.accessory_category, v.qty_per_unit
from public.hub_sim_catalog c
join (
  values
    ('spk-main', '스피커 스탠드/플라이 키트', 'audio', 1),
    ('spk-main', '스피커 케이블', 'cable', 2),
    ('spk-sub', '서브 케이블', 'cable', 1),
    ('mixer-wing', '멀티코어/스테이지박스', 'cable', 1),
    ('mixer-wing', '콘솔 테이블', 'other', 1),
    ('mic-wireless', '마이크 수신기', 'audio', 1),
    ('mic-wireless', '마이크 스탠드', 'audio', 1),
    ('light-moving', '클램프/세이프티', 'light', 1),
    ('light-moving', 'DMX 케이블', 'cable', 1),
    ('light-par', '클램프', 'light', 1),
    ('led-panel', 'LED 프레임/클램프', 'led', 1),
    ('led-panel', '데이터 케이블', 'cable', 1),
    ('led-processor', 'HDMI/SDI 케이블', 'cable', 2),
    ('power-distro', '전원 케이블(캠록/서전)', 'cable', 4),
    ('stage-deck-2x1', '데크 다리/클램프', 'stage', 4)
) as v(code, accessory_name, accessory_category, qty_per_unit)
  on c.code = v.code
on conflict (catalog_id, accessory_name) do update set
  accessory_category = excluded.accessory_category,
  qty_per_unit = excluded.qty_per_unit;

-- 시뮬 SQL: supabase/sim.sql
-- 메시지(DM·그룹) SQL: supabase/messages.sql
