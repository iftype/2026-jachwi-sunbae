import { within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { expect } from 'vitest';

/**
 * 공용 바텀시트를 쓰는 화면이 끌기 세 단계(제목만, 처음, 크게)를 모두 오가는지, 끝까지 올려도 화면 전체 페이지로 열지 않는지 확인한다.
 * jsdom에는 레이아웃이 없어 손잡이의 위·아래 화살표로 한 단계씩 옮긴다.
 */
export const expectSheetStages = async (user: UserEvent, sheet: HTMLElement) => {
  expect(sheet).toHaveAttribute('data-mode', 'default');
  within(sheet).getByRole('button', { name: '상세 패널 높이 조절' }).focus();
  await user.keyboard('{ArrowDown}');
  expect(sheet).toHaveAttribute('data-mode', 'peek');
  await user.keyboard('{ArrowUp}');
  expect(sheet).toHaveAttribute('data-mode', 'default');
  await user.keyboard('{ArrowUp}');
  expect(sheet).toHaveAttribute('data-mode', 'expanded');
  await user.keyboard('{ArrowUp}');
  expect(sheet).toHaveAttribute('data-mode', 'expanded');
  expect(within(sheet).getByRole('button', { name: '상세 패널 높이 조절' })).toBeInTheDocument();
  await user.keyboard('{ArrowDown}');
  expect(sheet).toHaveAttribute('data-mode', 'default');
};
