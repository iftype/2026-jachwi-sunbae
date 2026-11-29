import { fireEvent } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { pickVisibleChips } from '@/features/map/lib/mapRegionChips';
import {
  createRegionChipElement,
  createRegionRentLabelElement,
  createRegionSummaryElement,
  regionLabelPosition,
} from '@/features/map/lib/mapRegionSummary';
import type { MapRegion } from '@/features/map/model/MapCanvas';

const region: MapRegion = {
  id: 'sample',
  name: '샘플동',
  summary: { travel: '18분 · 0회', price: '75만원' },
  paths: [
    [
      { latitude: 37, longitude: 127 },
      { latitude: 37, longitude: 129 },
      { latitude: 39, longitude: 129 },
      { latitude: 39, longitude: 127 },
      { latitude: 37, longitude: 127 },
    ],
  ],
};

it('닫힌 경계의 중복 끝점을 제외해 라벨 기준 좌표를 만든다', () => {
  expect(regionLabelPosition(region)).toEqual({ latitude: 38, longitude: 128 });
});

it('이동 시간과 월세 시세를 두 칸으로 표시하고 클릭 시 동네를 선택한다', () => {
  const onSelect = vi.fn();
  const button = createRegionSummaryElement(region, true, onSelect);
  expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(button.querySelectorAll('b')).toHaveLength(2);
  expect(button).toHaveTextContent('18분 · 0회');
  expect(button).toHaveTextContent('75만원');
  fireEvent.click(button);
  expect(onSelect).toHaveBeenCalledOnce();
});

it('요약 데이터가 없으면 임의의 가격 줄을 표시하지 않는다', () => {
  const button = createRegionSummaryElement({ ...region, summary: undefined }, false, vi.fn());
  expect([...button.querySelectorAll('b')].map((cell) => cell.textContent)).toEqual([]);
});
it('거리 요약만 있으면 평균가 줄을 표시하지 않는다', () => {
  const button = createRegionSummaryElement({ ...region, summary: { travel: '25분' } }, false, () => {});
  expect(button.textContent).toContain('25분');
  expect(button.textContent).not.toContain('월세 시세');
});

it('월세 라벨은 동 이름과 평균 월세, 거래 건수를 보이고, 거래가 적은 동은 `자료 적음` 글자 없이 회색 표시만 붙인다', () => {
  const onSelect = vi.fn();
  const label = createRegionRentLabelElement(
    { ...region, summary: undefined, rentLabel: { price: '55만', count: 12, sparse: true, filteredOut: false } },
    false,
    onSelect,
  );
  expect(label).toHaveTextContent('샘플동월세 55만거래 12건');
  expect(label.querySelector('small')).toHaveTextContent('거래 12건');
  expect(label).not.toHaveTextContent('자료 적음');
  expect(label.dataset.sparse).toBe('true');
  expect(label).toHaveAttribute('aria-label', '샘플동 월세 55만, 거래 12건, 자료 적음');
  fireEvent.click(label);
  expect(onSelect).toHaveBeenCalledOnce();
});

it('찜한 동네의 월세 라벨은 앞에 별을 붙이고 찜한 동네라고 읽어 주며, 찜하지 않은 동네는 그대로 둔다', () => {
  const rent = { price: '85만', count: 12, sparse: false, filteredOut: false };
  const saved = createRegionRentLabelElement(
    { ...region, summary: undefined, rentLabel: { ...rent, isBookmarked: true } },
    false,
    vi.fn(),
  );
  expect(saved.dataset.saved).toBe('true');
  expect(saved).toHaveTextContent('★샘플동월세 85만');
  expect(saved).toHaveAttribute('aria-label', '찜한 동네 샘플동 월세 85만, 거래 12건');

  const plain = createRegionRentLabelElement({ ...region, summary: undefined, rentLabel: rent }, false, vi.fn());
  expect(plain.dataset.saved).toBeUndefined();
  expect(plain).not.toHaveTextContent('★');
  expect(plain).toHaveAttribute('aria-label', '샘플동 월세 85만, 거래 12건');
});

