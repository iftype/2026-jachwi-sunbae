import { describe, expect, it } from 'vitest';

import {
  bearingDegrees,
  formatRoadviewPhotoDate,
  judgeRoadview,
  ROADVIEW_MAX_DISTANCE_METERS,
  roadviewPovToward,
} from '@/features/map/lib/roadview';

const origin = { latitude: 37.5, longitude: 127 };

describe('bearingDegrees', () => {
  it('진북을 0으로 시계 방향 각도를 준다', () => {
    expect(bearingDegrees(origin, { latitude: 37.501, longitude: 127 })).toBeCloseTo(0, 1);
    expect(bearingDegrees(origin, { latitude: 37.5, longitude: 127.001 })).toBeCloseTo(90, 1);
    expect(bearingDegrees(origin, { latitude: 37.5, longitude: 126.999 })).toBeCloseTo(-90, 1);
  });

  it('정남쪽은 -180이 아니라 180으로 준다', () => {
    expect(bearingDegrees(origin, { latitude: 37.499, longitude: 127 })).toBe(180);
  });

  it('북동쪽은 0과 90 사이다', () => {
    const degrees = bearingDegrees(origin, { latitude: 37.501, longitude: 127.001 });
    expect(degrees).toBeGreaterThan(0);
    expect(degrees).toBeLessThan(90);
  });
});

describe('formatRoadviewPhotoDate', () => {
  it('SDK 촬영일을 연과 월로 줄인다', () => {
    expect(formatRoadviewPhotoDate('2025-02-03 14:59:21')).toBe('2025년 2월');
    expect(formatRoadviewPhotoDate('2019-11')).toBe('2019년 11월');
  });

  it('모르는 모양이나 문자열이 아닌 값은 null이다', () => {
    expect(formatRoadviewPhotoDate(undefined)).toBeNull();
    expect(formatRoadviewPhotoDate(20250203)).toBeNull();
    expect(formatRoadviewPhotoDate('2025/02/03')).toBeNull();
    expect(formatRoadviewPhotoDate('2025-13-01')).toBeNull();
    expect(formatRoadviewPhotoDate('2025-00-01')).toBeNull();
  });
});

describe('judgeRoadview', () => {
  it('촬영 지점이 없으면 로드뷰가 없다', () => {
    expect(judgeRoadview(origin, null)).toEqual({ status: 'none' });
  });

  it('가까운 촬영 지점은 거리와 촬영일을 함께 준다', () => {
    const result = judgeRoadview(origin, {
      coordinate: { latitude: 37.5003, longitude: 127 },
      photoDate: '2025-02-03 14:59:21',
    });
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.distanceMeters).toBeCloseTo(33, 0);
    expect(result.photoDate).toBe('2025년 2월');
  });

  it(`촬영 지점이 ${ROADVIEW_MAX_DISTANCE_METERS}m보다 멀면 건물이 안 보여 없다고 본다`, () => {
    expect(judgeRoadview(origin, { coordinate: { latitude: 37.5015, longitude: 127 }, photoDate: null })).toEqual({
      status: 'none',
    });
  });
});

it('촬영 지점에서 매물 쪽을 수평으로 넓게 본다', () => {
  expect(roadviewPovToward(origin, { latitude: 37.5, longitude: 127.001 })).toEqual({
    pan: expect.closeTo(90, 1),
    tilt: 0,
    fov: 100,
  });
});
