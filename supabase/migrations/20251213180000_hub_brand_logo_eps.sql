-- [에니플랜]_허브문서 — 회사 로고 EPS 원본 안내(요약 갱신)
-- PNG URL·미리보기 유지. EPS는 public/brand/brand-download-*.eps 로 배포.
-- 적용: npm run db:push / GitHub Action
-- 재실행 안전: 고정 UUID + on conflict do update

insert into public.hub_documents (
  id,
  title,
  summary,
  category,
  visibility,
  source_type,
  url,
  storage_path,
  file_name,
  mime_type,
  byte_size
)
values
  (
    'a10a1000-0000-4000-8000-000000000001',
    'anyplan 로고',
    '회사 anyplan 워드마크. PNG 미리보기·다운로드 + EPS 원본(편집용 brand-download-anyplan.eps).',
    '로고',
    'all',
    'file',
    'https://anyplan.me/brand/brand-download-anyplan.png',
    '',
    'brand-download-anyplan.png',
    'image/png',
    65412
  ),
  (
    'a10a1000-0000-4000-8000-000000000002',
    'JMEDIA 로고',
    '서브브랜드 JMEDIA 워드마크. PNG 미리보기·다운로드 + EPS 원본(brand-download-jmedia.eps).',
    '로고',
    'all',
    'file',
    'https://anyplan.me/brand/brand-download-jmedia.png',
    '',
    'brand-download-jmedia.png',
    'image/png',
    45338
  ),
  (
    'a10a1000-0000-4000-8000-000000000003',
    'emlite 로고',
    '서브브랜드 emlite 워드마크. PNG 미리보기·다운로드 + EPS 원본(brand-download-emlite.eps).',
    '로고',
    'all',
    'file',
    'https://anyplan.me/brand/brand-download-emlite.png',
    '',
    'brand-download-emlite.png',
    'image/png',
    52514
  ),
  (
    'a10a1000-0000-4000-8000-000000000004',
    'LIVE ON 로고',
    '서브브랜드 LIVE ON 워드마크. PNG 미리보기·다운로드 + EPS 원본(brand-download-live-on.eps).',
    '로고',
    'all',
    'file',
    'https://anyplan.me/brand/brand-download-live-on.png',
    '',
    'brand-download-live-on.png',
    'image/png',
    57505
  )
on conflict (id) do update set
  title = excluded.title,
  summary = excluded.summary,
  category = excluded.category,
  visibility = excluded.visibility,
  source_type = excluded.source_type,
  url = excluded.url,
  storage_path = excluded.storage_path,
  file_name = excluded.file_name,
  mime_type = excluded.mime_type,
  byte_size = excluded.byte_size,
  updated_at = now();
