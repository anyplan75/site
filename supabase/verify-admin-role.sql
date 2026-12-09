-- 에니플랜 멤버 허브 — 관리자 역할 미반영 확인용 (읽기 + 필요 시 승격)
-- Supabase Dashboard → SQL Editor → New query 에 붙여넣고 Run
-- 프로젝트: nqmbkdxjhnsccdqowwbj
--
-- 주의: SQL Editor는 auth.uid()가 null 이라 is_hub_admin()은 보통 false 입니다.
--       아래 1·2번은 조회, 3번은 승격(실행 전에 1·2 결과부터 확인).

-- 1) 로그인 계정(auth.users)과 profiles 가 같은 id 로 연결됐는지
select
  u.id as auth_id,
  u.email as auth_email,
  p.id as profile_id,
  p.email as profile_email,
  p.role as profile_role,
  (p.id is not null) as has_profile,
  (p.role = 'admin') as is_admin_row
from auth.users u
left join public.profiles p on p.id = u.id
where lower(u.email) = lower('anyplan@me.com');

-- 2) 이메일만으로 잡히는 profiles 행 (고아·중복 의심)
--    auth_id 와 profile_id 가 다르거나, 1번에 행이 없는데 여기만 admin 이면
--    이메일 기준 update 가 엉뚱한 행만 바꾼 경우입니다.
select
  p.id,
  p.email,
  p.role,
  p.updated_at,
  u.id as matching_auth_id,
  u.email as matching_auth_email
from public.profiles p
left join auth.users u on u.id = p.id
where p.email is not null
  and lower(p.email) = lower('anyplan@me.com');

-- 3) 올바른 첫 관리자 승격 — 반드시 auth.users.id 기준으로 갱신
--    (이메일만 where 하면 고아 행만 바뀌고, 실제 로그인 행은 staff 로 남을 수 있음)
update public.profiles p
set
  role = 'admin',
  email = coalesce(p.email, u.email),
  updated_at = now()
from auth.users u
where p.id = u.id
  and lower(u.email) = lower('anyplan@me.com')
returning p.id, p.email, p.role, p.updated_at;

-- 4) (선택) my_hub_profile RPC 가 배포됐는지
-- select public.my_hub_profile();  -- SQL Editor 에서는 auth.uid() null → null
