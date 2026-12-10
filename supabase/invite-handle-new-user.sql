-- [참고용] 실제 적용은 supabase/migrations + npm run db:push (SQL Editor Run 금지)
-- 멤버 초대 시 user_metadata.hub_role 을 profiles.role 에 반영
-- (이미 schema.sql 최신본을 돌린 DB는 생략 가능. 구버전 handle_new_user 만 있을 때 Run)
-- Supabase SQL Editor에서 실행

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta_role text := coalesce(new.raw_user_meta_data->>'hub_role', '');
  initial_role public.hub_role := 'staff';
begin
  if meta_role in ('admin', 'executive', 'staff', 'partner') then
    initial_role := meta_role::public.hub_role;
  end if;

  insert into public.profiles (id, email, display_name, role)
  values (
    new.id,
    new.email,
    coalesce(
      new.raw_user_meta_data->>'display_name',
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    initial_role
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

comment on function public.handle_new_user() is
  '[에니플랜]_신규유저프로필 — Auth 가입 시 profiles 생성, hub_role 메타 있으면 역할 반영';
