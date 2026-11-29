import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TutorialTour from '@/features/onboarding/ui/tutorial-tour/TutorialTour';
import { trackPostHogEvent } from '@/shared/lib/analytics/posthog';

vi.mock('@/shared/lib/analytics/posthog', () => ({ trackPostHogEvent: vi.fn() }));
vi.mock('@/features/property/api/useProperties', () => ({
  usePropertyList: () => ({ isSuccess: true, data: { pages: [{ content: [{ propertyId: 7 }] }] } }),
}));

const Where = () => <output aria-label="주소">{useLocation().pathname}</output>;

const show = (path = '/') => {
  const onClose = vi.fn();
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <TutorialTour onClose={onClose} />
    </MemoryRouter>,
  );
  return { onClose, user: userEvent.setup() };
};

const title = () => screen.getByRole('dialog').querySelector('h2')?.textContent;
const where = () => screen.getByLabelText('주소').textContent;

describe('TutorialTour', () => {
  beforeEach(() => vi.mocked(trackPostHogEvent).mockClear());
  afterEach(() => document.body.querySelectorAll('[data-tutorial]').forEach((element) => element.remove()));

  it('동네 찾기부터 메모까지 단계마다 그 화면으로 옮기고, 마지막에 완료로 닫는다', async () => {
    const { onClose, user } = show();
    expect(title()).toBe('출퇴근 시간으로 동네를 찾아요');
    expect(screen.getByText('동네 찾기')).toBeInTheDocument();
    const visited: Array<[string | null | undefined, string | null]> = [];
    for (let step = 0; step < 7; step += 1) {
      await user.click(screen.getByRole('button', { name: '다음' }));
      visited.push([title(), where()]);
    }
    expect(visited).toEqual([
      ['출퇴근 장소를 골라요', '/neighborhoods'],
      ['조건을 정하고 찾아요', '/neighborhoods'],
      ['결과에서 동네를 골라 봐요', '/neighborhoods'],
      ['마음에 드는 동네는 찜해요', '/neighborhoods'],
      ['본 방은 지도에서 기록해요', '/'],
      ['고칠 항목을 바로 눌러요', '/properties/7'],
      ['메모는 원하면 남겨요', '/properties/7'],
    ]);
    await user.click(screen.getByRole('button', { name: '완료' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(trackPostHogEvent).toHaveBeenCalledWith('tutorial_completed', { step: 'property-memo' });
  });

  it('건너뛰기는 지금 영역의 남은 단계를 넘기고 다음 영역 첫 단계로 간다', async () => {
    const { user } = show();
    await user.click(screen.getByRole('button', { name: '건너뛰기' }));
    expect(title()).toBe('마음에 드는 동네는 찜해요');
    expect(trackPostHogEvent).toHaveBeenCalledWith('tutorial_section_skipped', { section: 'finder' });
    await user.click(screen.getByRole('button', { name: '건너뛰기' }));
    expect(title()).toBe('본 방은 지도에서 기록해요');
    expect(where()).toBe('/');
  });

  it('끝내기와 Esc는 어느 단계에서든 닫는다', async () => {
    const { onClose, user } = show();
    await user.click(screen.getByRole('button', { name: '다음' }));
    await user.click(screen.getByRole('button', { name: '끝내기' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(trackPostHogEvent).toHaveBeenCalledWith('tutorial_closed', { step: 'finder-destination' });
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('가리킬 요소가 보이면 그 자리를 밝게 남기고, 아직 없으면 안내를 덧붙인다', async () => {
    const element = document.createElement('button');
    element.setAttribute('data-tutorial', 'finder-entry');
    element.getBoundingClientRect = () => ({ top: 10, left: 20, width: 100, height: 40 }) as DOMRect;
    document.body.append(element);
    const { user } = show();
    const spotlight = document.querySelector<HTMLElement>('[class*="TutorialTour-spotlight"]');
    expect(spotlight?.style.top).toBe('4px');
    expect(spotlight?.style.width).toBe('112px');
    for (let step = 0; step < 3; step += 1) await user.click(screen.getByRole('button', { name: '다음' }));
    await act(async () => undefined);
    expect(screen.getByRole('dialog')).toHaveTextContent('출퇴근 장소를 골라 찾으면 여기에 결과가 나와요.');
  });
});
