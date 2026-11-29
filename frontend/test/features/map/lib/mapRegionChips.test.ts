// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { pickVisibleChips } from '@/features/map/lib/mapRegionChips';
import type { MapRegion } from '@/features/map/model/MapCanvas';

const chip = (id: string, longitude: number, commute: string, extra: Partial<MapRegion> = {}): MapRegion => ({
  id,
  name: id,
  paths: [],
  center: { latitude: 37.5, longitude },
  rentLabel: { price: null, count: 0, sparse: false, filteredOut: false, commute },
  ...extra,
});

/** 7단계(네이버 zoom 13)의 1px은 경도 약 0.0001717도다. 이름 두 글자와 `1분`이면 이름표 폭은 약 72.8px이다. */
const PX = 360 / (256 * 2 ** 13);
const WIDTH = 72.8;

describe('pickVisibleChips', () => {
  // 가, 나, 다 순으로 통근이 짧다. 7단계에서는 가가 나를 가려 다가 보이고, 6단계(거리 두 배)에서는 나가 가에서 벗어난다.
  // 예전에는 6단계에서 새로 나온 나가 다를 가려, 확대했는데 다가 사라졌다.
  const regions = [
    chip('가동', 127, '1분'),
    chip('나동', 127 + 0.6 * WIDTH * PX, '2분'),
    chip('다동', 127 + (0.6 + 0.45) * WIDTH * PX, '3분'),
  ];

  it('먼 단계에서 보인 이름표는 확대해도 사라지지 않는다', () => {
    const far = pickVisibleChips(regions, null, 7, 7);
    expect([...far].sort()).toEqual(['가동', '다동']);
    const near = pickVisibleChips(regions, null, 6, 7);
    expect(near.has('가동')).toBe(true);
    expect(near.has('다동')).toBe(true);
  });

  it('어느 단계에서든 한 단계 다가가면 보이는 이름표는 늘기만 한다', () => {
    const many = Array.from({ length: 60 }, (_, index) =>
      chip(`동${index}`, 127 + ((index * 37) % 60) * 0.0013, `${(index * 7) % 40}분`, {
        center: { latitude: 37.5 + ((index * 11) % 13) * 0.0009, longitude: 127 + ((index * 37) % 60) * 0.0013 },
      }),
    );
    let previous = pickVisibleChips(many, null, 8, 8);
    for (let level = 7; level >= 1; level--) {
      const current = pickVisibleChips(many, null, level, 8);
      for (const id of previous) expect(current.has(id)).toBe(true);
      previous = current;
    }
  });

  it('같은 단계면 언제 불러도 같은 이름표를 고르고, 소수 단계는 올림한 단계와 같다', () => {
    expect([...pickVisibleChips(regions, null, 6, 7)]).toEqual([...pickVisibleChips(regions, null, 6, 7)]);
    expect([...pickVisibleChips(regions, null, 6.4, 7)].sort()).toEqual(
      [...pickVisibleChips(regions, null, 7, 7)].sort(),
    );
  });

  it('고른 동네는 가장 먼저 자리를 잡는다', () => {
    expect(pickVisibleChips(regions, '나동', 7, 7).has('나동')).toBe(true);
  });
});
