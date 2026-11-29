import type { MapCoordinate } from './mapLocation';
import { distanceMeters } from './mapViewportQuery';

/** 촬영 지점이 이보다 멀면 매물 건물이 사진에 잡히지 않는다고 보고 로드뷰가 없다고 안내한다. SDK는 300m 안에서 가장 가까운 곳을 고른다. */
export const ROADVIEW_MAX_DISTANCE_METERS = 100;
/** 작은 칸에서 건물과 양옆 길이 함께 보이도록 가장 넓은 시야를 쓴다. */
const ROADVIEW_FOV = 100;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const toDegrees = (radians: number) => (radians * 180) / Math.PI;

/** `from`에서 `to`를 바라보는 방향. 진북이 0이고 시계 방향으로 -180~180도다(로드뷰 `pov.pan`과 같은 기준). */
export const bearingDegrees = (from: MapCoordinate, to: MapCoordinate): number => {
  const fromLatitude = toRadians(from.latitude);
  const toLatitude = toRadians(to.latitude);
  const dLongitude = toRadians(to.longitude - from.longitude);
  const y = Math.sin(dLongitude) * Math.cos(toLatitude);
  const x =
    Math.cos(fromLatitude) * Math.sin(toLatitude) -
    Math.sin(fromLatitude) * Math.cos(toLatitude) * Math.cos(dLongitude);
  const degrees = toDegrees(Math.atan2(y, x));
  return degrees === -180 ? 180 : degrees;
};

/** SDK 촬영일(`2025-02-03 14:59:21`)을 `2025년 2월`로 줄인다. 모르는 모양이면 null이다. */
export const formatRoadviewPhotoDate = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})/.exec(value);
  if (match === null) return null;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return `${match[1]}년 ${month}월`;
};

export type RoadviewResult = { status: 'ready'; distanceMeters: number; photoDate: string | null } | { status: 'none' };

/** 찾은 촬영 지점으로 결과를 정한다. 촬영 지점이 없거나 너무 멀면 `none`이다. */
export const judgeRoadview = (
  target: MapCoordinate,
  shot: { coordinate: MapCoordinate; photoDate: unknown } | null,
): RoadviewResult => {
  if (shot === null) return { status: 'none' };
  const distance = distanceMeters(shot.coordinate, target);
  if (distance > ROADVIEW_MAX_DISTANCE_METERS) return { status: 'none' };
  return { status: 'ready', distanceMeters: distance, photoDate: formatRoadviewPhotoDate(shot.photoDate) };
};

/** 촬영 지점에서 매물을 바라보는 시야. 수평으로 본다. */
export const roadviewPovToward = (shot: MapCoordinate, target: MapCoordinate) => ({
  pan: bearingDegrees(shot, target),
  tilt: 0,
  fov: ROADVIEW_FOV,
});
