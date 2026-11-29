import { useCallback, useState } from 'react';

/**
 * 붙인 요소가 화면(과 그 주변 `rootMargin`)에 처음 들어왔는지 알려 준다. 한 번 들어오면 계속 true다.
 * 화면 아래에 있는 무거운 것을 보일 때만 불러올 때 쓴다. `IntersectionObserver`가 없는 환경에서는 바로 true다.
 */
const useFirstVisible = <T extends Element>(rootMargin = '200px') => {
  const [isVisible, setIsVisible] = useState(false);
  const ref = useCallback(
    (element: T | null) => {
      if (element === null) return;
      if (typeof IntersectionObserver === 'undefined') {
        setIsVisible(true);
        return;
      }
      const observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          setIsVisible(true);
          observer.disconnect();
        },
        { rootMargin },
      );
      observer.observe(element);
      return () => observer.disconnect();
    },
    [rootMargin],
  );
  return [ref, isVisible] as const;
};

export default useFirstVisible;
