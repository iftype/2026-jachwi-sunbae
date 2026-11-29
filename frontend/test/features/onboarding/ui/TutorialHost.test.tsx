import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { TUTORIAL_START_STATE } from '@/features/onboarding/lib/tutorialStart';
import TutorialHost from '@/features/onboarding/ui/tutorial-host/TutorialHost';

vi.mock('@/shared/lib/analytics/posthog', () => ({ trackPostHogEvent: vi.fn() }));
vi.mock('@/features/onboarding/ui/tutorial-tour/TutorialTour', () => ({
  default: ({ onClose }: { onClose: () => void }) => (
    <div role="dialog" aria-label="튜토리얼">
      <button type="button" onClick={onClose}>
        끝내기
      </button>
    </div>
  ),
}));

const show = () =>
  render(
    <MemoryRouter>
      <Link to="/" state={TUTORIAL_START_STATE}>
        사용방법
      </Link>
      <Link to="/neighborhoods">동네 찾기</Link>
      <TutorialHost />
    </MemoryRouter>,
  );

describe('TutorialHost', () => {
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
});
