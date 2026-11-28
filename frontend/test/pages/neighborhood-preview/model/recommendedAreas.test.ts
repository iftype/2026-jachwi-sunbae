import { expect, it } from 'vitest';

import { pickRecommendedAreas, RECOMMENDED_AREA_LIMIT } from '@/pages/neighborhood-preview/model/recommendedAreas';

const area = (code: string, transactionCount: number | null, monthlyManwon = 50) => ({
  adminDongCode: code,
  rent:
    transactionCount === null
      ? null
      : { monthlyRentKrw: monthlyManwon * 10000, depositKrw: 10_000_000, transactionCount, legalDongNames: [] },
});
const codes = (areas: { adminDongCode: string }[]) => areas.map((item) => item.adminDongCode);

it('거래 30건 이상인 동만 추천하고 29건이나 시세가 없는 동은 뺀다', () => {
  const picked = pickRecommendedAreas([area('a', 29), area('b', 30), area('c', null), area('d', 301)], 0);
  expect(codes(picked)).toEqual(['b', 'd']);
});

it('월세 조건보다 비싼 동은 추천하지 않고, 조건과 같은 값은 넣는다. 0은 전체 가격이다', () => {
  const areas = [area('a', 100, 61), area('b', 100, 60), area('c', 100, 40)];
  expect(codes(pickRecommendedAreas(areas, 60))).toEqual(['b', 'c']);
  expect(codes(pickRecommendedAreas(areas, 0))).toEqual(['a', 'b', 'c']);
});

it('받은 순서(통근 짧은 순)를 그대로 두고 앞에서부터 정한 개수만 고른다', () => {
  const areas = Array.from({ length: 20 }, (_, index) => area(`dong-${index}`, index === 1 ? 5 : 40));
  const picked = pickRecommendedAreas(areas, 0);
  expect(RECOMMENDED_AREA_LIMIT).toBe(15);
  expect(picked).toHaveLength(15);
  // 거래가 적은 두 번째 동을 건너뛰고 그다음 동으로 채운다.
  expect(codes(picked).slice(0, 3)).toEqual(['dong-0', 'dong-2', 'dong-3']);
  expect(codes(picked).at(-1)).toBe('dong-15');
  expect(codes(pickRecommendedAreas(areas, 0, 2))).toEqual(['dong-0', 'dong-2']);
});
