-- 허브 탭 단위 구성원 권한 (보기 / 수정)
-- 전제: profiles, hub_role, is_hub_admin(), is_hub_executive_or_admin(), current_hub_role()
-- 행이 없으면 역할 기본값. 관리자·임원이 구성원별로 덮어씀.

create table if not exists public.hub_tab_permissions (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  tab text not null
    check (tab in (
      'home',
      'notices',
      'docs',
      'schedule',
      'projects',
      'messages',
      'assistant',
      'bidding',
      'onbid',
      'estimates',
      'admin',
      'permissions'
    )),
  can_view boolean not null default false,
  can_edit boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (profile_id, tab),
  constraint hub_tab_permissions_edit_implies_view
    check (not can_edit or can_view)
);

comment on table public.hub_tab_permissions is
  '[에니플랜]_허브탭권한 — 구성원별 탭 보기/수정 (없으면 역할 기본값)';
comment on column public.hub_tab_permissions.tab is
  '허브 탭 키: home/notices/docs/schedule/projects/messages/assistant/bidding/onbid/estimates/admin/permissions';
comment on column public.hub_tab_permissions.can_view is
  '탭·해당 자료 열람';
comment on column public.hub_tab_permissions.can_edit is
  '탭 안 작성·수정·삭제 (메시지 채널 쓰기는 별도)';

create index if not exists hub_tab_permissions_tab_idx
  on public.hub_tab_permissions (tab);

create or replace function public.touch_hub_tab_permissions_updated_at()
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

drop trigger if exists hub_tab_permissions_touch_updated_at
  on public.hub_tab_permissions;
create trigger hub_tab_permissions_touch_updated_at
  before update on public.hub_tab_permissions
  for each row execute function public.touch_hub_tab_permissions_updated_at();

-- 역할 기본: 보기
create or replace function public.hub_tab_default_can_view(
  p_role public.hub_role,
  p_tab text
)
returns boolean
language sql
immutable
set search_path = public
as $$
  select case p_tab
    when 'home' then true
    when 'notices' then p_role in ('admin', 'executive', 'staff')
    when 'docs' then true
    when 'schedule' then true
    when 'projects' then true
    when 'messages' then true
    when 'assistant' then true
    when 'bidding' then p_role in ('admin', 'executive', 'staff')
    when 'onbid' then p_role in ('admin', 'executive', 'staff')
    when 'estimates' then true
    when 'admin' then p_role = 'admin'
    when 'permissions' then p_role in ('admin', 'executive')
    else false
  end;
$$;

comment on function public.hub_tab_default_can_view(public.hub_role, text) is
  '[에니플랜]_탭보기기본 — 역할별 기본 보기';

-- 역할 기본: 수정
create or replace function public.hub_tab_default_can_edit(
  p_role public.hub_role,
  p_tab text
)
returns boolean
language sql
immutable
set search_path = public
as $$
  select case
    when p_role = 'admin' then p_tab in (
      'notices', 'docs', 'schedule', 'projects', 'messages',
      'assistant', 'bidding', 'onbid', 'estimates', 'admin', 'permissions'
    )
    when p_role = 'executive' then p_tab in (
      'schedule', 'projects', 'permissions'
    )
    else false
  end;
$$;

comment on function public.hub_tab_default_can_edit(public.hub_role, text) is
  '[에니플랜]_탭수정기본 — 역할별 기본 수정';

