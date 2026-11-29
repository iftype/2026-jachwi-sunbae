import { beforeEach, expect, it, vi } from 'vitest';

import { createMapRoadviewSightLayer } from '@/features/map/lib/mapRoadviewSightLayer';
import { SIGHT_MIN_RADIUS_PX } from '@/features/map/lib/roadview';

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
  expect(svg.getAttribute('width')).toBe('200');
  expect(created[0].options.icon.anchor.x).toBe(100);
  expect(svg.style.transform).toBe('rotate(30deg)');
  expect(created[0].options.zIndex).toBeGreaterThan(100);
});

it('돌리기만 하면 마커를 새로 만들지 않고 회전만 바꾼다', () => {
  const layer = createMapRoadviewSightLayer(map, sdk);
  layer.sync(sight, 1);
  layer.sync({ ...sight, heading: -120 }, 1);
  expect(created).toHaveLength(1);
  expect(created[0].setPosition).toHaveBeenCalled();
  expect((created[0].options.icon.content as SVGElement).style.transform).toBe('rotate(-120deg)');
});

it('배율이 바뀌어 반지름이 달라지면 기준점을 맞춰 다시 만든다', () => {
  const layer = createMapRoadviewSightLayer(map, sdk);
  layer.sync(sight, 1);
  layer.sync(sight, 10);
  expect(created).toHaveLength(2);
  expect(created[0].setMap).toHaveBeenCalledWith(null);
  expect(created[1].options.icon.anchor.x).toBe(SIGHT_MIN_RADIUS_PX);
});

it('시야가 없으면 걷는다', () => {
  const layer = createMapRoadviewSightLayer(map, sdk);
  layer.sync(sight, 1);
  layer.sync(null, 1);
  expect(created[0].setMap).toHaveBeenCalledWith(null);
  layer.dispose();
});
