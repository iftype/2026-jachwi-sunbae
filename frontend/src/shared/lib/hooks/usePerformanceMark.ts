import { useCallback, useSyncExternalStore } from 'react';

const hasMark = (name: string) =>
  typeof performance !== 'undefined' &&
  typeof performance.getEntriesByName === 'function' &&
  performance.getEntriesByName(name, 'mark').length > 0;

/**
 * 이 페이지에서 User Timing 표시(`performance.mark`)가 남았는지. 남으면 true로 바뀐다.
 * 화면이 다 그려진 뒤에 할 급하지 않은 일을 그 표시 뒤로 미룰 때 쓴다. `enabled`가 false면 지켜보지 않는다.
 */
const usePerformanceMark = (name: string, enabled = true): boolean => {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (!enabled || typeof PerformanceObserver === 'undefined') return () => undefined;
      const observer = new PerformanceObserver(notify);
      try {
        observer.observe({ type: 'mark' });
      } catch {
        // 표시를 지켜볼 수 없는 환경이면 처음 읽은 값만 쓴다.
      }
      return () => observer.disconnect();
    },
    [enabled],
  );
  return useSyncExternalStore(
    subscribe,
    () => enabled && hasMark(name),
    () => false,
  );
};

export default usePerformanceMark;