create or replace function public.can_view_hub_tab(p_tab text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null then false
    when exists (
      select 1
      from public.hub_tab_permissions t
      where t.profile_id = auth.uid()
        and t.tab = p_tab
    ) then (
      select t.can_view
      from public.hub_tab_permissions t
      where t.profile_id = auth.uid()
        and t.tab = p_tab
    )
    else public.hub_tab_default_can_view(public.current_hub_role(), p_tab)
  end;
$$;

create or replace function public.can_edit_hub_tab(p_tab text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null then false
    when exists (
      select 1
      from public.hub_tab_permissions t
      where t.profile_id = auth.uid()
        and t.tab = p_tab
    ) then (
      select t.can_edit
      from public.hub_tab_permissions t
      where t.profile_id = auth.uid()
        and t.tab = p_tab
    )
    else public.hub_tab_default_can_edit(public.current_hub_role(), p_tab)
  end;
$$;

revoke all on function public.hub_tab_default_can_view(public.hub_role, text) from public;
grant execute on function public.hub_tab_default_can_view(public.hub_role, text) to authenticated;

revoke all on function public.hub_tab_default_can_edit(public.hub_role, text) from public;
grant execute on function public.hub_tab_default_can_edit(public.hub_role, text) to authenticated;

revoke all on function public.can_view_hub_tab(text) from public;
grant execute on function public.can_view_hub_tab(text) to authenticated;

revoke all on function public.can_edit_hub_tab(text) from public;
grant execute on function public.can_edit_hub_tab(text) to authenticated;

comment on function public.can_view_hub_tab(text) is
  '[에니플랜]_탭보기 — 구성원 덮어쓰기 또는 역할 기본';
comment on function public.can_edit_hub_tab(text) is
  '[에니플랜]_탭수정 — 구성원 덮어쓰기 또는 역할 기본';

-- 내 탭 권한 한 번에 (네비용)
create or replace function public.my_hub_tab_permissions()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r public.hub_role;
  tabs text[] := array[
    'home','notices','docs','schedule','projects','messages',
    'assistant','bidding','onbid','estimates','admin','permissions'
  ];
  t text;
  out jsonb := '{}'::jsonb;
  ov record;
begin
  if auth.uid() is null then
    return out;
  end if;

  r := public.current_hub_role();
  if r is null then
    return out;
  end if;

  foreach t in array tabs loop
    out := out || jsonb_build_object(
      t,
      jsonb_build_object(
        'can_view', public.hub_tab_default_can_view(r, t),
        'can_edit', public.hub_tab_default_can_edit(r, t),
        'is_override', false
      )
    );
  end loop;

  for ov in
    select tab, can_view, can_edit
    from public.hub_tab_permissions
    where profile_id = auth.uid()
  loop
    out := out || jsonb_build_object(
      ov.tab,
      jsonb_build_object(
        'can_view', ov.can_view,
        'can_edit', ov.can_edit,
        'is_override', true
      )
    );
  end loop;

  return out;
end;
$$;

revoke all on function public.my_hub_tab_permissions() from public;
grant execute on function public.my_hub_tab_permissions() to authenticated;

comment on function public.my_hub_tab_permissions() is
  '[에니플랜]_내탭권한 — 기본+덮어쓰기 jsonb';

alter table public.hub_tab_permissions enable row level security;

grant select, insert, update, delete on table public.hub_tab_permissions to authenticated;

-- 본인 읽기
drop policy if exists "hub_tab_permissions_select_own" on public.hub_tab_permissions;
create policy "hub_tab_permissions_select_own"
  on public.hub_tab_permissions
  for select
  to authenticated
  using (profile_id = auth.uid());

-- 관리자·임원 전체 읽기
drop policy if exists "hub_tab_permissions_select_managers" on public.hub_tab_permissions;
create policy "hub_tab_permissions_select_managers"
  on public.hub_tab_permissions
  for select
  to authenticated
  using (public.is_hub_executive_or_admin());

-- 쓰기: 관리자·임원만 (자기 잠금 방지 — 역할로만 게이트)
drop policy if exists "hub_tab_permissions_insert_managers" on public.hub_tab_permissions;
create policy "hub_tab_permissions_insert_managers"
  on public.hub_tab_permissions
  for insert
  to authenticated
  with check (public.is_hub_executive_or_admin());

drop policy if exists "hub_tab_permissions_update_managers" on public.hub_tab_permissions;
create policy "hub_tab_permissions_update_managers"
  on public.hub_tab_permissions
  for update
  to authenticated
  using (public.is_hub_executive_or_admin())
  with check (public.is_hub_executive_or_admin());

drop policy if exists "hub_tab_permissions_delete_managers" on public.hub_tab_permissions;
create policy "hub_tab_permissions_delete_managers"
  on public.hub_tab_permissions
  for delete
  to authenticated
  using (public.is_hub_executive_or_admin());

-- ---------- 기존 자료 RLS에 탭 보기/수정 강제 ----------

-- 공지
drop policy if exists "notices_select_authenticated" on public.notices;
create policy "notices_select_authenticated"
  on public.notices
  for select
  to authenticated
  using (
    public.can_view_hub_tab('notices')
    and case public.current_hub_role()
      when 'partner' then audience in ('all', 'partner')
      when 'admin' then true
      when 'executive' then true
      when 'staff' then true
      else false
    end
  );

drop policy if exists "notices_insert_admin" on public.notices;
create policy "notices_insert_admin"
  on public.notices
  for insert
  to authenticated
  with check (public.can_edit_hub_tab('notices'));

drop policy if exists "notices_update_admin" on public.notices;
create policy "notices_update_admin"
  on public.notices
  for update
  to authenticated
  using (public.can_edit_hub_tab('notices'))
  with check (public.can_edit_hub_tab('notices'));

drop policy if exists "notices_delete_admin" on public.notices;
create policy "notices_delete_admin"
  on public.notices
  for delete
  to authenticated
  using (public.can_edit_hub_tab('notices'));

-- 문서
drop policy if exists "hub_documents_select" on public.hub_documents;
create policy "hub_documents_select"
  on public.hub_documents
  for select
  to authenticated
  using (
    public.can_view_hub_tab('docs')
    and case public.current_hub_role()
      when 'partner' then visibility in ('all', 'partner')
      when 'admin' then true
      when 'executive' then true
      when 'staff' then true
      else false
    end
  );

drop policy if exists "hub_documents_insert_admin" on public.hub_documents;
create policy "hub_documents_insert_admin"
  on public.hub_documents
  for insert
  to authenticated
  with check (public.can_edit_hub_tab('docs'));

drop policy if exists "hub_documents_update_admin" on public.hub_documents;
create policy "hub_documents_update_admin"
  on public.hub_documents
  for update
  to authenticated
  using (public.can_edit_hub_tab('docs'))
  with check (public.can_edit_hub_tab('docs'));

drop policy if exists "hub_documents_delete_admin" on public.hub_documents;
create policy "hub_documents_delete_admin"
  on public.hub_documents
  for delete
  to authenticated
  using (public.can_edit_hub_tab('docs'));

-- 견적 (탭 estimates; 없으면 docs와 동일하게 보기)
drop policy if exists "hub_estimates_select" on public.hub_estimates;
create policy "hub_estimates_select"
  on public.hub_estimates
  for select
  to authenticated
  using (
    public.can_view_hub_tab('estimates')
    and case public.current_hub_role()
      when 'partner' then visibility in ('all', 'partner') and status = 'published'
      when 'admin' then true
      when 'executive' then true
      when 'staff' then true
      else false
    end
  );

drop policy if exists "hub_estimates_insert_admin" on public.hub_estimates;
create policy "hub_estimates_insert_admin"
  on public.hub_estimates
  for insert
  to authenticated
  with check (public.can_edit_hub_tab('estimates'));

drop policy if exists "hub_estimates_update_admin" on public.hub_estimates;
create policy "hub_estimates_update_admin"
  on public.hub_estimates
  for update
  to authenticated
  using (public.can_edit_hub_tab('estimates'))
  with check (public.can_edit_hub_tab('estimates'));

drop policy if exists "hub_estimates_delete_admin" on public.hub_estimates;
create policy "hub_estimates_delete_admin"
  on public.hub_estimates
  for delete
  to authenticated
  using (public.can_edit_hub_tab('estimates'));

drop policy if exists "hub_estimate_issuers_select" on public.hub_estimate_issuers;
create policy "hub_estimate_issuers_select"
  on public.hub_estimate_issuers
  for select
  to authenticated
  using (public.can_view_hub_tab('estimates'));

drop policy if exists "hub_estimate_issuers_write_admin" on public.hub_estimate_issuers;
create policy "hub_estimate_issuers_write_admin"
  on public.hub_estimate_issuers
  for all
  to authenticated
  using (public.can_edit_hub_tab('estimates'))
  with check (public.can_edit_hub_tab('estimates'));

-- 일정·업무
drop policy if exists "hub_share_items_select" on public.hub_share_items;
create policy "hub_share_items_select"
  on public.hub_share_items
  for select
  to authenticated
  using (
    public.can_view_hub_tab('schedule')
    and public.can_see_share_item(id)
  );

drop policy if exists "hub_share_items_insert" on public.hub_share_items;
create policy "hub_share_items_insert"
  on public.hub_share_items
  for insert
  to authenticated
  with check (
    public.can_edit_hub_tab('schedule')
    and public.is_hub_executive_or_admin()
  );

drop policy if exists "hub_share_items_update" on public.hub_share_items;
create policy "hub_share_items_update"
  on public.hub_share_items
  for update
  to authenticated
  using (
    public.can_edit_hub_tab('schedule')
    and public.is_hub_executive_or_admin()
  )
  with check (
    public.can_edit_hub_tab('schedule')
    and public.is_hub_executive_or_admin()
  );

drop policy if exists "hub_share_items_delete" on public.hub_share_items;
create policy "hub_share_items_delete"
  on public.hub_share_items
  for delete
  to authenticated
  using (
    public.can_edit_hub_tab('schedule')
    and public.is_hub_executive_or_admin()
  );

-- 프로젝트
drop policy if exists "hub_projects_select" on public.hub_projects;
create policy "hub_projects_select"
  on public.hub_projects
  for select
  to authenticated
  using (
    public.can_view_hub_tab('projects')
    and (
      public.is_hub_executive_or_admin()
      or public.is_hub_project_member(id)
    )
  );

drop policy if exists "hub_projects_insert_admin" on public.hub_projects;
create policy "hub_projects_insert_admin"
  on public.hub_projects
  for insert
  to authenticated
  with check (
    public.can_edit_hub_tab('projects')
    and public.is_hub_admin()
  );

drop policy if exists "hub_projects_update_managers" on public.hub_projects;
create policy "hub_projects_update_managers"
  on public.hub_projects
  for update
  to authenticated
  using (
    public.can_edit_hub_tab('projects')
    and public.is_hub_executive_or_admin()
  )
  with check (
    public.can_edit_hub_tab('projects')
    and public.is_hub_executive_or_admin()
  );

drop policy if exists "hub_projects_delete_admin" on public.hub_projects;
create policy "hub_projects_delete_admin"
  on public.hub_projects
  for delete
  to authenticated
  using (
    public.can_edit_hub_tab('projects')
    and public.is_hub_admin()
  );

-- 입찰·온비드 접근 함수에 탭 보기 결합
create or replace function public.can_access_hub_bidding()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.can_view_hub_tab('bidding')
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role in ('admin', 'executive', 'staff')
    );
$$;

comment on function public.can_access_hub_bidding() is
  '[에니플랜]_입찰접근 — 사내 역할 + 입찰 탭 보기';

-- 온비드는 동일 역할 함수를 쓰되, 탭은 onbid. 별도 헬퍼.
create or replace function public.can_access_hub_onbid()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.can_view_hub_tab('onbid')
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role in ('admin', 'executive', 'staff')
    );
