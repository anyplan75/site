-- [참고용] 실제 적용은 supabase/migrations + npm run db:push (SQL Editor Run 금지)
-- 에니플랜 멤버 허브 — 프로젝트·멤버 배정 (1차)
-- 이미 schema.sql / admin-rls.sql 을 적용한 DB에 이 파일을 SQL Editor에서 Run 하세요.
-- 신규 DB는 schema.sql 최신본에 동일 내용이 포함되어 있습니다.
--
-- 권한 요약:
--   · 생성: 관리자(admin)
--   · 수정·멤버 배정: 관리자·임원(executive)
--   · 목록/상세: 관리자·임원 = 전체 / 사원·파트너 = 본인 소속만
--   · 한 멤버가 여러 프로젝트에 소속 가능 (중복 소속 OK)
--
-- 후속: 공개 범위는 supabase/visibility.sql / 회의실·시뮬레이션은 별도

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
