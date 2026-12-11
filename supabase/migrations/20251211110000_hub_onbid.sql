-- [에니플랜]_온비드 공매·불용품 허브 (나라장터 hub_bid_* 와 독립)
-- 적용: npm run db:push / GitHub Action (SQL Editor Run 금지)
-- 전제: profiles, can_access_hub_bidding() (동일 역할: admin/executive/staff)

do $$
begin
  create type public.hub_onbid_status as enum (
    'new',
    'watch',
    'upcoming',
    'excluded'
  );
exception
  when duplicate_object then null;
end $$;

comment on type public.hub_onbid_status is
  'new=신규, watch=관심, upcoming=입찰예정, excluded=제외';

create table if not exists public.hub_onbid_settings (
  id integer primary key default 1 check (id = 1),
  -- 시·도명(lctnSdnm). 기본 제주특별자치도. 빈 배열=전국
  regions text[] not null default array['제주특별자치도']::text[],
  keywords text[] not null default '{}'::text[],
  exclude_keywords text[] not null default '{}'::text[],
  -- movable | vehicle | disuse
  sources text[] not null default array['movable', 'vehicle']::text[],
  -- 재산유형코드(prptDivCd) 콤마 조인용 목록
  prpt_div_cds text[] not null default array['0004', '0010', '0005', '0002']::text[],
  -- 수의계약 가능 여부 조회값 (기본 N)
  pvct_trgt_yn text not null default 'N'
    check (pvct_trgt_yn in ('Y', 'N')),
  last_collect_at timestamptz,
  last_collect_ok boolean,
  last_collect_message text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

comment on table public.hub_onbid_settings is
  '[에니플랜]_온비드수집설정 — 지역·키워드·소스 (싱글톤 id=1)';
comment on column public.hub_onbid_settings.regions is
  'lctnSdnm 필터. 기본 제주특별자치도. 비우면 전국';
comment on column public.hub_onbid_settings.keywords is
  '물건명 관심 키워드(부분일치). 비우면 전부 저장 후 초특가·제외만 적용';
comment on column public.hub_onbid_settings.exclude_keywords is
  '물건명에 포함되면 저장 제외';
comment on column public.hub_onbid_settings.sources is
  'movable=동산, vehicle=차량, disuse=정부재산 불용품(선택)';
comment on column public.hub_onbid_settings.prpt_div_cds is
  'API prptDivCd 목록 (0004 불용품, 0010 국유재산 등)';

alter table public.hub_onbid_settings enable row level security;

grant select, insert, update on table public.hub_onbid_settings to authenticated;

drop policy if exists "hub_onbid_settings_select" on public.hub_onbid_settings;
create policy "hub_onbid_settings_select"
  on public.hub_onbid_settings
  for select
  to authenticated
  using (public.can_access_hub_bidding());

drop policy if exists "hub_onbid_settings_upsert_admin" on public.hub_onbid_settings;
create policy "hub_onbid_settings_upsert_admin"
  on public.hub_onbid_settings
  for all
  to authenticated
  using (public.is_hub_admin())
  with check (public.is_hub_admin());

insert into public.hub_onbid_settings (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.hub_onbid_items (
  id uuid primary key default gen_random_uuid(),
  -- 동산/차량: cltrMngNo + pbctCdtnNo. 불용품: cltr_mng_no=astNo, pbct_cdtn_no=''
  cltr_mng_no text not null,
  pbct_cdtn_no text not null default '',
  source text not null
    check (source in ('movable', 'vehicle', 'disuse')),
  title text not null default '',
  category_label text not null default '',
  org_nm text not null default '',
  region_label text not null default '',
  prpt_div_cd text not null default '',
  prpt_div_nm text not null default '',
  apsl_evl_amt numeric,
  lowst_bid_prc numeric,
  lowst_bid_prc_text text not null default '',
  bid_ratio numeric,
  usbd_nft integer not null default 0,
  pbct_nsq integer,
  bid_begin_at timestamptz,
  bid_end_at timestamptz,
  pbct_stat_cd text not null default '',
  pbct_stat_nm text not null default '',
  detail_url text not null default '',
  is_super_deal boolean not null default false,
  status public.hub_onbid_status not null default 'new',
  assignee_memo text not null default '',
  content_hash text not null default '',
  raw_snapshot jsonb not null default '{}'::jsonb,
  collected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cltr_mng_no, pbct_cdtn_no)
);

comment on table public.hub_onbid_items is
  '[에니플랜]_온비드공매물건 — 동산·차량·(선택)불용품 수집분';
comment on column public.hub_onbid_items.cltr_mng_no is 'API cltrMngNo (불용품은 astNo)';
comment on column public.hub_onbid_items.pbct_cdtn_no is 'API pbctCdtnNo (불용품은 빈 문자열)';
comment on column public.hub_onbid_items.apsl_evl_amt is '감정평가금액 apslEvlAmt';
comment on column public.hub_onbid_items.lowst_bid_prc is '최저입찰가(수치 파싱). 실패 시 null';
comment on column public.hub_onbid_items.bid_ratio is '최저가/감정가 (0~1). 초특가 판정용';
comment on column public.hub_onbid_items.usbd_nft is '유찰횟수';
comment on column public.hub_onbid_items.pbct_nsq is '공매 회차';
comment on column public.hub_onbid_items.is_super_deal is
  '초특가: 비율≤0.5 또는 유찰≥2';

create index if not exists hub_onbid_items_status_end_idx
  on public.hub_onbid_items (status, bid_end_at nulls last);

create index if not exists hub_onbid_items_super_deal_idx
  on public.hub_onbid_items (is_super_deal)
  where is_super_deal = true;

create index if not exists hub_onbid_items_collected_idx
  on public.hub_onbid_items (collected_at desc);

create index if not exists hub_onbid_items_region_idx
  on public.hub_onbid_items (region_label);

alter table public.hub_onbid_items enable row level security;

grant select, insert, update, delete on table public.hub_onbid_items to authenticated;

drop policy if exists "hub_onbid_items_select" on public.hub_onbid_items;
create policy "hub_onbid_items_select"
  on public.hub_onbid_items
  for select
  to authenticated
  using (public.can_access_hub_bidding());

drop policy if exists "hub_onbid_items_write_staff" on public.hub_onbid_items;
create policy "hub_onbid_items_write_staff"
  on public.hub_onbid_items
  for all
  to authenticated
  using (public.can_access_hub_bidding())
  with check (public.can_access_hub_bidding());