it('월세 시세가 없는 동도 라벨을 두고 `월세 정보 없음`을 적는다. 통근 시간은 글자로 적지 않고 읽어 주기만 한다', () => {
  const label = createRegionRentLabelElement(
    {
      ...region,
      summary: undefined,
      rentLabel: { price: null, count: 0, sparse: false, filteredOut: false, commute: '18분' },
    },
    false,
    vi.fn(),
  );
  expect(label).toHaveTextContent('샘플동월세 정보 없음');
  expect(label).not.toHaveTextContent('거래');
  expect(label.querySelector('b')?.dataset.empty).toBe('true');
  expect(label).toHaveAttribute('aria-label', '샘플동 통근 18분 월세 정보 없음');
});

it('찜한 동네 이름표는 동 이름 옆에 월세 시세를 붙이고, 시세를 모르면 이름만 둔다', () => {
  const bookmark = { ...region, summary: undefined, showsName: true };
  const captioned = createRegionRentLabelElement({ ...bookmark, nameCaption: '월세 70만' }, false, vi.fn());
  expect(captioned.dataset.bookmark).toBe('true');
  expect(captioned.querySelector('small')).toHaveTextContent('월세 70만');
  expect(captioned).toHaveAttribute('aria-label', '샘플동 월세 70만');
  const plain = createRegionRentLabelElement(bookmark, false, vi.fn());
  expect(plain.querySelector('small')).toBeNull();
  expect(plain).toHaveAttribute('aria-label', '샘플동');
});

it('추천 동의 월세 라벨과 휴대폰 이름표는 동 이름 앞에 `추천` 배지를 붙이고 추천이라고 읽어 주며, 추천이 아닌 동은 그대로 둔다', () => {
  const rentLabel = { price: '55만', count: 120, sparse: false, filteredOut: false, commute: '9분' };
  const recommended = { ...region, summary: undefined, rentLabel: { ...rentLabel, recommended: true } };
  const label = createRegionRentLabelElement(recommended, false, vi.fn());
  expect(label.querySelector('strong > em')).toHaveTextContent('추천');
  expect(label.querySelector('strong > em')).toHaveAttribute('aria-hidden', 'true');
  expect(label.dataset.recommended).toBe('true');
  expect(label).toHaveAttribute('aria-label', '추천 샘플동 통근 9분 월세 55만, 거래 120건');
  const chip = createRegionChipElement(recommended, false, vi.fn());
  expect(chip).toHaveTextContent('추천샘플동9분');
  expect(chip.getAttribute('aria-label')).toMatch(/^추천 샘플동/);
  const plain = { ...region, summary: undefined, rentLabel: { ...rentLabel, recommended: false } };
  expect(createRegionRentLabelElement(plain, false, vi.fn()).querySelector('em')).toBeNull();
  expect(createRegionChipElement(plain, false, vi.fn())).toHaveTextContent('샘플동9분');
  expect(createRegionChipElement(plain, false, vi.fn())).not.toHaveTextContent('추천');
});

it('휴대폰 이름표 겹침 계산은 `추천` 배지 너비까지 넣어, 배지 때문에 넓어진 이름표끼리 겹쳐 보이지 않게 한다', () => {
  // 같은 위도에서 경도만 조금 다른 두 동. 배지가 없으면 나란히 보이고, 배지가 붙으면 넓어져 하나만 남는다.
  const chipRegion = (id: string, longitude: number, recommended: boolean): MapRegion => ({
    id,
    name: '역삼1동',
    center: { latitude: 37.5, longitude },
    paths: [],
    rentLabel: { price: '55만', count: 100, sparse: false, filteredOut: false, commute: '5분', recommended },
  });
  const level = 3;
  const plain = [chipRegion('a', 127.03, false), chipRegion('b', 127.03145, false)];
  const badged = [chipRegion('a', 127.03, true), chipRegion('b', 127.03145, true)];
  expect(pickVisibleChips(plain, null, level).size).toBe(2);
  expect(pickVisibleChips(badged, null, level).size).toBe(1);
});
