import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NEAR_MOVE_MS } from '@/features/map/lib/mapViewMove';
import { naverEngine } from '@/features/map/lib/naverMapEngine';

type Coord = { lat: () => number; lng: () => number };
const coord = (latitude: number, longitude: number): Coord => ({ lat: () => latitude, lng: () => longitude });

// 화면 거리는 위도 차이 0.001마다 100px로 둔다(확대 단계 16 기준).
const fakeMap = () => ({
  getCenter: vi.fn(() => coord(37.48, 126.95)),
  getZoom: vi.fn(() => 16),
  getSize: () => ({ width: 390, height: 700 }),
  getProjection: () => ({
    fromOffsetToCoord: () => coord(0, 0),
    fromCoordToOffset: (target: Coord) => ({ x: 0, y: target.lat() * 100_000 }),
  }),
  panTo: vi.fn(),
  setCenter: vi.fn(),
  setZoom: vi.fn(),
  destroy: vi.fn(),
});

/**
 * 앱 안의 모든 코드 이동(현재 위치, 검색, 목록과 마커 선택, 동 선택, 매물 넘기기)은 `moveView` 하나로 옮긴다.
 * 예전 비행(줄였다가 옮기고 다시 확대)은 지도가 멀어졌다 가까워져 어지러웠다. 확대 단계가 한 번 넘게 바뀌면 실패한다.
 */
describe('naverEngine.moveView', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const engine = naverEngine('test');
  // 앱 단계 4는 네이버 확대 단계 16이다.
  const LEVEL = 4;

  it('가까운 곳은 확대 단계를 두고 panTo 한 번으로 짧게 옮긴다', () => {
    const map = fakeMap();
    const target = coord(37.483, 126.95);
    const duration = engine.moveView(map as never, target as never, LEVEL);
    expect(map.panTo).toHaveBeenCalledExactlyOnceWith(target, { duration: NEAR_MOVE_MS, easing: 'easeOutCubic' });
    expect(map.setZoom).not.toHaveBeenCalled();
    expect(duration).toBe(NEAR_MOVE_MS);
  });

  it('먼 곳(10km, 현재 위치 버튼이나 검색)도 줄였다가 옮기지 않고 확대 단계 그대로 바로 옮긴다', () => {
    const map = fakeMap();
    const target = coord(37.533, 126.95);
    const duration = engine.moveView(map as never, target as never, LEVEL);
    vi.advanceTimersByTime(2_000);
    expect(map.panTo).not.toHaveBeenCalled();
    expect(map.setZoom).not.toHaveBeenCalled();
    expect(map.setCenter).toHaveBeenCalledExactlyOnceWith(target);
    expect(duration).toBe(0);
  });

  it('확대 단계를 함께 바꾸는 이동은 단계를 한 번만 바꾼 뒤 바로 옮긴다', () => {
    const map = fakeMap();
    const target = coord(37.481, 126.95);
    engine.moveView(map as never, target as never, 6);
    vi.advanceTimersByTime(2_000);
    expect(map.setZoom.mock.calls).toEqual([[14]]);
    expect(map.setCenter).toHaveBeenCalledExactlyOnceWith(target);
    expect(map.panTo).not.toHaveBeenCalled();
  });
});
