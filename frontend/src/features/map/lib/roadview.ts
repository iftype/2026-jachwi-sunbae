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

export type RoadviewResult =
  { status: 'ready'; shot: MapCoordinate; distanceMeters: number; photoDate: string | null } | { status: 'none' };

/** 찾은 촬영 지점으로 결과를 정한다. 촬영 지점이 없거나 너무 멀면 `none`이다. */
export const judgeRoadview = (
  target: MapCoordinate,
  shot: { coordinate: MapCoordinate; photoDate: unknown } | null,
): RoadviewResult => {
  if (shot === null) return { status: 'none' };
  const distance = distanceMeters(shot.coordinate, target);
  if (distance > ROADVIEW_MAX_DISTANCE_METERS) return { status: 'none' };
  return {
    status: 'ready',
    shot: shot.coordinate,
    distanceMeters: distance,
    photoDate: formatRoadviewPhotoDate(shot.photoDate),
  };
};

/** 촬영 지점에서 매물을 바라보는 시야. 수평으로 본다. */
export const roadviewPovToward = (shot: MapCoordinate, target: MapCoordinate) => ({
  pan: bearingDegrees(shot, target),
  tilt: 0,
  fov: ROADVIEW_FOV,
});

/** 지도에 그리는 로드뷰 시야. 촬영 지점에서 `heading` 방향으로 `fov`만큼 벌어진 부채꼴이다. */
export type RoadviewSight = {
  shot: MapCoordinate;
  /** 진북 기준 시계 방향 각도(로드뷰 `pov.pan`). */
  heading: number;
  fov: number;
  /** 촬영 지점에서 매물까지의 거리(m). 부채꼴 반지름의 기준이다. */
  distanceMeters: number;
};

/** 지도를 멀리 봐도 부채꼴이 이 크기(px)보다 작아지지 않게 한다. 매물 사진 카드 밖으로 끝이 나오는 크기다. */
export const SIGHT_MIN_RADIUS_PX = 48;
/** 아주 가까이 봐도 부채꼴이 지도 칸을 덮지 않게 이 크기(px)에서 멈춘다. */
export const SIGHT_MAX_RADIUS_PX = 140;

/** 부채꼴 반지름(px). 매물까지 거리로 그리되 너무 작거나 크지 않게 자른다. `metersPerPixel`은 지금 지도의 1px 길이다. */
export const sightRadiusPx = (distanceMeters: number, metersPerPixel: number): number => {
  if (!(metersPerPixel > 0)) return SIGHT_MIN_RADIUS_PX;
  return Math.round(Math.min(Math.max(distanceMeters / metersPerPixel, SIGHT_MIN_RADIUS_PX), SIGHT_MAX_RADIUS_PX));
};

/** 위(북쪽)를 보는 부채꼴의 SVG 경로. 가운데가 (`radius`, `radius`)이고 `fov`만큼 벌어진다. 방향은 회전으로 돌린다. */
export const sightSectorPath = (radius: number, fov: number): string => {
  const half = ((Math.min(Math.max(fov, 1), 179) / 2) * Math.PI) / 180;
  const dx = radius * Math.sin(half);
  const dy = radius * Math.cos(half);
  const round = (value: number) => Math.round(value * 100) / 100;
  return `M${radius} ${radius} L${round(radius - dx)} ${round(radius - dy)} A${radius} ${radius} 0 0 1 ${round(radius + dx)} ${round(radius - dy)} Z`;
};

/** 처음 시야에서 이만큼(도) 넘게 돌리거나 기울이거나 넓히면 벗어났다고 본다. */
const POV_DRIFT_DEGREES = 5;

/** 사용자가 처음 시야에서 벗어났는지. 방향 차이는 -180과 180이 맞닿는 것을 고려한다. */
export const isPovAway = (
  initial: { pan: number; tilt: number; fov: number },
  current: { pan: number; tilt: number; fov: number },
) => {
  const pan = Math.abs(((((current.pan - initial.pan) % 360) + 540) % 360) - 180);
  return (
    pan > POV_DRIFT_DEGREES ||
    Math.abs(current.tilt - initial.tilt) > POV_DRIFT_DEGREES ||
    Math.abs(current.fov - initial.fov) > POV_DRIFT_DEGREES
  );
};
