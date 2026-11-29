import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Link, MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TUTORIAL_AUTO_SEEN_KEY, TUTORIAL_START_STATE } from '@/features/onboarding/lib/tutorialStart';
import TutorialHost from '@/features/onboarding/ui/tutorial-host/TutorialHost';
import { propertyQueryKeys } from '@/features/property/api/propertyQueryKeys';

vi.mock('@/shared/lib/analytics/posthog', () => ({ trackPostHogEvent: vi.fn() }));
const state = vi.hoisted(() => ({ mapReady: false, records: [] as { propertyId: number }[] }));
vi.mock('@/shared/lib/hooks/usePerformanceMark', () => ({ default: () => state.mapReady }));

vi.mock('@/features/onboarding/ui/tutorial-tour/TutorialTour', () => ({
  default: ({ onClose }: { onClose: () => void }) => (
    <div role="dialog" aria-label="튜토리얼">
      <button type="button" onClick={onClose}>
        끝내기
      </button>
    </div>
  ),
}));

/** 기록 지도가 받아 둔 매물 목록 캐시를 흉내 낸다. */
const withRecords = (children: ReactNode) => {
  const client = new QueryClient();
  client.setQueryData(propertyQueryKeys.list(''), { pages: [{ content: state.records }], pageParams: [0] });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

const tree = () =>
  withRecords(
    <MemoryRouter initialEntries={['/']}>
      <Link to="/" state={TUTORIAL_START_STATE}>
        사용방법
      </Link>
      <Link to="/neighborhoods">동네 찾기</Link>
      <TutorialHost />
    </MemoryRouter>,
  );

const show = () => render(tree());

describe('TutorialHost', () => {
  beforeEach(() => {
    state.mapReady = false;
    state.records = [];
    // 메뉴로 여는 경로만 보는 테스트는 저절로 열기를 이미 본 것으로 둔다.
    localStorage.setItem(TUTORIAL_AUTO_SEEN_KEY, 'true');
  });

  it('시작 표시가 붙은 이동이 오기 전에는 아무것도 그리지 않는다', () => {
    show();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('사용방법을 누를 때마다 튜토리얼을 열고, 닫으면 다른 화면으로 옮겨도 다시 열리지 않는다', async () => {
    show();
    const user = userEvent.setup();
    await user.click(screen.getByRole('link', { name: '사용방법' }));
    expect(await screen.findByRole('dialog', { name: '튜토리얼' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '끝내기' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: '동네 찾기' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: '사용방법' }));
    expect(await screen.findByRole('dialog', { name: '튜토리얼' })).toBeInTheDocument();
  });

  it('처음 온 사람에게는 지도에 마커가 붙은 뒤 한 번 저절로 열고, 다시 들어와도 열지 않는다', async () => {
    localStorage.removeItem(TUTORIAL_AUTO_SEEN_KEY);
    const view = show();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    state.mapReady = true;
    view.rerender(tree());
    expect(await screen.findByRole('dialog', { name: '튜토리얼' })).toBeInTheDocument();
    expect(localStorage.getItem(TUTORIAL_AUTO_SEEN_KEY)).toBe('true');
    view.unmount();
    show();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('기록한 방이 있는 회원에게는 저절로 열지 않는다', () => {
    localStorage.removeItem(TUTORIAL_AUTO_SEEN_KEY);
    state.mapReady = true;
    state.records = [{ propertyId: 1 }];
    show();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
