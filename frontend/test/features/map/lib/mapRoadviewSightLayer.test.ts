import { beforeEach, expect, it, vi } from 'vitest';

import { createMapRoadviewSightLayer } from '@/features/map/lib/mapRoadviewSightLayer';
import { SIGHT_MAX_RADIUS_PX, SIGHT_MIN_RADIUS_PX } from '@/features/map/lib/roadview';

type Created = {
  options: { position: { latitude: number }; icon: { content: Element; anchor: { x: number } }; zIndex: number };
  setMap: ReturnType<typeof vi.fn>;
  setPosition: ReturnType<typeof vi.fn>;
};
let created: Created[] = [];
const sdk = {
  LatLng: class {
    constructor(
      public latitude: number,
      public longitude: number,
    ) {}
  },
  Point: class {
    constructor(
      public x: number,
      public y: number,
    ) {}
  },
  Marker: vi.fn(function (options: Created['options']) {
    const marker = { options, setMap: vi.fn(), setPosition: vi.fn() };
    created.push(marker);
    return marker;
  }),
} as unknown as NaverMapsNamespace;
const map = {} as NaverMap;
const sight = { shot: { latitude: 37.5, longitude: 127 }, heading: 30, fov: 100, distanceMeters: 100 };

beforeEach(() => {
  created = [];
});

it('촬영 지점에 매물 카드보다 위로 시야 마커 하나를 두고 매물 쪽으로 돌린다', () => {
  const layer = createMapRoadviewSightLayer(map, sdk);
  layer.sync(sight, 1);
  expect(created).toHaveLength(1);
  const svg = created[0].options.icon.content as SVGElement;
  expect(svg.getAttribute('width')).toBe(String(SIGHT_MAX_RADIUS_PX * 2));
  expect(created[0].options.icon.anchor.x).toBe(SIGHT_MAX_RADIUS_PX);
  // 반지름 100px 부채꼴을 그림 칸 가운데(촬영 지점)에 맞춘다.
  const offset = SIGHT_MAX_RADIUS_PX - 100;
  expect(svg.querySelector('path')?.getAttribute('transform')).toBe(`translate(${offset} ${offset})`);
  const rotate = (degrees: number) => `rotate(${degrees} ${SIGHT_MAX_RADIUS_PX} ${SIGHT_MAX_RADIUS_PX})`;
  expect(svg.querySelector('path')?.parentElement?.getAttribute('transform')).toBe(rotate(30));
  // 집 방향이 아니라 로드뷰에서 보는 방향이라는 것을 이름으로 드러낸다.
  expect(svg).toHaveAttribute('aria-label', '로드뷰 보는 방향');
  expect(svg.querySelector('title')?.textContent).toBe('로드뷰 보는 방향');
  expect(created[0].options.zIndex).toBeGreaterThan(100);
});

it('돌리기만 하면 마커를 새로 만들지 않고 부채꼴의 회전만 바꾼다', () => {
  const layer = createMapRoadviewSightLayer(map, sdk);
  layer.sync(sight, 1);
  layer.sync({ ...sight, heading: -120 }, 1);
  expect(created).toHaveLength(1);
  expect(created[0].setPosition).toHaveBeenCalled();
  const svg = created[0].options.icon.content as SVGElement;
  expect(svg.querySelector('path')?.parentElement?.getAttribute('transform')).toBe(
    `rotate(-120 ${SIGHT_MAX_RADIUS_PX} ${SIGHT_MAX_RADIUS_PX})`,
  );
});

it('길 따라 옮겨 가거나 배율이 바뀌어 반지름이 달라져도 마커를 새로 만들지 않고 자리와 부채꼴만 바꾼다', () => {
  const layer = createMapRoadviewSightLayer(map, sdk);
  layer.sync(sight, 1);
  const moved = { ...sight, shot: { latitude: 37.5003, longitude: 127 }, distanceMeters: 30 };
  layer.sync(moved, 1);
  expect(created).toHaveLength(1);
  expect(created[0].setPosition).toHaveBeenLastCalledWith(expect.objectContaining({ latitude: 37.5003 }));
  const path = (created[0].options.icon.content as SVGElement).querySelector('path');
  const offset = SIGHT_MAX_RADIUS_PX - SIGHT_MIN_RADIUS_PX;
  expect(path?.getAttribute('transform')).toBe(`translate(${offset} ${offset})`);
});

it('시야가 없으면 걷는다', () => {
  const layer = createMapRoadviewSightLayer(map, sdk);
  layer.sync(sight, 1);
  layer.sync(null, 1);
  expect(created[0].setMap).toHaveBeenCalledWith(null);
  layer.dispose();
});
