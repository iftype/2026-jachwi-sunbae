import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

import { trackPostHogEvent } from '@/shared/lib/analytics/posthog';
import { EXPLORE_PATH } from '@/shared/lib/navigation/appPaths';

import type { AreaViewMode } from '../model/recommendedAreas';

type SearchConditions = { maxMinutes: number; maxTransfers: number; maxRent: number };
/** 고른 동이 어떤 동이었는지. 거래가 많은 동, 추천한 동을 고르는지 보려고 함께 보낸다. */
export type AreaSelection = {
  adminDongCode: string;
  /** 월세 조건까지 맞는 결과 안에서의 통근 순위(1부터). 월세 조건 밖(회색) 동은 null이다. */
  rank: number | null;
  /** 시세를 낸 거래 건수. 거래가 5건보다 적어 서버가 시세를 비운 동은 null이다. */
  transactionCount: number | null;
  isRecommended: boolean;
  viewMode: AreaViewMode;
};
type AnalyticsOptions = {
  mock: boolean;
  analyzing: boolean;
  fetching: boolean;
  success: boolean;
  error: boolean;
  resultCount: number;
  /** 결과 중 월세 시세가 있는 동네 수. */
  rentCount: number;
};
// 통근과 월세를 한 화면에서 함께 찾으므로 기능은 통근 탐색 하나다. 월세 조건은 같은 검색의 속성으로 남긴다.
const feature = 'commute';
const conditionProperties = (conditions: SearchConditions) => ({
  max_minutes: conditions.maxMinutes,
  max_transfers: conditions.maxTransfers,
  max_rent_manwon: conditions.maxRent,
});

/** 표시된 검색 결과만 측정하며 캐시 갱신·StrictMode로 검색 횟수를 늘리지 않는다. */
const useNeighborhoodAnalytics = (options: AnalyticsOptions) => {
  const location = useLocation();
  const visit = useRef<string | null>(null);
  const search = useRef<{ id: string; finished: boolean; conditions: SearchConditions } | null>(null);
  const entrypoint =
    location.pathname === EXPLORE_PATH || location.pathname.startsWith(`${EXPLORE_PATH}/`)
      ? 'public_explore'
      : 'neighborhoods';
  const context = { feature, entrypoint, mock_data: options.mock };

  useEffect(() => {
    // 지도에서 상세로 이동할 때는 재집계하지 않고 상세로 직접 들어온 방문은 포함한다.
    if (/\/areas\//.test(location.pathname) && visit.current !== null) return;
    const key = `${location.key}:${feature}`;
    if (visit.current === key) return;
    visit.current = key;
    trackPostHogEvent('neighborhood_feature_viewed', { feature, entrypoint, mock_data: options.mock });
  }, [location.key, location.pathname, entrypoint, options.mock]);

  useEffect(() => {
    const attempt = search.current;
    if (!attempt || attempt.finished || !options.analyzing || options.fetching) return;
    if (!options.success && !options.error) return;
    attempt.finished = true;
    trackPostHogEvent(options.error ? 'neighborhood_search_failed' : 'neighborhood_search_results_viewed', {
      feature,
      entrypoint,
      mock_data: options.mock,
      search_id: attempt.id,
      ...conditionProperties(attempt.conditions),
      ...(options.error
        ? { error_kind: 'request' }
        : {
            result_count: options.resultCount,
            has_results: options.resultCount > 0,
            rent_area_count: options.rentCount,
          }),
    });
  }, [
    options.analyzing,
    options.fetching,
    options.success,
    options.error,
    options.resultCount,
    options.rentCount,
    entrypoint,
    options.mock,
  ]);

  const capture = (event: string, properties: Record<string, unknown> = {}) =>
    trackPostHogEvent(event, {
      ...context,
      ...(search.current ? { search_id: search.current.id } : {}),
      ...properties,
    });

  return {
    startSearch: (conditions: SearchConditions, trigger: 'search' | 'retry' = 'search') => {
      search.current = { id: crypto.randomUUID(), finished: false, conditions };
      capture('neighborhood_search_submitted', { trigger, ...conditionProperties(conditions) });
    },
    cancelSearch: () => {
      search.current = null;
    },
    selectArea: (area: AreaSelection) =>
      capture('neighborhood_area_selected', {
        admin_dong_code: area.adminDongCode,
        rank: area.rank,
        transaction_count: area.transactionCount,
        is_recommended: area.isRecommended,
        view_mode: area.viewMode,
      }),
    /** 결과 지도의 `추천`과 `전체` 보기를 바꿀 때. 바꾼 뒤의 보기와, 그때의 추천 동 수와 결과 동 수를 남긴다. */
    changeViewMode: (viewMode: AreaViewMode, counts: { recommendedCount: number; resultCount: number }) =>
      capture('neighborhood_view_mode_changed', {
        view_mode: viewMode,
        recommended_count: counts.recommendedCount,
        result_count: counts.resultCount,
      }),
    changeStation: () => capture('commute_departure_station_changed'),
    openListing: () => capture('neighborhood_listing_link_clicked', { provider: 'dabang' }),
    /** 동네를 고른 결과 지도의 분류 레일(메모, 병원, 교통, 학교, 편의)을 켜거나 끌 때. */
    toggleMapCategory: (category: string, selected: boolean) =>
      capture('neighborhood_map_category_toggled', { category, selected }),
  };
};

export default useNeighborhoodAnalytics;
