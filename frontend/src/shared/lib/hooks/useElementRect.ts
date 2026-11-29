import { useCallback, useSyncExternalStore } from 'react';

export type ElementRect = { top: number; left: number; width: number; height: number };

/** 위치를 다시 읽는 간격. 화면이 바뀌어 요소가 생기거나 옮겨 가는 것을 따라간다. */
const POLL_MS = 200;

/** 선택자 목록에서 화면에 보이는(크기가 있는) 첫 요소를 찾는다. */
export const findVisibleElement = (selectors: readonly string[]): HTMLElement | null => {
  for (const selector of selectors) {
    if (selector === '') continue;
    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) return element;
    }
  }
  return null;
};

const NO_RECT = '';

const readRect = (selectors: readonly string[]): string => {
  const element = findVisibleElement(selectors);
  if (element === null) return NO_RECT;
  const { top, left, width, height } = element.getBoundingClientRect();
  return [top, left, width, height].map(Math.round).join(',');
};

const parseRect = (value: string): ElementRect | null => {
  if (value === NO_RECT) return null;
  const [top = 0, left = 0, width = 0, height = 0] = value.split(',').map(Number);
  return { top, left, width, height };
};

/**
 * 선택자 목록 중 화면에 보이는 첫 요소의 화면 위치를 따라간다. 요소가 없으면 `null`이다.
 * 화면 이동 뒤 늦게 생기는 요소와 스크롤, 창 크기 변화를 따라가도록 짧은 간격으로 다시 읽는다.
 * 새 요소를 처음 찾으면 화면 안으로 스크롤한다.
 */
const useElementRect = (selectors: readonly string[]): ElementRect | null => {
  const key = selectors.join('|');
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = key.split('|');
      let lastElement: HTMLElement | null = null;
      const tick = () => {
        const element = findVisibleElement(list);
        if (element !== null && element !== lastElement) {
          element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        }
        lastElement = element;
        notify();
      };
      tick();
      const timer = window.setInterval(tick, POLL_MS);
      window.addEventListener('resize', notify);
      window.addEventListener('scroll', notify, true);
      return () => {
        window.clearInterval(timer);
        window.removeEventListener('resize', notify);
        window.removeEventListener('scroll', notify, true);
      };
    },
    [key],
  );
  const value = useSyncExternalStore(
    subscribe,
    () => readRect(key.split('|')),
    () => NO_RECT,
  );
  return parseRect(value);
};

export default useElementRect;
