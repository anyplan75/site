-- [에니플랜]_허브문서 Storage — 실파일 업로드 버킷·컬럼·RLS
-- 적용: npm run db:push / GitHub Action (SQL Editor Run 금지)
-- 전제: hub_documents, is_hub_admin(), current_hub_role()

-- ---------------------------------------------------------------------------
-- hub_documents 파일 메타 컬럼
-- ---------------------------------------------------------------------------
alter table public.hub_documents
  add column if not exists storage_path text not null default '';

alter table public.hub_documents
  add column if not exists file_name text not null default '';

alter table public.hub_documents
  add column if not exists mime_type text not null default '';

alter table public.hub_documents
  add column if not exists byte_size bigint;

comment on column public.hub_documents.storage_path is
  'Storage 객체 경로(bucket hub-docs). 비어 있으면 외부 URL(url)만 사용';
comment on column public.hub_documents.file_name is
  '업로드한 원본 파일 이름(표시용)';
comment on column public.hub_documents.mime_type is
  '업로드 MIME 타입';
comment on column public.hub_documents.byte_size is
  '업로드 바이트 크기';
comment on column public.hub_documents.source_type is
  'link=웹 링크, file=파일(Storage 업로드 또는 외부 파일 URL)';
comment on table public.hub_documents is
  '[에니플랜]_허브문서 — 멤버 허브 실문서(링크·Storage 파일)';

-- ---------------------------------------------------------------------------
-- Storage 버킷 (비공개) — 객체 경로는 {document_id}/{파일명}
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'hub-docs',
  'hub-docs',
  false,
  26214400, -- 25MB
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip',
    'application/x-zip-compressed',
    'text/plain',
    'text/csv',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'audio/mpeg',
    'audio/wav'
  ]::text[]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 문서 공개 범위와 같은 규칙으로 읽기 (경로 첫 폴더 = document id)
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
        and case public.current_hub_role()
          when 'partner' then d.visibility in ('all', 'partner')
          when 'admin' then true
          when 'executive' then true
          when 'staff' then true
          else false
        end
    )
  );

-- 관리자만 업로드·교체·삭제
drop policy if exists "hub_docs_storage_insert_admin" on storage.objects;
create policy "hub_docs_storage_insert_admin"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'hub-docs'
    and public.is_hub_admin()
  );

drop policy if exists "hub_docs_storage_update_admin" on storage.objects;
create policy "hub_docs_storage_update_admin"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'hub-docs'
    and public.is_hub_admin()
  )
  with check (
    bucket_id = 'hub-docs'
    and public.is_hub_admin()
  );

drop policy if exists "hub_docs_storage_delete_admin" on storage.objects;
create policy "hub_docs_storage_delete_admin"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'hub-docs'
    and public.is_hub_admin()
  );
