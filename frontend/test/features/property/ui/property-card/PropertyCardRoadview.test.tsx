import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { propertySummaryFixture } from '@/app/mocks/fixtures/propertyFixtures';
import type { RoadviewResult } from '@/features/map/lib/roadview';
import type { PropertySummary } from '@/features/property/model/Property';
import PropertyCard from '@/features/property/ui/property-card/PropertyCard';
import { PublicConfigProvider } from '@/shared/config/PublicConfigContext';

const sdk = vi.hoisted(() => ({
  loadNaverPanorama: vi.fn<(clientId: string) => Promise<void>>(),
  attachRoadviewThumb:
    vi.fn<(slot: HTMLElement, target: unknown, onResult: (result: RoadviewResult) => void) => () => void>(),
}));
vi.mock('@/features/map/lib/naverMapEngine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/map/lib/naverMapEngine')>()),
  loadNaverPanorama: sdk.loadNaverPanorama,
}));
vi.mock('@/features/map/lib/naverRoadviewThumb', () => ({ attachRoadviewThumb: sdk.attachRoadviewThumb }));

let report: (result: RoadviewResult) => void = () => undefined;
beforeEach(() => {
  // 화면에 들어왔다고 바로 알린다.
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe() {
        this.callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
      }
      disconnect() {}
    },
  );
  sdk.loadNaverPanorama.mockResolvedValue(undefined);
  sdk.attachRoadviewThumb.mockImplementation((_slot, _target, onResult) => {
    report = onResult;
    return () => undefined;
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  sdk.loadNaverPanorama.mockReset();
  sdk.attachRoadviewThumb.mockReset();
});

const noPhoto = {
  ...propertySummaryFixture,
  discoverySource: { type: 'URL' as const, value: propertySummaryFixture.discoverySource.value },
  representativePhoto: null,
  photoUrls: [],
  photos: [],
};

const renderCard = (showRoadview: boolean, property: PropertySummary = noPhoto) =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <QueryClientProvider client={new QueryClient()}>
        <PublicConfigProvider
          config={{ apiBaseUrl: 'http://localhost:8080', mapProviderMode: 'naver', naverMapClientId: 'key' }}
        >
          <Routes>
            <Route path="/" element={<PropertyCard property={property} returnTo="/" showRoadview={showRoadview} />} />
            <Route path="/properties/:propertyId" element={<p>상세 화면</p>} />
          </Routes>
        </PublicConfigProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );

it('선택한 매물 카드는 사진 자리에 로드뷰 한 장면을 덮고, 눌러도 상세로 간다', async () => {
  renderCard(true);
  await waitFor(() => expect(sdk.attachRoadviewThumb).toHaveBeenCalled());
  expect(sdk.attachRoadviewThumb.mock.calls[0][1]).toEqual({
    latitude: noPhoto.location.latitude,
    longitude: noPhoto.location.longitude,
  });
  act(() =>
    report({ status: 'ready', shot: { latitude: 37.48, longitude: 126.93 }, distanceMeters: 10, photoDate: null }),
  );
  expect(screen.getByText('로드뷰')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: `${noPhoto.name} 상세 보기` }));
  expect(screen.getByText('상세 화면')).toBeInTheDocument();
});

it('로드뷰가 없는 자리는 집 그림만 남긴다', async () => {
  renderCard(true);
  await waitFor(() => expect(sdk.attachRoadviewThumb).toHaveBeenCalled());
  act(() => report({ status: 'none' }));
  expect(screen.queryByText('로드뷰')).toBeNull();
  expect(screen.getByRole('img', { name: '등록된 사진 없음' })).toBeInTheDocument();
});

it('목록 카드(기본)는 로드뷰를 받지 않는다', () => {
  renderCard(false);
  expect(sdk.loadNaverPanorama).not.toHaveBeenCalled();
  expect(sdk.attachRoadviewThumb).not.toHaveBeenCalled();
});

const withPhoto = { ...noPhoto, representativePhoto: null, photos: [], photoUrls: ['https://example.com/room.jpg'] };

it('사진이 있어도 고른 매물 카드는 로드뷰를 먼저 덮고, 로드뷰가 없으면 사진이 그대로 보인다', async () => {
  renderCard(true, withPhoto);
  expect(screen.getByRole('img', { name: `${noPhoto.name} 대표 사진` })).toBeInTheDocument();
  await waitFor(() => expect(sdk.attachRoadviewThumb).toHaveBeenCalled());
  act(() =>
    report({ status: 'ready', shot: { latitude: 37.48, longitude: 126.93 }, distanceMeters: 10, photoDate: null }),
  );
  expect(screen.getByText('로드뷰')).toBeInTheDocument();
});

it('사진이 있는 고르지 않은 목록 카드는 사진만 보이고 로드뷰를 받지 않는다', () => {
  renderCard(false, withPhoto);
  expect(screen.getByRole('img', { name: `${noPhoto.name} 대표 사진` })).toBeInTheDocument();
  expect(sdk.attachRoadviewThumb).not.toHaveBeenCalled();
});
