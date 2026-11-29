import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { loadNaverPanorama } from '@/features/map/lib/naverMapEngine';
import { mountNaverRoadview } from '@/features/map/lib/naverRoadview';

type Listener = { target: object; name: string; callback: (value?: unknown) => void };
type Location = { panoId: string; coord: { lat: () => number; lng: () => number }; photodate?: unknown } | null;

const previous = Object.getOwnPropertyDescriptor(window, 'naver');
let listeners: Listener[] = [];
const target = { latitude: 37.5, longitude: 127 };
const at = (latitude: number, longitude: number) => ({ lat: () => latitude, lng: () => longitude });

const fakePanorama = () => {
  let location: Location = null;
  const panorama = {
    getPanoId: () => location?.panoId ?? '',
    getPov: vi.fn(() => ({ pan: 10, tilt: 0, fov: 100 })),
    setSize: vi.fn(),
    setPov: vi.fn(),
    setPanoIdWithPov: vi.fn(),
    getLocation: () => location,
    setVisible: vi.fn(),
    moveTo: (next: Location) => {
      location = next;
    },
  };
  return panorama;
};
let panorama = fakePanorama();
const Panorama = vi.fn(function (container: HTMLElement, _options: Record<string, unknown>) {
  container.dataset.panorama = 'true';
  return panorama;
});

const installSdk = (withPanorama = true) => {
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
        ...(withPanorama ? { Panorama } : {}),
        Event: {
          addListener: (target: object, name: string, callback: (value?: unknown) => void) => {
            const listener = { target, name, callback };
            listeners.push(listener);
            return listener;
          },
          removeListener: (listener: unknown) => {
            listeners = listeners.filter((item) => item !== listener);
          },
        },
      },
    },
  });
};
const emit = (name: string, value?: unknown) =>
  listeners.filter((listener) => listener.name === name).forEach((listener) => listener.callback(value));

beforeEach(() => {
  listeners = [];
  panorama = fakePanorama();
  Panorama.mockClear();
  installSdk();
});
afterEach(() => {
  if (previous) Object.defineProperty(window, 'naver', previous);
  else delete window.naver;
  document.querySelectorAll('script[src*="maps-panorama"]').forEach((script) => script.remove());
});

it('가장 가까운 촬영 지점을 찾으면 매물 쪽으로 돌리고 거리와 촬영일을 알린다', () => {
  const onResult = vi.fn();
  mountNaverRoadview(document.createElement('div'), target, onResult);
  expect(Panorama.mock.calls[0][1]).toMatchObject({ flightSpot: false, aroundControl: false, zoomControl: false });

  // 매물 바로 남쪽 길에서 찍었으면 북쪽(0도)을 본다.
  panorama.moveTo({ panoId: 'A', coord: at(37.4997, 127), photodate: '2024-05-01 10:00:00' });
  emit('pano_status', 'OK');
  emit('pano_changed');

  expect(panorama.setPov).toHaveBeenCalledWith({ pan: expect.closeTo(0, 1), tilt: 0, fov: 100 });
  expect(onResult).toHaveBeenCalledTimes(1);
  expect(onResult.mock.calls[0][0]).toMatchObject({ status: 'ready', photoDate: '2024년 5월' });
});

it('로드뷰가 없는 자리는 없다고 알린다', () => {
  const onResult = vi.fn();
  mountNaverRoadview(document.createElement('div'), target, onResult);
  emit('pano_status', 'ERROR');
  expect(onResult).toHaveBeenCalledWith({ status: 'none' });
});

it('촬영 지점이 너무 멀면 돌리지 않고 없다고 알린다', () => {
  const onResult = vi.fn();
  mountNaverRoadview(document.createElement('div'), target, onResult);
  panorama.moveTo({ panoId: 'A', coord: at(37.503, 127) });
  emit('pano_changed');
  expect(panorama.setPov).not.toHaveBeenCalled();
  expect(onResult).toHaveBeenCalledWith({ status: 'none' });
});

it('길 따라 다른 촬영 지점으로 옮겨 가도 되돌리지 않고, 새 지점과 촬영일을 한 프레임에 한 번 알린다', () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
  const onView = vi.fn();
  mountNaverRoadview(document.createElement('div'), target, vi.fn(), onView);
  panorama.moveTo({ panoId: 'A', coord: at(37.4997, 127) });
  emit('pano_changed');
  panorama.moveTo({ panoId: 'B', coord: at(37.4995, 127.0002), photodate: '2023-09-12 11:00:00' });
  emit('pano_changed');
  emit('pov_changed');
  expect(panorama.setPanoIdWithPov).not.toHaveBeenCalled();
  expect(frames).toHaveLength(1);
  frames[0](0);
  expect(onView).toHaveBeenCalledTimes(1);
  expect(onView).toHaveBeenCalledWith({
    pov: { pan: 10, tilt: 0, fov: 100 },
    shot: { latitude: 37.4995, longitude: 127.0002 },
    photoDate: '2023년 9월',
    isAnchor: false,
  });
  vi.unstubAllGlobals();
});

