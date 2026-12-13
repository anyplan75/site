-- 문서함 항목 단위 구성원·역할 보기/수정 권한
-- 전제: hub_documents, profiles, hub_role, can_view/can_edit_hub_tab, is_hub_admin, is_hub_executive_or_admin
-- 해당 문서에 권한 행이 없으면 기존 visibility·탭 수정 권한. 있으면면 ACL만(관리자는 예외).

create table if not exists public.hub_document_permissions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.hub_documents (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete cascade,
  role public.hub_role,
  can_view boolean not null default true,
  can_edit boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint hub_document_permissions_subject check (
    (profile_id is not null and role is null)
    or (profile_id is null and role is not null)
  ),
  constraint hub_document_permissions_edit_implies_view
    check (not can_edit or can_view)
);

comment on table public.hub_document_permissions is
  '[에니플랜]_허브문서항목권한 — 문서별 구성원 또는 역할 보기/수정';
comment on column public.hub_document_permissions.profile_id is
  '구성원 지정 시. role 과 동시에 둘 수 없음';
comment on column public.hub_document_permissions.role is
  '역할 지정 시(admin/executive/staff/partner). profile_id 와 배타';

create unique index if not exists hub_document_permissions_profile_uidx
  on public.hub_document_permissions (document_id, profile_id)
  where profile_id is not null;

create unique index if not exists hub_document_permissions_role_uidx
  on public.hub_document_permissions (document_id, role)
  where role is not null;

create index if not exists hub_document_permissions_document_idx
  on public.hub_document_permissions (document_id);

create or replace function public.touch_hub_document_permissions_updated_at()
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

drop trigger if exists hub_document_permissions_touch_updated_at
  on public.hub_document_permissions;
create trigger hub_document_permissions_touch_updated_at
  before update on public.hub_document_permissions
  for each row execute function public.touch_hub_document_permissions_updated_at();