$$;

revoke all on function public.can_access_hub_onbid() from public;
grant execute on function public.can_access_hub_onbid() to authenticated;

comment on function public.can_access_hub_onbid() is
  '[에니플랜]_온비드접근 — 사내 역할 + 온비드 탭 보기';

-- 온비드 정책만 onbid 헬퍼로 교체 (입찰 테이블은 can_access_hub_bidding 유지)
drop policy if exists "hub_onbid_settings_select" on public.hub_onbid_settings;
create policy "hub_onbid_settings_select"
  on public.hub_onbid_settings
  for select
  to authenticated
  using (public.can_access_hub_onbid());

drop policy if exists "hub_onbid_settings_upsert_admin" on public.hub_onbid_settings;
create policy "hub_onbid_settings_upsert_admin"
  on public.hub_onbid_settings
  for all
  to authenticated
  using (public.can_edit_hub_tab('onbid') and public.is_hub_admin())
  with check (public.can_edit_hub_tab('onbid') and public.is_hub_admin());

drop policy if exists "hub_onbid_items_select" on public.hub_onbid_items;
create policy "hub_onbid_items_select"
  on public.hub_onbid_items
  for select
  to authenticated
  using (public.can_access_hub_onbid());

drop policy if exists "hub_onbid_items_write_staff" on public.hub_onbid_items;
create policy "hub_onbid_items_write_staff"
  on public.hub_onbid_items
  for all
  to authenticated
  using (public.can_access_hub_onbid())
  with check (public.can_access_hub_onbid());

