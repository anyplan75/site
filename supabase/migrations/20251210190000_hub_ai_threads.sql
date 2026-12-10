-- [에니플랜]_AI 비서 대화 이력
-- 적용: npm run db:push / GitHub Action (SQL Editor Run 금지)
-- 전제: profiles, hub_ai_turns, is_hub_admin()

create table if not exists public.hub_ai_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default '새 대화',
  task text not null default 'chat'
    check (task in ('chat', 'draft_notice', 'schedule', 'summary')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hub_ai_threads_title_not_blank check (char_length(trim(title)) > 0)
);

comment on table public.hub_ai_threads is
  '[에니플랜]_AI대화스레드 — 멤버별 AI 비서 대화';

create index if not exists hub_ai_threads_user_updated_idx
  on public.hub_ai_threads (user_id, updated_at desc);

create or replace function public.touch_hub_ai_threads_updated_at()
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

drop trigger if exists hub_ai_threads_touch_updated_at on public.hub_ai_threads;
create trigger hub_ai_threads_touch_updated_at
  before update on public.hub_ai_threads
  for each row execute function public.touch_hub_ai_threads_updated_at();

create table if not exists public.hub_ai_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.hub_ai_threads (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  provider text not null default '',
  model text not null default '',
  created_at timestamptz not null default now(),
  constraint hub_ai_messages_content_not_blank check (char_length(trim(content)) > 0),
  constraint hub_ai_messages_content_max check (char_length(content) <= 20000)
);

comment on table public.hub_ai_messages is
  '[에니플랜]_AI대화메시지 — 스레드 안 user/assistant 메시지';

create index if not exists hub_ai_messages_thread_created_idx
  on public.hub_ai_messages (thread_id, created_at asc);

-- hub_ai_turns 에 스레드 연결(선택)
alter table public.hub_ai_turns
  add column if not exists thread_id uuid references public.hub_ai_threads (id)
    on delete set null;

create index if not exists hub_ai_turns_thread_id_idx
  on public.hub_ai_turns (thread_id);

alter table public.hub_ai_threads enable row level security;
alter table public.hub_ai_messages enable row level security;

grant select, insert, update, delete on table public.hub_ai_threads to authenticated;
grant select, insert, delete on table public.hub_ai_messages to authenticated;

drop policy if exists "hub_ai_threads_select" on public.hub_ai_threads;
create policy "hub_ai_threads_select"
  on public.hub_ai_threads
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_hub_admin());

drop policy if exists "hub_ai_threads_insert" on public.hub_ai_threads;
create policy "hub_ai_threads_insert"
  on public.hub_ai_threads
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "hub_ai_threads_update" on public.hub_ai_threads;
create policy "hub_ai_threads_update"
  on public.hub_ai_threads
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "hub_ai_threads_delete" on public.hub_ai_threads;
create policy "hub_ai_threads_delete"
  on public.hub_ai_threads
  for delete
  to authenticated
  using (user_id = auth.uid() or public.is_hub_admin());

drop policy if exists "hub_ai_messages_select" on public.hub_ai_messages;
create policy "hub_ai_messages_select"
  on public.hub_ai_messages
  for select
  to authenticated
  using (
    exists (
      select 1 from public.hub_ai_threads t
      where t.id = thread_id
        and (t.user_id = auth.uid() or public.is_hub_admin())
    )
  );

drop policy if exists "hub_ai_messages_insert" on public.hub_ai_messages;
create policy "hub_ai_messages_insert"
  on public.hub_ai_messages
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.hub_ai_threads t
      where t.id = thread_id
        and t.user_id = auth.uid()
    )
  );

drop policy if exists "hub_ai_messages_delete" on public.hub_ai_messages;
create policy "hub_ai_messages_delete"
  on public.hub_ai_messages
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.hub_ai_threads t
      where t.id = thread_id
        and (t.user_id = auth.uid() or public.is_hub_admin())
    )
  );

-- 메시지 추가 시 스레드 updated_at
create or replace function public.bump_hub_ai_thread_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.hub_ai_threads
  set updated_at = now()
  where id = new.thread_id;
  return new;
end;
$$;

drop trigger if exists hub_ai_messages_bump_thread on public.hub_ai_messages;
create trigger hub_ai_messages_bump_thread
  after insert on public.hub_ai_messages
  for each row execute function public.bump_hub_ai_thread_on_message();
