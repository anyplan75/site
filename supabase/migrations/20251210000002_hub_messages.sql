-- 자동 적용용 메시지(DM·그룹) 마이그레이션 (SQL Editor Run 불필요)
-- 원본: supabase/messages.sql
-- 전제: 20251210000001_hub_baseline (profiles / hub_role / is_hub_admin)

-- 에니플랜 멤버 허브 — DM·그룹 메시지
-- 전제: profiles / hub_role / is_hub_admin() (schema.sql 또는 admin-rls.sql)
-- 준님: SQL Editor에서 Run. SERVICE_ROLE 불필요.
--
-- 권한:
--   · 대화 상대 목록: 허브 프로필이 있는 로그인 멤버 (partner 포함) — hub_message_directory RPC
--   · 채널·메시지 읽기/쓰기: 해당 채널 멤버만
--   · DM 생성: ensure_dm_channel(other_id) RPC
--   · 그룹 생성·멤버 추가: 허브 멤버 전원
--   · 메시지 수정·삭제: 작성자 본인 또는 관리자
-- Realtime: hub_messages 를 supabase_realtime publication 에 추가

-- 채널 (DM 또는 그룹)
create table if not exists public.hub_channels (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('dm', 'group')),
  title text not null default '',
  -- DM 전용: 두 profile id 를 정렬해 이어 붙인 고유 키 (중복 DM 방지)
  dm_key text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hub_channels_dm_key_shape check (
    (kind = 'dm' and dm_key is not null)
    or (kind = 'group' and dm_key is null)
  ),
  constraint hub_channels_group_title check (
    kind = 'dm'
    or char_length(trim(title)) > 0
  )
);

comment on table public.hub_channels is
  '[에니플랜]_메시지채널 — DM(dm) 또는 그룹(group)';
comment on column public.hub_channels.dm_key is
  'DM 고유키: 작은 uuid|큰 uuid';

create unique index if not exists hub_channels_dm_key_uidx
  on public.hub_channels (dm_key)
  where dm_key is not null;

create index if not exists hub_channels_updated_idx
  on public.hub_channels (updated_at desc);

-- 채널 멤버
create table if not exists public.hub_channel_members (
  channel_id uuid not null references public.hub_channels (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (channel_id, profile_id)
);

comment on table public.hub_channel_members is
  '[에니플랜]_메시지채널멤버 — 채널 참여자';

create index if not exists hub_channel_members_profile_idx
  on public.hub_channel_members (profile_id);

-- 메시지
create table if not exists public.hub_messages (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.hub_channels (id) on delete cascade,
  body text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hub_messages_body_not_blank check (char_length(trim(body)) > 0),
  constraint hub_messages_body_max check (char_length(body) <= 8000)
);

comment on table public.hub_messages is
  '[에니플랜]_허브메시지 — 채널 안 텍스트 메시지';

create index if not exists hub_messages_channel_created_idx
  on public.hub_messages (channel_id, created_at asc);

-- 허브 프로필 보유 여부
create or replace function public.is_hub_profile()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p where p.id = auth.uid()
  );
$$;

revoke all on function public.is_hub_profile() from public;
grant execute on function public.is_hub_profile() to authenticated;

comment on function public.is_hub_profile() is
  '[에니플랜]_허브멤버여부 — auth.uid() 에 profiles 행이 있는지';

-- 채널 멤버 여부
create or replace function public.is_hub_channel_member(p_channel_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.hub_channel_members m
    where m.channel_id = p_channel_id
      and m.profile_id = auth.uid()
  );
$$;

revoke all on function public.is_hub_channel_member(uuid) from public;
grant execute on function public.is_hub_channel_member(uuid) to authenticated;

comment on function public.is_hub_channel_member(uuid) is
  '[에니플랜]_채널멤버여부 — 본인이 해당 채널 멤버인지';

