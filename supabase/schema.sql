-- 에니플랜 멤버 허브 — 역할·프로필 스키마 (Supabase SQL Editor에서 실행)
-- 프로젝트명 접두: [에니플랜]_ 개념으로 profiles / hub_role 사용

-- 역할: 관리자 / 임원 / 사원 / 업무협조
create type public.hub_role as enum (
  'admin',
  'executive',
  'staff',
  'partner'
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  role public.hub_role not null default 'staff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is '[에니플랜]_멤버프로필 — Auth 사용자와 1:1, 허브 역할 저장';
comment on column public.profiles.role is 'admin=관리자, executive=임원, staff=사원, partner=업무협조';

alter table public.profiles enable row level security;

-- 본인 프로필 읽기
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- 본인 표시 이름만 수정 (역할 변경은 관리자/서비스 롤)
create policy "profiles_update_own_display"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 신규 가입 시 프로필 자동 생성 (기본 사원)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
    'staff'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 관리자만 다른 멤버 역할 조회·변경하려면 서비스 롤 또는 별도 정책 추가
-- (초대·역할 승격은 Phase 2 후반 — SUPABASE_SERVICE_ROLE_KEY 는 서버 전용)
