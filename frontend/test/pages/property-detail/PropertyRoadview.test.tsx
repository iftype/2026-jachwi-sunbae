import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import PropertyHeroPhoto from '@/pages/property-detail/ui/property-hero-photo/PropertyHeroPhoto';
import PropertyRoadview from '@/pages/property-detail/ui/property-roadview/PropertyRoadview';
import useRoadviewSight from '@/features/map/hooks/useRoadviewSight';
import type { RoadviewView } from '@/features/map/lib/naverRoadview';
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
        onView?: (view: RoadviewView) => void,
      ) => { dispose: () => void; resetView: () => void }
    >(),
  resetView: vi.fn(),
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
let see: (view: RoadviewView) => void = () => undefined;
/** 매물(37.5, 127) 바로 남쪽 길에서 찍은 로드뷰. 처음 시야는 북쪽(0도)이다. */
const ready: RoadviewResult = {
  status: 'ready',
  shot: { latitude: 37.4998, longitude: 127 },
  distanceMeters: 23.4,
  photoDate: '2025년 2월',
};
/** 처음 지점에서 `pov`로 돌려 본다. */
const turn = (pov: NaverPanoramaPov) => see({ pov, shot: ready.shot, photoDate: '2025년 2월', isAnchor: true });
/** 매물 남쪽 약 45m 지점으로 옮겨 간 로드뷰. */
const walked: RoadviewView = {
  pov: { pan: 0, tilt: 0, fov: 100 },
  shot: { latitude: 37.4996, longitude: 127 },
  photoDate: '2023년 9월',
  isAnchor: false,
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
  sdk.mountNaverRoadview.mockImplementation((_element, _target, onResult, onView) => {
    report = onResult;
    see = onView ?? (() => undefined);
    return { dispose: () => undefined, resetView: sdk.resetView };
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  roadviewSightStore.set(null);
  sdk.resetView.mockReset();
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

const backLabel = '로드뷰를 처음 촬영 지점의 매물 앞으로 되돌리기';
const backButton = () => screen.queryByRole('button', { name: backLabel });

it('처음 시야에서 돌렸을 때만 매물 앞으로 버튼을 보이고, 누르면 되돌린다', async () => {
  renderRoadview(naverConfig);
  reveal();
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalled());
  act(() => report(ready));
  expect(backButton()).toBeNull();

  act(() => turn({ pan: 2, tilt: 1, fov: 100 }));
  expect(backButton()).toBeNull();

  act(() => turn({ pan: 60, tilt: 0, fov: 100 }));
  expect(backButton()).toHaveTextContent('매물 앞으로');
  await userEvent.click(screen.getByRole('button', { name: backLabel }));
  expect(sdk.resetView).toHaveBeenCalled();

  act(() => turn({ pan: 0, tilt: 0, fov: 100 }));
  expect(backButton()).toBeNull();
});

it('길 따라 옮겨 가면 지도 표시와 거리, 촬영일이 새 지점을 따르고, 매물 앞으로 돌아오면 처음 값으로 돌아온다', async () => {
  renderRoadview(naverConfig);
  reveal();
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalled());
  act(() => report(ready));

  // 매물 쪽을 그대로 바라봐도 지점을 옮기면 버튼이 보인다.
  act(() => see(walked));
  expect(roadviewSightStore.get()).toMatchObject({
    shot: walked.shot,
    heading: 0,
    distanceMeters: expect.closeTo(44.5, 0),
  });
  expect(screen.getByText('매물에서 약 44m')).toBeInTheDocument();
  expect(screen.getByText('로드뷰, 2023년 9월 촬영')).toBeInTheDocument();
  expect(backButton()).not.toBeNull();

  await userEvent.click(screen.getByRole('button', { name: backLabel }));
  expect(sdk.resetView).toHaveBeenCalled();
  act(() => turn({ pan: 0, tilt: 0, fov: 100 }));
  expect(roadviewSightStore.get()).toMatchObject({ shot: ready.shot, distanceMeters: expect.closeTo(22.2, 0) });
  expect(screen.getByText('로드뷰, 2025년 2월 촬영')).toBeInTheDocument();
  expect(backButton()).toBeNull();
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

const heroTree = (photos: PropertyPhotoPreview[], propertyId = 12) => (
  <MemoryRouter>
    <QueryClientProvider client={new QueryClient()}>
      <PublicConfigProvider config={naverConfig}>
        <PropertyHeroPhoto
          propertyId={propertyId}
          propertyName="삼성동 원룸"
          photos={photos}
          location={{ latitude: 37.5, longitude: 127 }}
          backTo="/"
          showBackButton={false}
          onOpen={() => undefined}
        />
        <SightProbe name="상세 작은 지도" />
        <SightProbe name="큰 지도" />
      </PublicConfigProvider>
    </QueryClientProvider>
  </MemoryRouter>
);
const renderHero = (photos: PropertyPhotoPreview[]) => render(heroTree(photos));

/** 같은 시야를 읽는 지도 자리. 상세 안 작은 지도와 데스크탑 옆 큰 지도가 모두 `useRoadviewSight`로 읽는다. */
const SightProbe = ({ name }: { name: string }) => {
  const sight = useRoadviewSight();
  return (
    <output aria-label={name}>
      {sight === null ? '없음' : `${sight.shot.latitude},${sight.shot.longitude} ${Math.round(sight.heading)}`}
    </output>
  );
};
const probe = (name: string) => screen.getByRole('status', { name });

it('길 따라 옮겨 가면 상세 작은 지도와 큰 지도의 표시가 같은 지점과 방향으로 함께 움직인다', async () => {
  renderHero([]);
  reveal();
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalled());
  act(() => report(ready));
  expect(probe('상세 작은 지도')).toHaveTextContent('37.4998,127 0');

  act(() => see({ ...walked, pov: { pan: 45, tilt: 0, fov: 100 } }));
  expect(probe('상세 작은 지도')).toHaveTextContent('37.4996,127 45');
  expect(probe('큰 지도')).toHaveTextContent(probe('상세 작은 지도').textContent ?? '');
});

it('선택을 풀면 큰 지도 표시를 지우고, 다시 들어오거나 다른 매물로 넘기면 처음 지점과 매물 쪽 시야에서 시작한다', async () => {
  const view = render(heroTree([]));
  reveal();
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalledTimes(1));
  act(() => report(ready));
  act(() => see(walked));
  expect(backButton()).not.toBeNull();

  // 같은 자리의 다른 매물로 넘겨도 새로 붙인다.
  view.rerender(heroTree([], 13));
  reveal();
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalledTimes(2));
  expect(probe('큰 지도')).toHaveTextContent('없음');
  act(() => report(ready));
  expect(probe('큰 지도')).toHaveTextContent('37.4998,127 0');
  expect(screen.getByText('로드뷰, 2025년 2월 촬영')).toBeInTheDocument();
  expect(backButton()).toBeNull();

  // 상세를 닫으면 지도 표시를 걷고, 다시 열면 처음부터 찾는다.
  view.unmount();
  expect(roadviewSightStore.get()).toBeNull();
  render(heroTree([], 13));
  reveal();
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalledTimes(3));
  expect(probe('큰 지도')).toHaveTextContent('없음');
  act(() => report(ready));
  expect(roadviewSightStore.get()).toMatchObject({ shot: ready.shot, heading: expect.closeTo(0, 1) });
  expect(backButton()).toBeNull();
});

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

