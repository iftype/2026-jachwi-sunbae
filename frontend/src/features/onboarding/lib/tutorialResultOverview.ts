import { useSyncExternalStore } from 'react';

/**
 * 튜토리얼이 동네 찾기 결과 단계로 넘어갈 때, 결과가 나오면 칠해진 동네가 한눈에 보이게 지도를 넓혀 달라는 요청.
 * 튜토리얼에서만 켜지고, 동네 찾기 화면이 결과를 맞춘 뒤 끈다. 평소 동네 찾기 시점은 바꾸지 않는다.
 */
let requested = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export const requestResultOverview = () => {
  requested = true;
  notify();
};

export const clearResultOverview = () => {
  if (!requested) return;
  requested = false;
  notify();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useResultOverviewRequest = () =>
  useSyncExternalStore(
    subscribe,
    () => requested,
    () => false,
  );
