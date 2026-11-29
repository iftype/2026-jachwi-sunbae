import { describe, expect, it, vi } from 'vitest';

import { focusElement } from '@/shared/lib/focus/focusElement';

const button = () => {
  const element = document.createElement('button');
  document.body.append(element);
  const focus = vi.spyOn(element, 'focus');
  return { element, focus };
};

describe('focusElement', () => {
  it('터치나 마우스로 연 뒤에는 초점만 옮기고 초점 테두리는 그리지 않는다', () => {
    document.dispatchEvent(new Event('pointerdown'));
    const { element, focus } = button();
    focusElement(element, { preventScroll: true });
    expect(focus).toHaveBeenCalledWith({ preventScroll: true, focusVisible: false });
    expect(document.activeElement).toBe(element);
  });

  it('키보드로 연 뒤에는 초점 테두리를 보인다', () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    const { element, focus } = button();
    focusElement(element);
    expect(focus).toHaveBeenCalledWith({ preventScroll: undefined, focusVisible: true });
  });

  it('요소가 없으면 아무것도 하지 않는다', () => {
    expect(() => focusElement(null)).not.toThrow();
  });
});
