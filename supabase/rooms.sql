-- [참고용] 실제 적용은 supabase/migrations + npm run db:push (SQL Editor Run 금지)
-- 에니플랜 멤버 허브 — 프로젝트 회의실·논의 기록
-- 전제: supabase/projects.sql (is_hub_executive_or_admin, is_hub_project_member, is_hub_admin)
-- 준님: SQL Editor에서 Run. SERVICE_ROLE 불필요.
--
-- 권한:
--   · 방·기록 열람/작성: 관리자·임원 또는 해당 프로젝트 소속 멤버
--   · 방 삭제: 관리자·임원
--   · 기록 수정·삭제: 작성자 본인 또는 관리자·임원
-- 제외: 시뮬레이션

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
