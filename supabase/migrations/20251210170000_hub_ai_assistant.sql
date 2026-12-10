-- [에니플랜]_허브 AI 비서 — 사용량·호출 기록
-- 적용: npm run db:push / GitHub Action (SQL Editor Run 금지)
-- 전제: profiles, is_hub_admin()

create table if not exists public.hub_ai_turns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  task text not null
    check (task in ('chat', 'draft_notice', 'schedule', 'summary')),
  provider text not null default '',
  model text not null default '',
  prompt_chars integer not null default 0
    check (prompt_chars >= 0),
  completion_chars integer not null default 0
    check (completion_chars >= 0),
  input_tokens integer
    check (input_tokens is null or input_tokens >= 0),
  output_tokens integer
    check (output_tokens is null or output_tokens >= 0),
  ok boolean not null default true,
  error text not null default '',
  created_at timestamptz not null default now()
);

comment on table public.hub_ai_turns is
  '[에니플랜]_허브AI호출 — 멤버 허브 AI 비서 사용량·성공 여부';
comment on column public.hub_ai_turns.task is
  'chat=자유질문, draft_notice=공지초안, schedule=일정제안, summary=진행요약';

create index if not exists hub_ai_turns_created_at_idx
  on public.hub_ai_turns (created_at desc);

create index if not exists hub_ai_turns_user_id_idx
  on public.hub_ai_turns (user_id, created_at desc);

alter table public.hub_ai_turns enable row level security;

grant select, insert on table public.hub_ai_turns to authenticated;

drop policy if exists "hub_ai_turns_select" on public.hub_ai_turns;
create policy "hub_ai_turns_select"
  on public.hub_ai_turns
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_hub_admin()
  );

drop policy if exists "hub_ai_turns_insert_own" on public.hub_ai_turns;
create policy "hub_ai_turns_insert_own"
  on public.hub_ai_turns
  for insert
  to authenticated
  with check (user_id = auth.uid());
