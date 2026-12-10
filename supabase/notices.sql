-- [참고용] 실제 적용은 supabase/migrations + npm run db:push (SQL Editor Run 금지)
-- 에니플랜 멤버 허브 — 실공지 테이블 + RLS
-- 준님: Supabase Dashboard → SQL Editor → New query 에 붙여넣고 Run
-- SERVICE_ROLE 키 없이, 로그인한 관리자(role=admin) 세션으로 작성·수정합니다.
--
-- 전제: profiles / hub_role / is_hub_admin() 가 이미 있음 (schema.sql 또는 admin-rls.sql)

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
