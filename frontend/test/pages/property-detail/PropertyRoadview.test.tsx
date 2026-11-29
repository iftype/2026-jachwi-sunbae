import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import PropertyHeroPhoto from '@/pages/property-detail/ui/property-hero-photo/PropertyHeroPhoto';
import PropertyRoadview from '@/pages/property-detail/ui/property-roadview/PropertyRoadview';
import type { RoadviewResult } from '@/features/map/lib/roadview';
import { roadviewSightStore } from '@/features/map/lib/roadviewSightStore';
import type { PropertyPhotoPreview } from '@/features/property/model/Property';
import { PublicConfigProvider } from '@/shared/config/PublicConfigContext';
import type { PublicConfig } from '@/shared/config/publicConfigTypes';

const sdk = vi.hoisted(() => ({
  loadNaverPanorama: vi.fn<(clientId: string) => Promise<void>>(),
  mountNaverRoadview:
    vi.fn<
      (
        element: HTMLElement,
        target: unknown,
        onResult: (result: RoadviewResult) => void,
        onPov?: (pov: NaverPanoramaPov) => void,
      ) => { dispose: () => void; resetPov: () => void }
    >(),
  resetPov: vi.fn(),
}));
vi.mock('@/features/map/lib/naverMapEngine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/map/lib/naverMapEngine')>()),
  loadNaverPanorama: sdk.loadNaverPanorama,
}));
vi.mock('@/features/map/lib/naverRoadview', () => ({ mountNaverRoadview: sdk.mountNaverRoadview }));

const naverConfig: PublicConfig = {
  apiBaseUrl: 'http://localhost:8080',
  mapProviderMode: 'naver',
  naverMapClientId: 'key',
};
const demoConfig: PublicConfig = { apiBaseUrl: 'http://localhost:8080', mapProviderMode: 'demo', naverMapClientId: '' };

/** 지켜보는 칸이 화면에 들어왔다고 `reveal()`로 알린다. */
const observed: { callback: IntersectionObserverCallback | null } = { callback: null };
const reveal = () =>
  act(() => {
    observed.callback?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
  });

const renderRoadview = (config: PublicConfig) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PublicConfigProvider config={config}>
        <PropertyRoadview latitude={37.5} longitude={127} />
      </PublicConfigProvider>
    </QueryClientProvider>,
  );

let report: (result: RoadviewResult) => void = () => undefined;
let turn: (pov: NaverPanoramaPov) => void = () => undefined;
/** 매물(37.5, 127) 바로 남쪽 길에서 찍은 로드뷰. 처음 시야는 북쪽(0도)이다. */
const ready: RoadviewResult = {
  status: 'ready',
  shot: { latitude: 37.4998, longitude: 127 },
  distanceMeters: 23.4,
  photoDate: '2025년 2월',
};
beforeEach(() => {
  observed.callback = null;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        observed.callback = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  sdk.loadNaverPanorama.mockResolvedValue(undefined);
  sdk.mountNaverRoadview.mockImplementation((_element, _target, onResult, onPov) => {
    report = onResult;
    turn = onPov ?? (() => undefined);
    return { dispose: () => undefined, resetPov: sdk.resetPov };
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  roadviewSightStore.set(null);
  sdk.resetPov.mockReset();
  sdk.loadNaverPanorama.mockReset();
  sdk.mountNaverRoadview.mockReset();
});

const layer = () => document.querySelector('[aria-label="매물 로드뷰"]');

it('데모 지도에서는 로드뷰를 그리지 않고 서브모듈도 받지 않는다', () => {
  renderRoadview(demoConfig);
  expect(layer()).toBeNull();
  expect(sdk.loadNaverPanorama).not.toHaveBeenCalled();
});

it('화면에 들어오기 전에는 받지 않고, 찾기 전까지는 기본 이미지를 가리지 않는다', async () => {
  renderRoadview(naverConfig);
  expect(layer()).toHaveAttribute('aria-hidden', 'true');
  expect(sdk.loadNaverPanorama).not.toHaveBeenCalled();

  reveal();
  expect(sdk.loadNaverPanorama).toHaveBeenCalledWith('key');
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalled());
  expect(sdk.mountNaverRoadview).toHaveBeenCalledWith(
    expect.any(HTMLElement),
    { latitude: 37.5, longitude: 127 },
    expect.any(Function),
    expect.any(Function),
  );
  expect(layer()).toHaveAttribute('aria-hidden', 'true');
});

it('찾은 로드뷰는 보이고 촬영 시기를 함께 적는다', async () => {
  renderRoadview(naverConfig);
  reveal();
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalled());
  act(() => report(ready));
  expect(screen.getByRole('region', { name: '매물 로드뷰' })).toBeInTheDocument();
  expect(screen.getByText('로드뷰, 2025년 2월 촬영')).toBeInTheDocument();
  expect(screen.getByText('매물에서 약 23m')).toBeInTheDocument();
});

