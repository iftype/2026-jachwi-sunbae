import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import useFirstVisible from '@/shared/lib/hooks/useFirstVisible';

const Probe = () => {
  const [ref, isVisible] = useFirstVisible<HTMLDivElement>();
  return <div ref={ref}>{isVisible ? '보임' : '안 보임'}</div>;
};

afterEach(() => vi.unstubAllGlobals());

it('IntersectionObserver가 없는 환경에서는 바로 보인다고 본다', () => {
  vi.stubGlobal('IntersectionObserver', undefined);
  render(<Probe />);
  expect(screen.getByText('보임')).toBeInTheDocument();
});

it('화면에 들어오기 전에는 안 보인다고 보고, 떼면 지켜보기를 멈춘다', () => {
  const disconnect = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect = disconnect;
    },
  );
  const view = render(<Probe />);
  expect(screen.getByText('안 보임')).toBeInTheDocument();
  view.unmount();
  expect(disconnect).toHaveBeenCalled();
});