it('옮겨 간 뒤 매물 앞으로 되돌리면 처음 지점에서 매물 쪽을 바라본다', () => {
  const mounted = mountNaverRoadview(document.createElement('div'), target, vi.fn());
  panorama.moveTo({ panoId: 'A', coord: at(37.4997, 127) });
  emit('pano_changed');
  const initial = panorama.setPov.mock.calls[0][0];
  panorama.moveTo({ panoId: 'B', coord: at(37.4995, 127) });
  emit('pano_changed');

  mounted.resetView();
  expect(panorama.setPanoIdWithPov).toHaveBeenCalledWith('A', initial);
});

it('로드뷰 안의 누름은 SDK에 그대로 닿고, 정리하면 SDK 칸과 구독을 걷는다', () => {
  const container = document.createElement('div');
  document.body.append(container);
  const { dispose } = mountNaverRoadview(container, target, vi.fn());
  const view = container.querySelector<HTMLElement>('[data-panorama]');
  if (view === null) throw new Error('로드뷰 칸이 없다');
  const sdkClick = vi.fn();
  view.addEventListener('click', sdkClick);
  view.addEventListener('dblclick', sdkClick);
  view.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  view.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  expect(sdkClick).toHaveBeenCalledTimes(2);

  dispose();
  expect(container.querySelector('[data-panorama]')).toBeNull();
  expect(listeners).toHaveLength(0);
  container.remove();
});

it('로드뷰 서브모듈이 없으면 바로 없다고 알린다', () => {
  installSdk(false);
  const onResult = vi.fn();
  mountNaverRoadview(document.createElement('div'), target, onResult);
  expect(onResult).toHaveBeenCalledWith({ status: 'none' });
});

it('기본 SDK가 있으면 로드뷰 서브모듈만 한 번 붙이고, 실패하면 다음에 다시 받는다', async () => {
  installSdk(false);
  const failed = loadNaverPanorama('test');
  await Promise.resolve();
  await Promise.resolve();
  const first = document.querySelector<HTMLScriptElement>('script[src*="maps-panorama"]');
  expect(first?.src).toBe('https://oapi.map.naver.com/openapi/v3/maps-panorama.js');
  first!.dispatchEvent(new Event('error'));
  await expect(failed).rejects.toThrow();

  const loading = loadNaverPanorama('test');
  expect(loadNaverPanorama('test')).toBe(loading);
  await Promise.resolve();
  await Promise.resolve();
  const scripts = document.querySelectorAll<HTMLScriptElement>('script[src*="maps-panorama"]');
  expect(scripts).toHaveLength(1);
  installSdk(true);
  scripts[0].dispatchEvent(new Event('load'));
  await expect(loading).resolves.toBeUndefined();
});

it('끌어 돌린 시야는 한 프레임에 한 번만 알리고, 같은 지점에서는 매물 쪽 시야로만 되돌린다', () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
  const onView = vi.fn();
  const mounted = mountNaverRoadview(document.createElement('div'), target, vi.fn(), onView);
  panorama.moveTo({ panoId: 'A', coord: at(37.4997, 127) });
  emit('pano_changed');
  const initial = panorama.setPov.mock.calls[0][0];

  emit('pov_changed');
  emit('pov_changed');
  emit('pov_changed');
  expect(frames).toHaveLength(1);
  frames[0](0);
  expect(onView).toHaveBeenCalledTimes(1);
  expect(onView).toHaveBeenCalledWith(expect.objectContaining({ pov: { pan: 10, tilt: 0, fov: 100 }, isAnchor: true }));

  mounted.resetView();
  expect(panorama.setPov).toHaveBeenLastCalledWith(initial);
  expect(panorama.setPanoIdWithPov).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

it('찾기 전에 돈 시야는 알리지 않는다', () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
  mountNaverRoadview(document.createElement('div'), target, vi.fn(), vi.fn());
  emit('pov_changed');
  expect(frames).toHaveLength(0);
  vi.unstubAllGlobals();
});