-- 대화 상대 디렉터리 (staff/partner도 멤버 목록을 볼 수 있게 RPC로 제공)
create or replace function public.hub_message_directory()
returns table (
  id uuid,
  email text,
  display_name text,
  role public.hub_role
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_hub_profile() then
    raise exception '허브 멤버만 대화 상대를 볼 수 있습니다.';
  end if;

  return query
  select p.id, p.email, p.display_name, p.role
  from public.profiles p
  where p.id <> auth.uid()
  order by coalesce(p.display_name, p.email, p.id::text);
end;
$$;

revoke all on function public.hub_message_directory() from public;
grant execute on function public.hub_message_directory() to authenticated;

comment on function public.hub_message_directory() is
  '[에니플랜]_메시지디렉터리 — 본인 제외 허브 멤버 목록 (DM용)';

-- DM 키 만들기
create or replace function public.hub_dm_key(a uuid, b uuid)
returns text
language sql
immutable
as $$
  select case
    when a::text < b::text then a::text || '|' || b::text
    else b::text || '|' || a::text
  end;
$$;

revoke all on function public.hub_dm_key(uuid, uuid) from public;
grant execute on function public.hub_dm_key(uuid, uuid) to authenticated;

-- DM 채널 열기(없으면 생성)
create or replace function public.ensure_dm_channel(p_other_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  key text;
  existing uuid;
  new_id uuid;
begin
  if me is null then
    raise exception '로그인이 필요합니다.';
  end if;
  if p_other_id is null or p_other_id = me then
    raise exception '대화 상대가 올바르지 않습니다.';
  end if;
  if not public.is_hub_profile() then
    raise exception '허브 멤버만 DM을 열 수 있습니다.';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_other_id) then
    raise exception '상대가 허브 멤버가 아닙니다.';
  end if;

  key := public.hub_dm_key(me, p_other_id);

  select c.id into existing
  from public.hub_channels c
  where c.dm_key = key
  limit 1;

  if existing is not null then
    return existing;
  end if;

  insert into public.hub_channels (kind, title, dm_key, created_by)
  values ('dm', '', key, me)
  returning id into new_id;

  insert into public.hub_channel_members (channel_id, profile_id)
  values
    (new_id, me),
    (new_id, p_other_id);

  return new_id;
end;
$$;

revoke all on function public.ensure_dm_channel(uuid) from public;
grant execute on function public.ensure_dm_channel(uuid) to authenticated;

comment on function public.ensure_dm_channel(uuid) is
  '[에니플랜]_DM채널보장 — 상대와 1:1 채널 id 반환(없으면 생성)';

-- 그룹 채널 생성 + 멤버 추가
create or replace function public.create_group_channel(
  p_title text,
  p_member_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  new_id uuid;
  mid uuid;
  seen uuid[] := array[]::uuid[];
begin
  if me is null or not public.is_hub_profile() then
    raise exception '허브 멤버만 그룹을 만들 수 있습니다.';
  end if;
  if p_title is null or char_length(trim(p_title)) = 0 then
    raise exception '그룹 이름이 필요합니다.';
  end if;

  insert into public.hub_channels (kind, title, dm_key, created_by)
  values ('group', trim(p_title), null, me)
  returning id into new_id;

  insert into public.hub_channel_members (channel_id, profile_id)
  values (new_id, me);
  seen := array_append(seen, me);

  if p_member_ids is not null then
    foreach mid in array p_member_ids
    loop
      if mid is null or mid = any(seen) then
        continue;
      end if;
      if not exists (select 1 from public.profiles p where p.id = mid) then
        continue;
      end if;
      insert into public.hub_channel_members (channel_id, profile_id)
      values (new_id, mid);
      seen := array_append(seen, mid);
    end loop;
  end if;

  return new_id;
end;
$$;

revoke all on function public.create_group_channel(text, uuid[]) from public;
grant execute on function public.create_group_channel(text, uuid[]) to authenticated;

comment on function public.create_group_channel(text, uuid[]) is
  '[에니플랜]_그룹채널생성 — 제목·멤버로 그룹 만들고 id 반환';

-- 채널 updated_at 터치
create or replace function public.touch_hub_channel()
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

drop trigger if exists hub_channels_touch on public.hub_channels;
create trigger hub_channels_touch
  before update on public.hub_channels
  for each row execute function public.touch_hub_channel();

create or replace function public.touch_hub_message()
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

drop trigger if exists hub_messages_touch on public.hub_messages;
create trigger hub_messages_touch
  before update on public.hub_messages
  for each row execute function public.touch_hub_message();

-- 메시지 변경 시 채널 updated_at
create or replace function public.bump_channel_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cid uuid;
begin
  cid := coalesce(new.channel_id, old.channel_id);
  update public.hub_channels
  set updated_at = now()
  where id = cid;
  return coalesce(new, old);
end;
$$;

drop trigger if exists hub_messages_bump_channel on public.hub_messages;
create trigger hub_messages_bump_channel
  after insert or update or delete on public.hub_messages
  for each row execute function public.bump_channel_on_message();

alter table public.hub_channels enable row level security;
alter table public.hub_channel_members enable row level security;
alter table public.hub_messages enable row level security;

grant select, insert, update, delete on table public.hub_channels to authenticated;
grant select, insert, update, delete on table public.hub_channel_members to authenticated;
grant select, insert, update, delete on table public.hub_messages to authenticated;

-- 채널 RLS
drop policy if exists "hub_channels_select" on public.hub_channels;
create policy "hub_channels_select"
  on public.hub_channels
  for select
  to authenticated
  using (public.is_hub_channel_member(id));

-- 직접 insert는 그룹용(본인이 created_by). DM은 ensure_dm_channel 사용 권장.
drop policy if exists "hub_channels_insert" on public.hub_channels;
create policy "hub_channels_insert"
  on public.hub_channels
  for insert
  to authenticated
  with check (
    public.is_hub_profile()
    and created_by = auth.uid()
    and kind = 'group'
  );

drop policy if exists "hub_channels_update" on public.hub_channels;
create policy "hub_channels_update"
  on public.hub_channels
  for update
  to authenticated
  using (
    public.is_hub_channel_member(id)
    and (created_by = auth.uid() or public.is_hub_admin())
  )
  with check (
    public.is_hub_channel_member(id)
    and (created_by = auth.uid() or public.is_hub_admin())
  );

drop policy if exists "hub_channels_delete" on public.hub_channels;
create policy "hub_channels_delete"
  on public.hub_channels
  for delete
  to authenticated
  using (public.is_hub_admin() or created_by = auth.uid());

-- 멤버 RLS
drop policy if exists "hub_channel_members_select" on public.hub_channel_members;
create policy "hub_channel_members_select"
  on public.hub_channel_members
  for select
  to authenticated
  using (public.is_hub_channel_member(channel_id));

drop policy if exists "hub_channel_members_insert" on public.hub_channel_members;
create policy "hub_channel_members_insert"
  on public.hub_channel_members
  for insert
  to authenticated
  with check (
    public.is_hub_profile()
    and (
      public.is_hub_admin()
      or exists (
        select 1
        from public.hub_channels c
        where c.id = channel_id
          and c.created_by = auth.uid()
      )
      or (
        profile_id = auth.uid()
        and public.is_hub_channel_member(channel_id)
      )
    )
  );

drop policy if exists "hub_channel_members_delete" on public.hub_channel_members;
create policy "hub_channel_members_delete"
  on public.hub_channel_members
  for delete
  to authenticated
  using (
    public.is_hub_admin()
    or profile_id = auth.uid()
    or exists (
      select 1
      from public.hub_channels c
      where c.id = channel_id
        and c.created_by = auth.uid()
    )
  );

-- 메시지 RLS
drop policy if exists "hub_messages_select" on public.hub_messages;
create policy "hub_messages_select"
  on public.hub_messages
  for select
  to authenticated
  using (public.is_hub_channel_member(channel_id));

drop policy if exists "hub_messages_insert" on public.hub_messages;
create policy "hub_messages_insert"
  on public.hub_messages
  for insert
  to authenticated
  with check (
    public.is_hub_channel_member(channel_id)
    and created_by = auth.uid()
  );

drop policy if exists "hub_messages_update" on public.hub_messages;
create policy "hub_messages_update"
  on public.hub_messages
  for update
  to authenticated
  using (
    created_by = auth.uid()
    or public.is_hub_admin()
  )
  with check (
    created_by = auth.uid()
    or public.is_hub_admin()
  );

drop policy if exists "hub_messages_delete" on public.hub_messages;
create policy "hub_messages_delete"
  on public.hub_messages
  for delete
  to authenticated
  using (
    created_by = auth.uid()
    or public.is_hub_admin()
  );

-- Realtime (이미 추가돼 있으면 duplicate_object 무시)
do $$
begin
  alter publication supabase_realtime add table public.hub_messages;
exception
  when duplicate_object then
    null;
  when undefined_object then
    raise notice 'supabase_realtime publication 없음 — Dashboard Realtime에서 hub_messages 수동 활성화';
end;
$$;
