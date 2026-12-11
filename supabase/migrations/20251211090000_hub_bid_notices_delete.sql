-- 입찰 공고 삭제 권한 (분석·토큰은 notice ON DELETE CASCADE)
grant delete on table public.hub_bid_notices to authenticated;

comment on table public.hub_bid_notices is
  '[에니플랜]_나라장터 입찰공고 스냅샷. 삭제 시 hub_bid_analyses·export_tokens cascade.';
