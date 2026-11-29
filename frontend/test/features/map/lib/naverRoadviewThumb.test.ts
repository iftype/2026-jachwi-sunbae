import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type Listener = { name: string; callback: (value?: unknown) => void };
type Location = { panoId: string; coord: { lat: () => number; lng: () => number }; photodate?: unknown } | null;

const previous = Object.getOwnPropertyDescriptor(window, 'naver');
let listeners: Listener[] = [];
let location: Location = null;
const at = (latitude: number, longitude: number) => ({ lat: () => latitude, lng: () => longitude });
const panorama = {
  getLocation: () => location,
  setPov: vi.fn(),
  setSize: vi.fn(),
  setPosition: vi.fn(),
};
const Panorama = vi.fn(function (container: HTMLElement, _options: Record<string, unknown>) {
  container.dataset.panorama = 'true';
  return panorama;
});
const emit = (name: string, value?: unknown) =>
  listeners.filter((listener) => listener.name === name).forEach((listener) => listener.callback(value));

beforeEach(() => {
  vi.resetModules();
  listeners = [];
  location = null;
  Panorama.mockClear();
  panorama.setPov.mockClear();
  panorama.setPosition.mockClear();
  Object.defineProperty(window, 'naver', {
    configurable: true,
    value: {
      maps: {
        LatLng: class {
          constructor(
            public latitude: number,
            public longitude: number,
          ) {}
        },
        Panorama,
        Event: {
          addListener: (_target: object, name: string, callback: (value?: unknown) => void) => {
            listeners.push({ name, callback });
            return name;
          },
          removeListener: () => undefined,
        },
      },
    },
  });
});
afterEach(() => {
  if (previous) Object.defineProperty(window, 'naver', previous);
  else delete window.naver;
});

it('카드를 넘겨도 로드뷰를 새로 만들지 않고 새 칸으로 옮겨 자리만 바꾼다', async () => {
  const { attachRoadviewThumb } = await import('@/features/map/lib/naverRoadviewThumb');
  const first = document.createElement('div');
  const onFirst = vi.fn();
  const detach = attachRoadviewThumb(first, { latitude: 37.5, longitude: 127 }, onFirst);
  expect(Panorama).toHaveBeenCalledTimes(1);
  expect(Panorama.mock.calls[0][1]).toMatchObject({ flightSpot: false, aroundControl: false, zoomControl: false });
  location = { panoId: 'A', coord: at(37.4998, 127), photodate: '2025-02-03 10:00:00' };
  emit('pano_changed');
  expect(onFirst).toHaveBeenCalledWith(expect.objectContaining({ status: 'ready', photoDate: '2025년 2월' }));
  // 처음 방향(매물 쪽)에서 화살표가 덜 보이게 조금 위를 본다.
  expect(panorama.setPov).toHaveBeenCalledWith({ pan: expect.closeTo(0, 1), tilt: 12, fov: 100 });
  detach();
  expect(first.querySelector('[data-panorama]')).toBeNull();

  const second = document.createElement('div');
  const onSecond = vi.fn();
  attachRoadviewThumb(second, { latitude: 37.51, longitude: 127.01 }, onSecond);
  expect(Panorama).toHaveBeenCalledTimes(1);
  expect(second.querySelector('[data-panorama]')).not.toBeNull();
  expect(panorama.setPosition).toHaveBeenCalledWith(expect.objectContaining({ latitude: 37.51, longitude: 127.01 }));
  emit('pano_status', 'ERROR');
  expect(onSecond).toHaveBeenCalledWith({ status: 'none' });
  expect(onFirst).toHaveBeenCalledTimes(1);
});

it('결과를 기다리던 카드를 떼면 그 결과는 알리지 않는다', async () => {
  const { attachRoadviewThumb } = await import('@/features/map/lib/naverRoadviewThumb');
  const onResult = vi.fn();
  const detach = attachRoadviewThumb(document.createElement('div'), { latitude: 37.5, longitude: 127 }, onResult);
  detach();
  emit('pano_status', 'ERROR');
  expect(onResult).not.toHaveBeenCalled();
});

it('로드뷰 서브모듈이 없으면 바로 없다고 알린다', async () => {
  const { attachRoadviewThumb } = await import('@/features/map/lib/naverRoadviewThumb');
  delete (window.naver?.maps as { Panorama?: unknown }).Panorama;
  const onResult = vi.fn();
  attachRoadviewThumb(document.createElement('div'), { latitude: 37.5, longitude: 127 }, onResult);
  expect(onResult).toHaveBeenCalledWith({ status: 'none' });
});