const withPhoto: PropertyPhotoPreview[] = [
  {
    photoId: 1,
    contentUrl: '/api/properties/12/photos/1/content',
    thumbnailUrl: '/api/properties/12/photos/1/thumbnail',
    createdAt: '2026-10-20T14:31:00',
  },
];

it('사진이 있는 매물도 대표 영역에 로드뷰를 띄우고, 찾기 전까지는 대표 사진이 보인다', async () => {
  renderHero(withPhoto);
  expect(screen.getByRole('button', { name: '삼성동 원룸 대표 사진 크게 보기' })).toBeInTheDocument();
  reveal();
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalled());
  act(() => report(ready));
  expect(layer()).toHaveAttribute('data-ready', 'true');
  expect(screen.getByRole('status', { name: '상세 작은 지도' })).not.toHaveTextContent('없음');
});

it('사진이 있는 매물에서 로드뷰가 없는 자리면 대표 사진을 그대로 보인다', async () => {
  renderHero(withPhoto);
  reveal();
  await waitFor(() => expect(sdk.mountNaverRoadview).toHaveBeenCalled());
  act(() => report({ status: 'none' }));
  expect(layer()).toBeNull();
  expect(screen.getByRole('button', { name: '삼성동 원룸 대표 사진 크게 보기' })).toBeInTheDocument();
});
