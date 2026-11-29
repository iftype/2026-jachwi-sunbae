import { useEffect, useEffectEvent } from 'react';

/**
 * `enabled`인 동안 문서 어디에서든 누름이 일어나면 `onClick`을 부른다. 누름은 막지 않고 원래 동작이 그대로 일어난다.
 * 화면 위에 떠 있는 안내가 사용자가 실제 요소를 눌렀는지 알아야 할 때 쓴다. 잡는 단계(capture)에서 들어 요소가 전파를 멈춰도 놓치지 않는다.
 * `onClick`은 누를 때의 최신 함수여서, 바뀔 때마다 구독을 다시 걸지 않는다.
 */
const useDocumentClick = (onClick: (event: MouseEvent) => void, enabled = true) => {
  const handle = useEffectEvent(onClick);
  useEffect(() => {
    if (!enabled) return;
    const listener = (event: MouseEvent) => handle(event);
    document.addEventListener('click', listener, true);
    return () => document.removeEventListener('click', listener, true);
  }, [enabled]);
};

export default useDocumentClick;
