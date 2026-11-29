import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import MapInfo from '@/pages/neighborhood-preview/ui/map-info/MapInfo';
import type { CommuteArea } from '@/features/map/api/commuteApi';

type Area = Extract<Parameters<typeof MapInfo>[0]['subject'], { kind: 'area' }>['area'];
const area = (rent: CommuteArea['rent']): Area => ({
  adminDongCode: '11230640',
  name: '역삼1동',
  fullName: '서울특별시 강남구 역삼1동',
  commuteMinutes: 5,
  center: { latitude: 37.5, longitude: 127.03 },
  polygons: [],
  simplifiedPolygons: undefined,
  stations: [
    { stopId: 'RS_1', stopName: '역삼역', travelMinutes: 5, direction: null, latitude: 37.5, longitude: 127.03 },
  ],
  rent,
});
const props = (subjectArea: Area): Parameters<typeof MapInfo>[0] => ({
  subject: { kind: 'area', area: subjectArea },
  preview: {
    destination: { name: '강남역', address: '', latitude: 37.49, longitude: 127.02 },
    maxMinutes: 40,
    maxTransfers: 1,
    rentPeriod: null,
    maxRent: 0,
    openListing: vi.fn(),
    isPublicExplore: true,
  },
  my: { rows: [], maxMinutes: 40, isLoading: false, isError: false },
  onSelectProperty: vi.fn(),
  property: {
    route: { route: undefined, isLoading: false, error: null, retry: vi.fn() },
    commuteMaxMinutes: 40,
    hasDestination: true,
    close: vi.fn(),
  },
  phoneAction: 'call',
});

it('동 요약 카드는 월세 시세 옆에 거래 건수를 글자로 보인다', () => {
  render(
    <MapInfo
      {...props(
        area({ monthlyRentKrw: 680_000, depositKrw: 10_000_000, transactionCount: 1383, legalDongNames: ['역삼동'] }),
      )}
    />,
  );
  expect(screen.getByText('68 / 1,000')).toBeInTheDocument();
  expect(screen.getByText('거래 1,383건')).toBeInTheDocument();
});

it('거래가 5건보다 적어 시세가 없는 동은 거래 건수 없이 지금처럼 안내만 둔다', () => {
  render(<MapInfo {...props(area(null))} />);
  expect(screen.getByText('거래가 적어 시세를 내지 않았어요')).toBeInTheDocument();
  expect(screen.queryByText(/거래 \d/)).not.toBeInTheDocument();
});
