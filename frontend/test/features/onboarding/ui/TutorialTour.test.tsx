import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearResultOverview, useResultOverviewRequest } from '@/features/onboarding/lib/tutorialResultOverview';
import TutorialTour from '@/features/onboarding/ui/tutorial-tour/TutorialTour';
import { trackPostHogEvent } from '@/shared/lib/analytics/posthog';

vi.mock('@/shared/lib/analytics/posthog', () => ({ trackPostHogEvent: vi.fn() }));
const Where = () => {
  const location = useLocation();
  const isOverviewRequested = useResultOverviewRequest();
  return (
    <>
      <output aria-label="결과 한눈에 보기 요청">{String(isOverviewRequested)}</output>
      <output aria-label="주소">{location.pathname}</output>
      <output aria-label="이동 상태">{JSON.stringify(location.state)}</output>
    </>
  );
};

/** 화면에 보이는(크기가 있는) 요소를 문서에 붙인다. 누르면 `onClick`을 부른다. */
const place = (tag: string, attributes: Record<string, string>, onClick?: () => void) => {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.getBoundingClientRect = () => ({ top: 10, left: 20, width: 100, height: 40 }) as DOMRect;
  if (onClick) element.addEventListener('click', onClick);
  document.body.append(element);
  return element;
};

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
  afterEach(() =>
    document.body.querySelectorAll('[data-test-placed], [data-tutorial]').forEach((element) => element.remove()),
  );

  it('아무것도 하지 않고 다음만 눌러도 초기값으로 결과까지 찾고 예시 매물 상세에서 완료로 닫는다', async () => {
    const { onClose, user } = show();
    expect(title()).toBe('출퇴근 시간으로 동네를 찾아요');
    expect(screen.getByText('동네 찾기')).toBeInTheDocument();
    // 단계 번호는 화면에 두지 않고 읽기 프로그램에만 알린다.
    expect(screen.queryByText(/\d+ \/ \d+/)).not.toBeInTheDocument();
    expect(screen.getByText(/7단계 중 1단계/)).toHaveClass('sr-only');
    const visited: Array<[string | null | undefined, string | null]> = [];
    for (let step = 0; step < 5; step += 1) {
      await user.click(screen.getByRole('button', { name: '다음' }));
      visited.push([title(), where()]);
      // 출퇴근 장소를 고르지 않고 넘기면 초기값(강남역)으로 바로 찾게 보낸다.
      if (step === 1) expect(screen.getByLabelText('이동 상태')).toHaveTextContent('"analyzeCommute":true');
    }
    expect(visited).toEqual([
      ['출퇴근 장소를 골라요', '/neighborhoods'],
      ['결과에서 동네를 골라 봐요', '/neighborhoods'],
      ['마음에 드는 동네는 찜해요', '/neighborhoods'],
      ['본 방은 지도에서 기록해요', '/'],
      // 실제 매물을 만들지 않고 예시 매물 상세로 등록 뒤 화면을 보인다.
      ['고칠 항목을 바로 눌러요', '/properties/-1'],
    ]);
    await user.click(screen.getByRole('button', { name: '완료' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(trackPostHogEvent).toHaveBeenCalledWith('tutorial_completed', { step: 'property-edit' });
  });

  it('카드에는 끝내기와 다음만 두고, 마지막 단계는 완료 하나만 둔다', async () => {
    const { user } = show();
    expect(screen.queryByRole('button', { name: '건너뛰기' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '끝내기' })).toBeInTheDocument();
    for (let step = 0; step < 5; step += 1) await user.click(screen.getByRole('button', { name: '다음' }));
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
    // 출퇴근 장소 없이 넘기면 결과 단계로 바로 간다. 결과가 아직 없으면 할 일을 덧붙인다.
    for (let step = 0; step < 2; step += 1) await user.click(screen.getByRole('button', { name: '다음' }));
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

  it('출퇴근 장소를 고른 사람은 그 값으로 찾기 버튼을 대신 누르고 결과 단계로 간다', async () => {
    const onSubmit = vi.fn();
    const { user } = show('/neighborhoods');
    await user.click(screen.getByRole('button', { name: '다음' }));
    place('section', { 'data-tutorial': 'finder-destination', 'data-chosen': 'true', 'data-test-placed': '' });
    await waitFor(() => expect(title()).toBe('조건을 정하고 찾아요'));
    place('button', { 'data-tutorial': 'finder-submit', 'data-test-placed': '' }, onSubmit);
    await user.click(screen.getByRole('button', { name: '다음' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(title()).toBe('결과에서 동네를 골라 봐요');
    expect(screen.getByLabelText('이동 상태')).not.toHaveTextContent('analyzeCommute');
  });

  it('결과에서 동네를 고르지 않고 넘기면 첫 동네를 고르고, 찜하지 않고 넘기면 그 동네를 찜한 뒤 넘어간다', async () => {
    const onArea = vi.fn();
    const onBookmark = vi.fn();
    const { user } = show('/neighborhoods');
    await user.click(screen.getByRole('button', { name: '다음' }));
    await user.click(screen.getByRole('button', { name: '다음' }));
    expect(title()).toBe('결과에서 동네를 골라 봐요');
    place('button', { 'data-region-label': '1168064000', 'data-test-placed': '' }, onArea);
    await user.click(screen.getByRole('button', { name: '다음' }));
    expect(onArea).toHaveBeenCalledTimes(1);
    expect(title()).toBe('마음에 드는 동네는 찜해요');
    place('button', { 'aria-label': '찜한 동네에 추가', 'data-test-placed': '' }, onBookmark);
    await user.click(screen.getByRole('button', { name: '다음' }));
    expect(onBookmark).toHaveBeenCalledTimes(1);
    // 별이 켜지는 모습을 잠깐 보인 뒤 기록 지도로 넘어간다.
    expect(title()).toBe('마음에 드는 동네는 찜해요');
    await waitFor(() => expect(title()).toBe('본 방은 지도에서 기록해요'), { timeout: 2000 });
    await waitFor(() => expect(where()).toBe('/'));
  });

  it('결과 단계로 넘어갈 때만 결과가 한눈에 보이게 지도를 넓혀 달라고 요청하고, 다음 단계로 가면 거둔다', async () => {
    clearResultOverview();
    const { user } = show('/neighborhoods');
    const requested = () => screen.getByLabelText('결과 한눈에 보기 요청').textContent;
    expect(requested()).toBe('false');
    await user.click(screen.getByRole('button', { name: '다음' }));
    expect(requested()).toBe('false');
    await user.click(screen.getByRole('button', { name: '다음' }));
    expect(title()).toBe('결과에서 동네를 골라 봐요');
    expect(requested()).toBe('true');
    await user.click(screen.getByRole('button', { name: '다음' }));
    expect(requested()).toBe('false');
  });
});
