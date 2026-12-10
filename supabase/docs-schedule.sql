-- [참고용] 실제 적용은 supabase/migrations + npm run db:push (SQL Editor Run 금지)
-- 에니플랜 멤버 허브 — 실문서 테이블 + RLS
-- 준님: Supabase Dashboard → SQL Editor → New query 에 붙여넣고 Run
-- SERVICE_ROLE 키 없이, 로그인한 관리자(role=admin) 세션으로 작성·수정합니다.
--
-- 전제: profiles / hub_role / is_hub_admin() 가 이미 있음 (schema.sql 또는 admin-rls.sql)
-- 일정·업무 캘린더/목록·공개범위(인원·프로젝트 그룹)는 supabase/visibility.sql
--   (hub_share_items) 를 사용합니다. Storage 실파일은 migrations/*_hub_docs_storage.sql.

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
  -- link=외부 링크, file=파일(Storage 또는 외부 URL). 실파일 컬럼은 hub_docs_storage 마이그레이션.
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
  '[에니플랜]_허브문서 — 멤버 허브 실문서(링크·Storage 파일)';
comment on column public.hub_documents.visibility is
  'all=전체, internal=사내(관리자·임원·사원), partner=파트너 대상';
comment on column public.hub_documents.source_type is
  'link=웹 링크, file=파일(Storage 업로드 또는 외부 파일 URL)';
comment on column public.hub_documents.url is
  '외부 주소. Storage면 storage_path 사용·url은 선택';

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
