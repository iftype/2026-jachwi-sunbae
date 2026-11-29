import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { RecordsState } from '@/pages/design-records/hooks/useRecords';
import RecordGroupList from '@/pages/design-records/ui/record-group/RecordGroupList';
import RecordList from '@/pages/design-records/ui/record-list/RecordList';
import type { PropertySummary } from '@/features/property/model/Property';

vi.mock('@/features/property/ui/property-card/PropertyCard', () => ({
  default: ({ property, showRoadview }: { property: PropertySummary; showRoadview?: boolean }) => (
    <div data-roadview={showRoadview ? 'true' : undefined}>{property.name}</div>
  ),
}));
vi.mock('@/pages/design-records/ui/record-list/RecordCardMenu', () => ({ default: () => null }));
vi.mock('@/pages/design-records/ui/record-compare-link/RecordCompareLink', () => ({ default: () => null }));

const record = (id: string, photo = false) =>
  ({
    id,
    name: `매물 ${id}`,
    summary: { name: `매물 ${id}`, photoUrls: photo ? [`https://example.com/${id}.jpg`] : [] },
  }) as unknown as RecordsState['records'][number];

/** 로드뷰를 덮은 카드 이름. 로드뷰는 화면에 하나만 둔다. */
const roadviewCards = () =>
  screen
    .queryAllByText(/^매물 /)
    .filter((card) => card.dataset.roadview === 'true')
    .map((card) => card.textContent);

describe('RecordGroupList', () => {
  it('목록 칸 폭을 시트 폭에 묶어 긴 매물 이름이 카드를 시트 밖으로 밀어내지 않는다', () => {
    render(<RecordGroupList records={[record('1'), record('2')]} onNotice={() => undefined} />);
    const list = screen.getByRole('list');
    expect(screen.getAllByText(/^매물 /)).toHaveLength(2);
    // 기본(auto) 칸은 자식의 최소 폭(한 줄로 둔 이름 전체)까지 넓어진다. 0까지 줄어들 수 있어야 시트 폭을 넘지 않는다.
    expect(getComputedStyle(list).gridTemplateColumns).toBe('minmax(0, 1fr)');
  });

  it('매물 하나를 고른 시트는 그 카드에 로드뷰를 덮는다', () => {
    render(<RecordGroupList records={[record('1')]} onNotice={() => undefined} />);
    expect(roadviewCards()).toEqual(['매물 1']);
  });

  it('사진이 있는 매물을 하나 고른 시트도 그 카드에 로드뷰를 덮는다', () => {
    render(<RecordGroupList records={[record('1', true)]} onNotice={() => undefined} />);
    expect(roadviewCards()).toEqual(['매물 1']);
  });

  it('묶음에서 고른 매물은 사진이 있어도 그 카드에 로드뷰를 덮는다', () => {
    render(<RecordGroupList records={[record('1', true), record('2')]} selectedId="1" onNotice={() => undefined} />);
    expect(roadviewCards()).toEqual(['매물 1']);
  });

  it('겹친 매물 묶음은 사진 없는 첫 카드 한 장에만 로드뷰를 덮고 나머지는 집 그림으로 둔다', () => {
    render(<RecordGroupList records={[record('1', true), record('2'), record('3')]} onNotice={() => undefined} />);
    expect(roadviewCards()).toEqual(['매물 2']);
  });

  it('묶음에서 고른 매물이 있으면 그 카드로 로드뷰를 옮긴다', () => {
    const records = [record('1'), record('2'), record('3')];
    const { rerender } = render(<RecordGroupList records={records} selectedId="3" onNotice={() => undefined} />);
    expect(roadviewCards()).toEqual(['매물 3']);
    rerender(<RecordGroupList records={records} selectedId="2" onNotice={() => undefined} />);
    expect(roadviewCards()).toEqual(['매물 2']);
  });

  it('옆 칸 상세가 로드뷰를 보이는 동안에는 어느 카드에도 덮지 않는다', () => {
    render(
      <RecordGroupList
        records={[record('1'), record('2')]}
        selectedId="2"
        showsRoadview={false}
        onNotice={() => undefined}
      />,
    );
    expect(roadviewCards()).toEqual([]);
  });
});

describe('RecordList', () => {
  it('고른 매물이 없는 목록은 어느 카드에도 로드뷰를 덮지 않는다', () => {
    render(<RecordList records={[record('1'), record('2')]} district="전체" onNotice={() => undefined} />);
    expect(roadviewCards()).toEqual([]);
  });

  it('데스크탑에서 고른 매물 카드 하나에만 로드뷰를 덮는다', () => {
    render(
      <RecordList
        records={[record('1'), record('2')]}
        district="전체"
        selectedId="2"
        showsSelectedRoadview
        onNotice={() => undefined}
      />,
    );
    expect(roadviewCards()).toEqual(['매물 2']);
  });

  it('고른 카드라도 로드뷰를 켜지 않으면 집 그림 그대로 둔다', () => {
    render(
      <RecordList records={[record('1'), record('2')]} district="전체" selectedId="2" onNotice={() => undefined} />,
    );
    expect(roadviewCards()).toEqual([]);
  });
});
