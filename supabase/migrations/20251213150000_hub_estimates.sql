-- [에니플랜]_허브견적서 — 작성·발행·대비견적(타 사업자)
-- 적용: npm run db:push / GitHub Action (SQL Editor Run 금지)
-- 전제: profiles, is_hub_admin(), current_hub_role(), hub_documents, hub_visibility

do $$
begin
  create type public.hub_estimate_status as enum (
    'draft',
    'published'
  );
exception
  when duplicate_object then null;
end $$;

comment on type public.hub_estimate_status is
  'draft=작성중, published=발행(문서함 연동)';

-- ---------------------------------------------------------------------------
-- 공급자(발행 사업자) — 본사 + 대비견적용 타 사업자
-- ---------------------------------------------------------------------------
create table if not exists public.hub_estimate_issuers (
  id uuid primary key default gen_random_uuid(),
  code text not null default '',
  display_name text not null,
  representative text not null default '',
  biz_no text not null default '',
  address text not null default '',
  biz_type text not null default '',
  contact text not null default '',
  validity_note text not null default '견적일로부터 30일  |  결제조건: 협의',
  is_primary boolean not null default false,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hub_estimate_issuers_name_not_blank
    check (char_length(trim(display_name)) > 0)
);

comment on table public.hub_estimate_issuers is
  '[에니플랜]_견적공급자 — 본사·대비견적 타 사업자 프로필';
comment on column public.hub_estimate_issuers.is_primary is
  'true=기본(에니플랜). 대비견적 복제 시 다른 issuer를 고름';

create unique index if not exists hub_estimate_issuers_one_primary_idx
  on public.hub_estimate_issuers (is_primary)
  where is_primary;

create index if not exists hub_estimate_issuers_sort_idx
  on public.hub_estimate_issuers (sort_order, display_name);

alter table public.hub_estimate_issuers enable row level security;

grant select, insert, update, delete on table public.hub_estimate_issuers to authenticated;

drop policy if exists "hub_estimate_issuers_select" on public.hub_estimate_issuers;
create policy "hub_estimate_issuers_select"
  on public.hub_estimate_issuers
  for select
  to authenticated
  using (
    public.current_hub_role() in ('admin', 'executive', 'staff')
  );

drop policy if exists "hub_estimate_issuers_write_admin" on public.hub_estimate_issuers;
create policy "hub_estimate_issuers_write_admin"
  on public.hub_estimate_issuers
  for all
  to authenticated
  using (public.is_hub_admin())
  with check (public.is_hub_admin());

insert into public.hub_estimate_issuers (
  code,
  display_name,
  representative,
  biz_no,
  address,
  biz_type,
  contact,
  is_primary,
  sort_order
)
select
  'anyplan',
  '주식회사 에니플랜',
  '조연우',
  '',
  '제주특별자치도 서귀포시 중정로 91번길 23-2',
  '사업지원·임대·정보통신 / 행사대행·장비임대·영상제작',
  '010-3800-3335  |  이메일: anyplan@me.com',
  true,
  0
where not exists (
  select 1 from public.hub_estimate_issuers where is_primary
);

-- ---------------------------------------------------------------------------
-- 견적서 본문
-- ---------------------------------------------------------------------------
create table if not exists public.hub_estimates (
  id uuid primary key default gen_random_uuid(),
  estimate_no text not null,
  title text not null,
  status public.hub_estimate_status not null default 'draft',
  visibility public.hub_visibility not null default 'internal',
  issuer_id uuid references public.hub_estimate_issuers (id) on delete set null,
  is_competitive boolean not null default false,
  source_estimate_id uuid references public.hub_estimates (id) on delete set null,
  document_id uuid references public.hub_documents (id) on delete set null,
  recipient text not null default '',
  event_name text not null default '',
  event_dates text not null default '',
  event_place text not null default '',
  quote_date text not null default '',
  overhead_rate numeric not null default 0.05,
  profit_rate numeric not null default 0.1,
  vat_rate numeric not null default 0.1,
  discount_amount bigint not null default 0,
  -- 부문별 섹션·라인·합계 스냅샷 (JSON)
  payload jsonb not null default '{}'::jsonb,
  notes text not null default '',
  total_amount bigint not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hub_estimates_title_not_blank check (char_length(trim(title)) > 0),
  constraint hub_estimates_no_not_blank check (char_length(trim(estimate_no)) > 0)
);

comment on table public.hub_estimates is
  '[에니플랜]_허브견적 — 음향·영상·조명 통합 견적 초안·발행';
comment on column public.hub_estimates.payload is
  '카탈로그 기반 부문(audio/video/lighting) 섹션·라인·요율 스냅샷';
comment on column public.hub_estimates.is_competitive is
  '대비견적(타 사업자 발행본) 여부';
comment on column public.hub_estimates.document_id is
  '발행 시 hub_documents(분류 견적) 연결';

create index if not exists hub_estimates_updated_at_idx
  on public.hub_estimates (updated_at desc);

create index if not exists hub_estimates_status_idx
  on public.hub_estimates (status, updated_at desc);

create index if not exists hub_estimates_source_idx
  on public.hub_estimates (source_estimate_id);

create or replace function public.touch_hub_estimates_updated_at()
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

drop trigger if exists hub_estimates_touch_updated_at on public.hub_estimates;
create trigger hub_estimates_touch_updated_at
  before update on public.hub_estimates
  for each row execute function public.touch_hub_estimates_updated_at();

alter table public.hub_estimates enable row level security;

grant select, insert, update, delete on table public.hub_estimates to authenticated;

drop policy if exists "hub_estimates_select" on public.hub_estimates;
create policy "hub_estimates_select"
  on public.hub_estimates
  for select
  to authenticated
  using (
    case public.current_hub_role()
      when 'partner' then visibility in ('all', 'partner') and status = 'published'
      when 'admin' then true
      when 'executive' then true
      when 'staff' then true
      else false
    end
  );

drop policy if exists "hub_estimates_insert_admin" on public.hub_estimates;
create policy "hub_estimates_insert_admin"
  on public.hub_estimates
  for insert
  to authenticated
  with check (public.is_hub_admin());

drop policy if exists "hub_estimates_update_admin" on public.hub_estimates;
create policy "hub_estimates_update_admin"
  on public.hub_estimates
  for update
  to authenticated
  using (public.is_hub_admin())
  with check (public.is_hub_admin());

drop policy if exists "hub_estimates_delete_admin" on public.hub_estimates;
create policy "hub_estimates_delete_admin"
  on public.hub_estimates
  for delete
  to authenticated
  using (public.is_hub_admin());