create or replace function public.can_view_hub_document(p_document_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and public.can_view_hub_tab('docs')
    and (
      public.is_hub_executive_or_admin()
      or (
        not exists (
          select 1
          from public.hub_document_permissions p
          where p.document_id = p_document_id
        )
        and exists (
          select 1
          from public.hub_documents d
          where d.id = p_document_id
            and case public.current_hub_role()
              when 'partner' then d.visibility in ('all', 'partner')
              when 'admin' then true
              when 'executive' then true
              when 'staff' then true
              else false
            end
        )
      )
      or exists (
        select 1
        from public.hub_document_permissions p
        where p.document_id = p_document_id
          and p.can_view
          and (
            p.profile_id = auth.uid()
            or p.role = public.current_hub_role()
          )
      )
    );
$$;

create or replace function public.can_edit_hub_document(p_document_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and public.can_view_hub_tab('docs')
    and (
      public.is_hub_admin()
      or (
        exists (
          select 1
          from public.hub_document_permissions p
          where p.document_id = p_document_id
        )
        and exists (
          select 1
          from public.hub_document_permissions p
          where p.document_id = p_document_id
            and p.can_edit
            and (
              p.profile_id = auth.uid()
              or p.role = public.current_hub_role()
            )
        )
      )
      or (
        not exists (
          select 1
          from public.hub_document_permissions p
          where p.document_id = p_document_id
        )
        and public.can_edit_hub_tab('docs')
        and public.can_view_hub_document(p_document_id)
      )
    );
$$;

revoke all on function public.can_view_hub_document(uuid) from public;
grant execute on function public.can_view_hub_document(uuid) to authenticated;

revoke all on function public.can_edit_hub_document(uuid) from public;
grant execute on function public.can_edit_hub_document(uuid) to authenticated;

comment on function public.can_view_hub_document(uuid) is
  '[에니플랜]_문서항목보기 — ACL 없으면 visibility, 있으면 지정 대상(+관리자·임원)';
comment on function public.can_edit_hub_document(uuid) is
  '[에니플랜]_문서항목수정 — ACL 없으면 탭 수정, 있으면 지정 can_edit(+관리자)';

alter table public.hub_document_permissions enable row level security;

grant select, insert, update, delete on table public.hub_document_permissions to authenticated;

-- 본인 관련 또는 문서 열람 가능 시 읽기 / 관리자·임원 전체
drop policy if exists "hub_document_permissions_select" on public.hub_document_permissions;
create policy "hub_document_permissions_select"
  on public.hub_document_permissions
  for select
  to authenticated
  using (
    public.is_hub_executive_or_admin()
    or profile_id = auth.uid()
    or public.can_view_hub_document(document_id)
  );

drop policy if exists "hub_document_permissions_insert" on public.hub_document_permissions;
create policy "hub_document_permissions_insert"
  on public.hub_document_permissions
  for insert
  to authenticated
  with check (public.is_hub_executive_or_admin());

drop policy if exists "hub_document_permissions_update" on public.hub_document_permissions;
create policy "hub_document_permissions_update"
  on public.hub_document_permissions
  for update
  to authenticated
  using (public.is_hub_executive_or_admin())
  with check (public.is_hub_executive_or_admin());

drop policy if exists "hub_document_permissions_delete" on public.hub_document_permissions;
create policy "hub_document_permissions_delete"
  on public.hub_document_permissions
  for delete
  to authenticated
  using (public.is_hub_executive_or_admin());

-- hub_documents 정책 교체
drop policy if exists "hub_documents_select" on public.hub_documents;
create policy "hub_documents_select"
  on public.hub_documents
  for select
  to authenticated
  using (public.can_view_hub_document(id));

drop policy if exists "hub_documents_update_admin" on public.hub_documents;
create policy "hub_documents_update_admin"
  on public.hub_documents
  for update
  to authenticated
  using (public.can_edit_hub_document(id))
  with check (public.can_edit_hub_document(id));

drop policy if exists "hub_documents_delete_admin" on public.hub_documents;
create policy "hub_documents_delete_admin"
  on public.hub_documents
  for delete
  to authenticated
  using (public.can_edit_hub_document(id));

-- insert 는 탭 수정 유지 (새 문서)
drop policy if exists "hub_documents_insert_admin" on public.hub_documents;
create policy "hub_documents_insert_admin"
  on public.hub_documents
  for insert
  to authenticated
  with check (public.can_edit_hub_tab('docs'));

-- Storage 읽기·쓰기를 문서 항목 권한에 맞춤
drop policy if exists "hub_docs_storage_select" on storage.objects;
create policy "hub_docs_storage_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'hub-docs'
    and exists (
      select 1
      from public.hub_documents d
      where d.id::text = (storage.foldername(name))[1]
        and public.can_view_hub_document(d.id)
    )
  );

drop policy if exists "hub_docs_storage_insert_admin" on storage.objects;
create policy "hub_docs_storage_insert_admin"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'hub-docs'
    and (
      public.can_edit_hub_tab('docs')
      or exists (
        select 1
        from public.hub_documents d
        where d.id::text = (storage.foldername(name))[1]
          and public.can_edit_hub_document(d.id)
      )
    )
  );

drop policy if exists "hub_docs_storage_update_admin" on storage.objects;
create policy "hub_docs_storage_update_admin"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'hub-docs'
    and exists (
      select 1
      from public.hub_documents d
      where d.id::text = (storage.foldername(name))[1]
        and public.can_edit_hub_document(d.id)
    )
  )
  with check (
    bucket_id = 'hub-docs'
    and exists (
      select 1
      from public.hub_documents d
      where d.id::text = (storage.foldername(name))[1]
        and public.can_edit_hub_document(d.id)
    )
  );

drop policy if exists "hub_docs_storage_delete_admin" on storage.objects;
create policy "hub_docs_storage_delete_admin"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'hub-docs'
    and exists (
      select 1
      from public.hub_documents d
      where d.id::text = (storage.foldername(name))[1]
        and public.can_edit_hub_document(d.id)
    )
  );
