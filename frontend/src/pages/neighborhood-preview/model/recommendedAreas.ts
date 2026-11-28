import { type CommuteArea, SPARSE_RENT_TRANSACTIONS } from '@/features/map/api/commuteApi';

/**
 * 결과 지도의 기본 보기에서 색을 채우는 추천 동 수. 강남역 40분, 환승 1회 dev 결과는 조건에 맞는 동이 296개라
 * 모두 칠하면 지도 전체가 색으로 덮인다. 통근이 짧은 동 몇 곳을 먼저 보이고, 나머지는 `전체 보기`로 연다.
 */
export const RECOMMENDED_AREA_LIMIT = 15;

/** `recommended`는 추천 동만, `all`은 조건에 맞는 동을 모두 칠한다. */
export type AreaViewMode = 'recommended' | 'all';

/**
 * 추천 동을 고른다. `areas`는 통근 조건에 맞는 동을 통근이 짧은 순(같으면 출퇴근 장소에서 가까운 순)으로 정렬한 목록이다.
 * 그중 거래가 `SPARSE_RENT_TRANSACTIONS`건 이상이라 시세를 믿을 만하고 월세 조건(`maxRentManwon`, 0은 전체) 안인 동만 남겨
 * 앞에서부터 `limit`개를 고른다. 시세가 없는(거래 5건 미만) 동과 자료가 적은 동은 추천하지 않는다.
 */
export const pickRecommendedAreas = <T extends Pick<CommuteArea, 'rent'>>(
  areas: readonly T[],
  maxRentManwon: number,
  limit = RECOMMENDED_AREA_LIMIT,
): T[] =>
  areas
    .filter(
      (area) =>
        area.rent !== null &&
        area.rent.transactionCount >= SPARSE_RENT_TRANSACTIONS &&
        (maxRentManwon === 0 || area.rent.monthlyRentKrw <= maxRentManwon * 10000),
    )
    .slice(0, limit);
