-- [참고용] 실제 적용은 supabase/migrations + npm run db:push (SQL Editor Run 금지)
-- 에니플랜 멤버 허브 — 무대·장비 시뮬레이션
-- 전제: supabase/projects.sql (is_hub_executive_or_admin, is_hub_project_member)
-- 준님: SQL Editor에서 Run. SERVICE_ROLE 불필요.
--
-- 포함: 공간·배치, 설치 기기 목록(배치 집계), 부수 장비 자동 채움(규칙)
-- 권한: 관리자·임원 또는 프로젝트 소속 = 열람·편집 / 공간 삭제 = 관리자·임원

-- 접근 헬퍼 (rooms.sql 과 동일, 단독 실행 가능)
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
