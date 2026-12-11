-- [에니플랜]_온비드 — 개발용 MOCK 샘플 행 제거 (실수집만)
-- 적용: npm run db:push / GitHub Action

delete from public.hub_onbid_items
where cltr_mng_no like 'MOCK-%'
   or coalesce((raw_snapshot ->> 'mock')::boolean, false) = true;

comment on table public.hub_onbid_items is
  '[에니플랜]_온비드공매물건 — 동산·차량·(선택)불용품 실수집분 (MOCK 샘플 없음)';
