import { lazy, Suspense, useState } from 'react';
import { useLocation } from 'react-router-dom';

import { LogScreen } from '@/shared/lib/analytics/logging';

import { isTutorialStart } from '../../lib/tutorialStart';

// 튜토리얼을 열 때만 받는다. 첫 화면 번들에는 시작 표시를 읽는 이 틀만 들어간다.
const TutorialTour = lazy(() => import('../tutorial-tour/TutorialTour'));

/**
 * 사용 가이드 튜토리얼의 자리. 화면 이동에 시작 표시(`TUTORIAL_START_STATE`)가 붙어 오면 그 이동마다 처음부터 연다.
 * 튜토리얼이 화면을 옮겨 다녀도 닫히지 않도록 라우트 밖, 앱 맨 위에 둔다.
 */
const TutorialHost = () => {
  const location = useLocation();
  const [startedKey, setStartedKey] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  // 같은 이동(location.key)으로 다시 그려질 때는 다시 열지 않는다. 닫은 뒤에도 그 이동에 머무는 동안은 닫힌 채 둔다.
  if (isTutorialStart(location.state) && startedKey !== location.key) {
    setStartedKey(location.key);
    setIsOpen(true);
  }
  if (!isOpen || startedKey === null) return null;
  return (
    <LogScreen key={startedKey} event="tutorial_started">
      <Suspense fallback={null}>
        <TutorialTour key={startedKey} onClose={() => setIsOpen(false)} />
      </Suspense>
    </LogScreen>
  );
};

export default TutorialHost;