-- 입찰 설정 쓰기에 탭 수정
drop policy if exists "hub_bid_settings_upsert_admin" on public.hub_bid_settings;
create policy "hub_bid_settings_upsert_admin"
  on public.hub_bid_settings
  for all
  to authenticated
  using (public.can_edit_hub_tab('bidding') and public.is_hub_admin())
  with check (public.can_edit_hub_tab('bidding') and public.is_hub_admin());

-- Storage hub-docs: 탭 보기/수정과 맞춤
drop policy if exists "hub_docs_storage_select" on storage.objects;
create policy "hub_docs_storage_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'hub-docs'
    and public.can_view_hub_tab('docs')
    and exists (
      select 1
      from public.hub_documents d
      where d.id::text = (storage.foldername(name))[1]
        and case public.current_hub_role()
          when 'partner' then d.visibility in ('all', 'partner')
          when 'admin' then true
          when 'executive' then true
          when 'staff' then true
          else false
        end
    )
  );

drop policy if exists "hub_docs_storage_insert_admin" on storage.objects;
create policy "hub_docs_storage_insert_admin"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'hub-docs'
    and public.can_edit_hub_tab('docs')
  );

drop policy if exists "hub_docs_storage_update_admin" on storage.objects;
create policy "hub_docs_storage_update_admin"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'hub-docs'
    and public.can_edit_hub_tab('docs')
  )
  with check (
    bucket_id = 'hub-docs'
    and public.can_edit_hub_tab('docs')
  );

drop policy if exists "hub_docs_storage_delete_admin" on storage.objects;
create policy "hub_docs_storage_delete_admin"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'hub-docs'
    and public.can_edit_hub_tab('docs')
  );
