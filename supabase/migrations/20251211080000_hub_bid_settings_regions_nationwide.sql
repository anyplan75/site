-- [에니플랜]_입찰수집설정 — 지역 필터 기본을 전국(빈 배열)으로
-- 기존에 지역 1개(예: 제주)만 잡혀 수집 0건이 나오던 설정 완화
-- 적용: npm run db:push / GitHub Action

update public.hub_bid_settings
set
  regions = '{}'::text[],
  last_collect_message =
    '지역 필터를 전국(비움)으로 초기화했습니다. 「지금 즉시 수집」을 다시 눌러 주세요.',
  last_collect_ok = true,
  updated_at = now()
where id = 1
  and coalesce(cardinality(regions), 0) > 0;

comment on column public.hub_bid_settings.regions is
  '참가제한지역코드(prtcptLmtRgnCd) 목록. 비우면 전국 조회(기본·권장). 제주 등은 선택 시에만.';
