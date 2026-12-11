-- [에니플랜]_나라장터 입찰 분석·내보내기 (PR2)
-- 적용: npm run db:push / GitHub Action
-- 민감 고정서류 파일 컬럼 없음

create table if not exists public.hub_bid_company_profile (
  id integer primary key default 1 check (id = 1),
  company_name text not null default '(주)에니플랜',
  capabilities text not null default '',
  licenses text not null default '',
  regions text not null default '',
  notes text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

comment on table public.hub_bid_company_profile is
  '[에니플랜]_입찰자격프로필 — 비민감 역량·면허·가능지역만 (고정서류 파일 금지)';

alter table public.hub_bid_company_profile enable row level security;

grant select, insert, update on table public.hub_bid_company_profile to authenticated;

drop policy if exists "hub_bid_company_profile_select" on public.hub_bid_company_profile;
create policy "hub_bid_company_profile_select"
  on public.hub_bid_company_profile
  for select
  to authenticated
  using (public.can_access_hub_bidding());

drop policy if exists "hub_bid_company_profile_admin" on public.hub_bid_company_profile;
create policy "hub_bid_company_profile_admin"
  on public.hub_bid_company_profile
  for all
  to authenticated
  using (public.is_hub_admin())
  with check (public.is_hub_admin());

insert into public.hub_bid_company_profile (id, company_name, capabilities)
values (
  1,
  '(주)에니플랜',
  '행사·홍보 영상, 미디어 사진, 음향·조명·LED 렌탈 및 설치'
)
on conflict (id) do nothing;

create table if not exists public.hub_bid_analyses (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.hub_bid_notices (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'running', 'done', 'failed')),
  extract_ok boolean not null default false,
  extract_note text not null default '',
  extracted_text text not null default '',
  attachment_meta jsonb not null default '[]'::jsonb,
  qualify_ok boolean,
  qualify_summary text not null default '',
  task_summary text not null default '',
  schedule_summary text not null default '',
  docs_checklist jsonb not null default '{}'::jsonb,
  docs_checklist_md text not null default '',
  proposal_outline text not null default '',
  proposal_draft_md text not null default '',
  provider text not null default '',
  model text not null default '',
  error text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (notice_id)
);

comment on table public.hub_bid_analyses is
  '[에니플랜]_입찰분석 — 첨부 텍스트·자격·서류3단·제안초안 (바이너리 미저장)';
comment on column public.hub_bid_analyses.docs_checklist is
  'JSON: { fixed:[], draft:[], ondemand:[] } — fixed는 로컬 매칭 힌트만';

create index if not exists hub_bid_analyses_status_idx
  on public.hub_bid_analyses (status, updated_at desc);

alter table public.hub_bid_analyses enable row level security;

grant select, insert, update on table public.hub_bid_analyses to authenticated;

drop policy if exists "hub_bid_analyses_select" on public.hub_bid_analyses;
create policy "hub_bid_analyses_select"
  on public.hub_bid_analyses
  for select
  to authenticated
  using (public.can_access_hub_bidding());

drop policy if exists "hub_bid_analyses_write" on public.hub_bid_analyses;
create policy "hub_bid_analyses_write"
  on public.hub_bid_analyses
  for all
  to authenticated
  using (public.can_access_hub_bidding())
  with check (public.can_access_hub_bidding());

create table if not exists public.hub_bid_export_tokens (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.hub_bid_notices (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  used_at timestamptz
);

comment on table public.hub_bid_export_tokens is
  '[에니플랜]_입찰내보내기토큰 — 로컬 assembler용 단기 토큰(해시만 저장)';

create index if not exists hub_bid_export_tokens_notice_idx
  on public.hub_bid_export_tokens (notice_id, expires_at desc);

alter table public.hub_bid_export_tokens enable row level security;

grant select, insert, update on table public.hub_bid_export_tokens to authenticated;

drop policy if exists "hub_bid_export_tokens_select" on public.hub_bid_export_tokens;
create policy "hub_bid_export_tokens_select"
  on public.hub_bid_export_tokens
  for select
  to authenticated
  using (public.can_access_hub_bidding());

drop policy if exists "hub_bid_export_tokens_insert" on public.hub_bid_export_tokens;
create policy "hub_bid_export_tokens_insert"
  on public.hub_bid_export_tokens
  for insert
  to authenticated
  with check (public.can_access_hub_bidding());
