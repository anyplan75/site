-- [에니플랜]_입찰 — 제주도 전체 + 목적사업 키워드, 수집범위(제주/전국제주참여가능)
-- 전국 무제한 스모크 목록 비움. 적용: npm run db:push / GitHub Action

alter table public.hub_bid_notices
  add column if not exists collect_scope text not null default 'jeju'
    check (collect_scope in ('jeju', 'nationwide_open'));

create index if not exists hub_bid_notices_collect_scope_idx
  on public.hub_bid_notices (collect_scope, status, bid_clse_dt nulls last);

comment on column public.hub_bid_notices.collect_scope is
  'jeju=제주도 참가제한 공고, nationwide_open=전국·복수지역 등 제주 업체 참여 가능(목적사업 키워드 동일)';

update public.hub_bid_settings
set
  regions = array['50']::text[],
  keywords = array[
    '행사',
    '축제',
    '공연',
    '음향',
    '영상',
    '조명',
    '무대',
    '중계',
    '영화',
    '비디오',
    '사진',
    '전시',
    '광고',
    '전자상거래',
    '소프트웨어',
    '앱',
    '방송',
    '미디어',
    'LED',
    '렌탈'
  ]::text[],
  exclude_keywords = '{}'::text[],
  biz_types = array['servc', 'thng']::text[],
  lookback_days = 7,
  last_collect_message =
    '제주도·전국(제주참여가능)·목적사업 키워드로 설정을 바꿨습니다. 「지금 즉시 수집」을 눌러 주세요.',
  last_collect_ok = true,
  last_collect_at = now(),
  updated_at = now()
where id = 1;

-- 기존 전국 스모크 공고 제거 (분석·토큰 cascade)
delete from public.hub_bid_notices;

comment on column public.hub_bid_settings.regions is
  '참가제한지역코드. 기본 50=제주도(제주·서귀포). 제주 목록 수집에 사용. 전국(제주참여가능)은 별도 패스.';

comment on column public.hub_bid_settings.keywords is
  '목적사업 기반 bidNtceNm 키워드. 제주 목록·전국(제주참여가능) 목록에 동일 적용.';
