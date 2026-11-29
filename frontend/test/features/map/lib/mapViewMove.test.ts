import { describe, expect, it } from 'vitest';

import { planDirectMove } from '@/features/map/lib/mapViewMove';

const viewport = { width: 390, height: 700 };

describe('planDirectMove', () => {
  it('화면 긴 변 안이면 짧게 옮기고(pan), 더 멀면 줄였다가 옮기지 않고 바로 옮긴다(jump)', () => {
    expect(planDirectMove({ distancePx: 300, viewport, sameZoom: true })).toBe('pan');
    expect(planDirectMove({ distancePx: 700, viewport, sameZoom: true })).toBe('pan');
    expect(planDirectMove({ distancePx: 701, viewport, sameZoom: true })).toBe('jump');
    expect(planDirectMove({ distancePx: 5_000, viewport, sameZoom: true })).toBe('jump');
  });

  it('확대 단계가 바뀌거나 거리를 모르면 바로 옮긴다', () => {
    expect(planDirectMove({ distancePx: 100, viewport, sameZoom: false })).toBe('jump');
    expect(planDirectMove({ distancePx: Number.POSITIVE_INFINITY, viewport, sameZoom: true })).toBe('jump');
  });
});
