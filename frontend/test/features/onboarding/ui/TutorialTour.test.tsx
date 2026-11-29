import { act, render, screen, waitFor } from '@testing-library/react';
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

  it('동네 찾기부터 매물 수정까지 단계마다 그 화면으로 옮기고, 마지막에 완료로 닫는다', async () => {
    const { onClose, user } = show();
    expect(title()).toBe('출퇴근 시간으로 동네를 찾아요');
    expect(screen.getByText('동네 찾기')).toBeInTheDocument();
    // 단계 번호는 화면에 두지 않고 읽기 프로그램에만 알린다.
    expect(screen.queryByText(/\d+ \/ \d+/)).not.toBeInTheDocument();
    expect(screen.getByText(/7단계 중 1단계/)).toHaveClass('sr-only');
    const visited: Array<[string | null | undefined, string | null]> = [];
    for (let step = 0; step < 6; step += 1) {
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
    ]);
    await user.click(screen.getByRole('button', { name: '완료' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(trackPostHogEvent).toHaveBeenCalledWith('tutorial_completed', { step: 'property-edit' });
  });

  it('카드에는 끝내기와 다음만 두고, 마지막 단계는 완료 하나만 둔다', async () => {
    const { user } = show();
    expect(screen.queryByRole('button', { name: '건너뛰기' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '끝내기' })).toBeInTheDocument();
    for (let step = 0; step < 6; step += 1) await user.click(screen.getByRole('button', { name: '다음' }));
    expect(screen.getByRole('dialog').querySelectorAll('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: '완료' })).toBeInTheDocument();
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

  it('가리킬 요소가 없으면 강조 칸을 화면 가운데 점으로 두어 전체를 덮고, 요소가 보이면 그 자리로 옮긴다', () => {
    show();
    const spotlight = document.querySelector<HTMLElement>('[class*="TutorialTour-spotlight"]');
    expect(spotlight).toHaveAttribute('data-empty', 'true');
    expect(spotlight?.style.width).toBe('0px');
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

  it('강조한 요소를 직접 누르면 원래 동작은 그대로 일어나고 다음 단계로 넘어간다', async () => {
    const onEntry = vi.fn();
    const element = document.createElement('button');
    element.setAttribute('data-tutorial', 'finder-entry');
    element.getBoundingClientRect = () => ({ top: 10, left: 20, width: 100, height: 40 }) as DOMRect;
    element.addEventListener('click', onEntry);
    document.body.append(element);
    const { user } = show();
    await user.click(element);
    expect(onEntry).toHaveBeenCalledTimes(1);
    expect(title()).toBe('출퇴근 장소를 골라요');
    // 튜토리얼이 화면을 옮기지 않는다. 실제 동작이 옮긴 화면을 따른다.
    expect(where()).toBe('/');
  });

  it('출퇴근 장소를 고르면(고른 칸이 생기면) 다음 단계로 넘어간다', async () => {
    const { user } = show();
    await user.click(screen.getByRole('button', { name: '다음' }));
    expect(title()).toBe('출퇴근 장소를 골라요');
    const chosen = document.createElement('section');
    chosen.setAttribute('data-tutorial', 'finder-destination');
    chosen.setAttribute('data-chosen', 'true');
    chosen.getBoundingClientRect = () => ({ top: 10, left: 20, width: 100, height: 40 }) as DOMRect;
    document.body.append(chosen);
    await waitFor(() => expect(title()).toBe('조건을 정하고 찾아요'));
  });
});
