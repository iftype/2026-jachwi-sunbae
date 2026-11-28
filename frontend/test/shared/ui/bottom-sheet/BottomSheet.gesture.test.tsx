import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import BottomSheet from '@/shared/ui/bottom-sheet/BottomSheet';

/** jsdom은 레이아웃이 없어 시트 300px, 부모 800px로 정해 둔다. */
const renderSheet = (props: Partial<Parameters<typeof BottomSheet>[0]> = {}) => {
  const onClose = vi.fn();
  render(
    <div>
      <BottomSheet title="선택한 매물" onClose={onClose} collapsible {...props}>
        <p>내용</p>
      </BottomSheet>
    </div>,
  );
  const sheet = screen.getByRole('region', { name: '선택한 매물' });
  const handle = screen.getByRole('button', { name: '상세 패널 높이 조절' });
  vi.spyOn(sheet, 'getBoundingClientRect').mockImplementation(() => {
    const inline = sheet.style.getPropertyValue('--sheet-height');
    return { height: inline ? Number.parseFloat(inline) : 300 } as DOMRect;
  });
  const parent = sheet.parentElement;
  if (parent !== null) vi.spyOn(parent, 'getBoundingClientRect').mockReturnValue({ height: 800 } as DOMRect);
  return { sheet, handle, onClose };
};

describe('BottomSheet 손잡이 끌기', () => {
  it('손잡이에서 옆으로 쓸면 시트를 끌지 않고, 손을 떼도 높이가 그대로다', () => {
    const { sheet, handle } = renderSheet();
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 100, clientY: 600 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 140, clientY: 590 });
    // 가로로 시작한 뒤 위로 올려도 이번 누름은 시트 끌기가 아니다.
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 160, clientY: 300 });
    expect(sheet).not.toHaveAttribute('data-dragging');
    expect(sheet.style.transform).toBe('');
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 160, clientY: 300 });
    fireEvent.click(handle);
    expect(sheet).toHaveAttribute('data-mode', 'default');
  });

  it('접힌 시트의 손잡이를 옆으로 쓸고 떼면 누르기로 치지 않아 펼치지 않는다', () => {
    const { sheet, handle } = renderSheet({ initialMode: 'peek' });
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 100, clientY: 700 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 180, clientY: 690 });
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 180, clientY: 690 });
    fireEvent.click(handle);
    expect(sheet).toHaveAttribute('data-mode', 'peek');
  });

  it('세로로 끌면 시트를 끌고, 끝까지 올려도 부모의 75% 위로는 올라가지 않는다', () => {
    const { sheet, handle } = renderSheet();
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 100, clientY: 600 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 102, clientY: 0 });
    expect(sheet).toHaveAttribute('data-dragging', 'true');
    expect(sheet.style.getPropertyValue('--sheet-height')).toBe('600px');
    // 끄는 동안에도 3D 변환으로 두어 시트가 자기 레이어에서 내려오지 않게 한다.
    expect(sheet.style.transform).toBe('translate3d(0, 0px, 0)');
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 102, clientY: 0 });
    expect(sheet).toHaveAttribute('data-mode', 'expanded');
  });

  it('처음 높이를 75%보다 크게 주어도 75%로 연다', () => {
    const { sheet } = renderSheet({ initialHeightPercent: 88 });
    expect(sheet.style.getPropertyValue('--sheet-default-height')).toBe('75%');
  });
});