it('보이는 동안 촬영 지점과 매물 쪽 시야를 지도에 알리고, 사라지면 걷는다', async () => {
  const view = renderRoadview(naverConfig);
  reveal();
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalled());
  act(() => report(ready));
  expect(roadviewSightStore.get()).toMatchObject({ shot: ready.shot, heading: expect.closeTo(0, 1), fov: 100 });

  act(() => turn({ pan: 90, tilt: 0, fov: 100 }));
  expect(roadviewSightStore.get()).toMatchObject({ heading: 90 });

  view.unmount();
  expect(roadviewSightStore.get()).toBeNull();
});

it('처음 시야에서 벗어났을 때만 처음 방향 버튼을 보이고, 누르면 되돌린다', async () => {
  renderRoadview(naverConfig);
  reveal();
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalled());
  act(() => report(ready));
  expect(screen.queryByRole('button', { name: '로드뷰를 처음 방향으로 되돌리기' })).toBeNull();

  act(() => turn({ pan: 2, tilt: 1, fov: 100 }));
  expect(screen.queryByRole('button', { name: '로드뷰를 처음 방향으로 되돌리기' })).toBeNull();

  act(() => turn({ pan: 60, tilt: 0, fov: 100 }));
  await userEvent.click(screen.getByRole('button', { name: '로드뷰를 처음 방향으로 되돌리기' }));
  expect(sdk.resetPov).toHaveBeenCalled();

  act(() => turn({ pan: 0, tilt: 0, fov: 100 }));
  expect(screen.queryByRole('button', { name: '로드뷰를 처음 방향으로 되돌리기' })).toBeNull();
});

it('로드뷰가 없는 자리는 아무것도 그리지 않아 기본 이미지가 보인다', async () => {
  renderRoadview(naverConfig);
  reveal();
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalled());
  act(() => report({ status: 'none' }));
  expect(layer()).toBeNull();
});

it('서브모듈을 받지 못해도 기본 이미지를 그대로 둔다', async () => {
  sdk.loadNaverPanorama.mockRejectedValue(new Error('network'));
  renderRoadview(naverConfig);
  reveal();
  await waitFor(() => expect(layer()).toBeNull());
});

const renderHero = (photos: PropertyPhotoPreview[]) =>
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <PublicConfigProvider config={naverConfig}>
          <PropertyHeroPhoto
            propertyId={12}
            propertyName="삼성동 원룸"
            photos={photos}
            location={{ latitude: 37.5, longitude: 127 }}
            backTo="/"
            showBackButton={false}
            onOpen={() => undefined}
          />
        </PublicConfigProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );

it('사진이 없는 매물만 대표 이미지 자리에 로드뷰를 덮고, 로드뷰가 뜨면 대표 영역을 키운다', async () => {
  renderHero([]);
  expect(screen.getByAltText('기본 매물 이미지')).toBeInTheDocument();
  expect(layer()).not.toBeNull();
  const hero = screen.getByRole('region', { name: '대표 사진' });
  expect(hero).not.toHaveAttribute('data-roadview');

  reveal();
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalled());
  act(() => report(ready));
  expect(hero).toHaveAttribute('data-roadview', 'true');
});

it('사진이 있는 매물은 대표 사진을 그대로 보이고 로드뷰를 받지 않는다', () => {
  renderHero([
    {
      photoId: 1,
      contentUrl: '/api/properties/12/photos/1/content',
      thumbnailUrl: '/api/properties/12/photos/1/thumbnail',
      createdAt: '2026-10-20T14:31:00',
    },
  ]);
  reveal();
  expect(screen.getByRole('button', { name: '삼성동 원룸 대표 사진 크게 보기' })).toBeInTheDocument();
  expect(layer()).toBeNull();
  expect(sdk.loadNaverPanorama).not.toHaveBeenCalled();
});
