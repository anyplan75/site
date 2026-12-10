-- [참고용] 실제 적용은 supabase/migrations + npm run db:push (SQL Editor Run 금지)
-- 에니플랜 멤버 허브 — 일정·업무 공개 범위 (인원 / 프로젝트 그룹)
-- 전제: supabase/projects.sql (is_hub_executive_or_admin, is_hub_project_member) 적용됨
-- 준님: SQL Editor에서 Run. SERVICE_ROLE 불필요.
--
-- 권한: 관리자·임원 = 생성·수정·공개대상 설정 / 그 외 = 본인에게 공개된 항목만 열람
-- 제외: 회의실·시뮬레이션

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
