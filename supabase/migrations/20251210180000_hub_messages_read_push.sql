-- [에니플랜]_메시지 읽음·Web Push 구독
-- 적용: npm run db:push / GitHub Action (SQL Editor Run 금지)
-- 전제: hub_channels / hub_channel_members / hub_messages / is_hub_channel_member

-- 멤버가 본인 last_read_at 갱신 가능
drop policy if exists "hub_channel_members_update_own" on public.hub_channel_members;
create policy "hub_channel_members_update_own"
  on public.hub_channel_members
  for update
  to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

-- 채널 읽음 표시 RPC
create or replace function public.mark_hub_channel_read(p_channel_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if not public.is_hub_channel_member(p_channel_id) then
    raise exception 'not a channel member';
  end if;

  update public.hub_channel_members
  set last_read_at = v_now
  where channel_id = p_channel_id
    and profile_id = auth.uid();

  return v_now;
end;
$$;

revoke all on function public.mark_hub_channel_read(uuid) from public;
grant execute on function public.mark_hub_channel_read(uuid) to authenticated;

comment on function public.mark_hub_channel_read(uuid) is
  '[에니플랜]_채널읽음 — 현재 사용자 last_read_at = now()';

-- Web Push 구독
create table if not exists public.hub_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hub_push_subscriptions_endpoint_not_blank
    check (char_length(trim(endpoint)) > 0),
  constraint hub_push_subscriptions_endpoint_unique unique (endpoint)
);

comment on table public.hub_push_subscriptions is
  '[에니플랜]_허브푸시구독 — PWA Web Push endpoint';

create index if not exists hub_push_subscriptions_profile_idx
  on public.hub_push_subscriptions (profile_id);

create or replace function public.touch_hub_push_subscriptions_updated_at()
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

drop trigger if exists hub_push_subscriptions_touch_updated_at
  on public.hub_push_subscriptions;
create trigger hub_push_subscriptions_touch_updated_at
  before update on public.hub_push_subscriptions
  for each row execute function public.touch_hub_push_subscriptions_updated_at();

alter table public.hub_push_subscriptions enable row level security;

grant select, insert, update, delete on table public.hub_push_subscriptions
  to authenticated;

drop policy if exists "hub_push_subscriptions_select_own"
  on public.hub_push_subscriptions;
create policy "hub_push_subscriptions_select_own"
  on public.hub_push_subscriptions
  for select
  to authenticated
  using (profile_id = auth.uid());

drop policy if exists "hub_push_subscriptions_insert_own"
  on public.hub_push_subscriptions;
create policy "hub_push_subscriptions_insert_own"
  on public.hub_push_subscriptions
  for insert
  to authenticated
  with check (profile_id = auth.uid());

drop policy if exists "hub_push_subscriptions_update_own"
  on public.hub_push_subscriptions;
create policy "hub_push_subscriptions_update_own"
  on public.hub_push_subscriptions
  for update
  to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

drop policy if exists "hub_push_subscriptions_delete_own"
  on public.hub_push_subscriptions;
create policy "hub_push_subscriptions_delete_own"
  on public.hub_push_subscriptions
  for delete
  to authenticated
  using (profile_id = auth.uid());

-- 메시지 전송 후 서버가 다른 멤버 구독을 읽기 위한 RPC (본인 제외)
create or replace function public.hub_push_targets_for_channel(p_channel_id uuid)
returns table (
  profile_id uuid,
  endpoint text,
  p256dh text,
  auth text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.profile_id,
    s.endpoint,
    s.p256dh,
    s.auth
  from public.hub_push_subscriptions s
  join public.hub_channel_members m
    on m.profile_id = s.profile_id
   and m.channel_id = p_channel_id
  where public.is_hub_channel_member(p_channel_id)
    and s.profile_id <> auth.uid();
$$;

revoke all on function public.hub_push_targets_for_channel(uuid) from public;
grant execute on function public.hub_push_targets_for_channel(uuid) to authenticated;

comment on function public.hub_push_targets_for_channel(uuid) is
  '[에니플랜]_채널푸시대상 — 채널 멤버(본인 제외) Web Push 구독';
