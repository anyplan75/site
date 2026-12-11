-- [에니플랜]_나라장터 입찰 허브 (PR1: 수집·대시보드)
-- 적용: npm run db:push / GitHub Action (SQL Editor Run 금지)
-- 전제: profiles, is_hub_admin()
-- 민감 고정서류(사업자등록증·통장 등) 컬럼/버킷 없음 — 로컬 assembler 전용

create or replace function public.can_access_hub_bidding()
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
      and p.role in ('admin', 'executive', 'staff')
  );
$$;

comment on function public.can_access_hub_bidding() is
  '[에니플랜]_입찰메뉴접근 — 관리자·임원·사원만 (파트너 제외)';

revoke all on function public.can_access_hub_bidding() from public;
grant execute on function public.can_access_hub_bidding() to authenticated;

do $$
begin
  create type public.hub_bid_status as enum (
    'new',
    'watch',
    'join',
    'submitted',
    'excluded'
  );
exception
  when duplicate_object then null;
end $$;

comment on type public.hub_bid_status is
  'new=신규, watch=관심, join=참여선택, submitted=제출완료, excluded=제외';

create table if not exists public.hub_bid_settings (
  id integer primary key default 1 check (id = 1),
  regions text[] not null default '{}'::text[],
  keywords text[] not null default '{}'::text[],
  exclude_keywords text[] not null default '{}'::text[],
  biz_types text[] not null default array['servc', 'thng']::text[],
  lookback_days integer not null default 7
    check (lookback_days >= 1 and lookback_days <= 7),
  last_collect_at timestamptz,
  last_collect_ok boolean,
  last_collect_message text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

comment on table public.hub_bid_settings is
  '[에니플랜]_입찰수집설정 — 지역·키워드·제외·업무구분 (싱글톤 id=1)';
comment on column public.hub_bid_settings.regions is
  '참가제한지역코드(prtcptLmtRgnCd) 목록. 비우면 전국 조회';
comment on column public.hub_bid_settings.keywords is
  '입찰공고명(bidNtceNm) 부분검색 키워드';
comment on column public.hub_bid_settings.exclude_keywords is
  '공고명에 포함되면 저장 제외';
comment on column public.hub_bid_settings.biz_types is
  'servc|thng|cnstwk|frgcpt|etc — PPSSrch 오퍼레이션 선택';

alter table public.hub_bid_settings enable row level security;

grant select, insert, update on table public.hub_bid_settings to authenticated;

drop policy if exists "hub_bid_settings_select" on public.hub_bid_settings;
create policy "hub_bid_settings_select"
  on public.hub_bid_settings
  for select
  to authenticated
  using (public.can_access_hub_bidding());

drop policy if exists "hub_bid_settings_upsert_admin" on public.hub_bid_settings;
create policy "hub_bid_settings_upsert_admin"
  on public.hub_bid_settings
  for all
  to authenticated
  using (public.is_hub_admin())
  with check (public.is_hub_admin());

insert into public.hub_bid_settings (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.hub_bid_notices (
  id uuid primary key default gen_random_uuid(),
  bid_ntce_no text not null,
  bid_ntce_ord text not null default '000',
  biz_type text not null
    check (biz_type in ('servc', 'thng', 'cnstwk', 'frgcpt', 'etc')),
  title text not null default '',
  ntce_instt_nm text not null default '',
  dminstt_nm text not null default '',
  region_label text not null default '',
  budget_amount numeric,
  presmpt_price numeric,
  bid_ntce_dt timestamptz,
  bid_clse_dt timestamptz,
  openg_dt timestamptz,
  detail_url text not null default '',
  notice_url text not null default '',
  ntce_kind_nm text not null default '',
  bid_methd_nm text not null default '',
  cntrct_cncls_mthd_nm text not null default '',
  status public.hub_bid_status not null default 'new',
  assignee_memo text not null default '',
  content_hash text not null default '',
  raw_snapshot jsonb not null default '{}'::jsonb,
  collected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bid_ntce_no, bid_ntce_ord, biz_type)
);

comment on table public.hub_bid_notices is
  '[에니플랜]_입찰공고 — BidPublicInfoService02 PPSSrch 수집분';
comment on column public.hub_bid_notices.bid_ntce_no is 'API bidNtceNo';
comment on column public.hub_bid_notices.bid_ntce_ord is 'API bidNtceOrd';
comment on column public.hub_bid_notices.budget_amount is 'API asignBdgtAmt (없으면 presmptPrce)';
comment on column public.hub_bid_notices.presmpt_price is 'API presmptPrce';
comment on column public.hub_bid_notices.detail_url is 'API bidNtceDtlUrl';
comment on column public.hub_bid_notices.notice_url is 'API bidNtceUrl';

create index if not exists hub_bid_notices_status_clse_idx
  on public.hub_bid_notices (status, bid_clse_dt nulls last);

create index if not exists hub_bid_notices_collected_idx
  on public.hub_bid_notices (collected_at desc);

alter table public.hub_bid_notices enable row level security;

grant select, insert, update on table public.hub_bid_notices to authenticated;

drop policy if exists "hub_bid_notices_select" on public.hub_bid_notices;
create policy "hub_bid_notices_select"
  on public.hub_bid_notices
  for select
  to authenticated
  using (public.can_access_hub_bidding());

drop policy if exists "hub_bid_notices_write_staff" on public.hub_bid_notices;
create policy "hub_bid_notices_write_staff"
  on public.hub_bid_notices
  for all
  to authenticated
  using (public.can_access_hub_bidding())
  with check (public.can_access_hub_bidding());
