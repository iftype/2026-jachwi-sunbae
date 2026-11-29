import { useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useLocation } from 'react-router-dom';

import { MAP_TIMING } from '@/features/map/lib/mapTiming';
import { propertyQueryKeys } from '@/features/property/api/propertyQueryKeys';
import { LogScreen } from '@/shared/lib/analytics/logging';
import usePerformanceMark from '@/shared/lib/hooks/usePerformanceMark';
import { RECORDS_PATH } from '@/shared/lib/navigation/appPaths';

import {
  countFirstPageProperties,
  hasSeenAutoTutorial,
  isTutorialStart,
  markAutoTutorialSeen,
} from '../../lib/tutorialStart';

// 튜토리얼을 열 때만 받는다. 첫 화면 번들에는 시작 표시를 읽는 이 틀만 들어간다.
const TutorialTour = lazy(() => import('../tutorial-tour/TutorialTour'));

const AUTO_KEY = 'auto';

/**
 * 사용 가이드 튜토리얼의 자리. 화면 이동에 시작 표시(`TUTORIAL_START_STATE`)가 붙어 오면 그 이동마다 처음부터 연다.
 * 처음 온 사람(이 브라우저에서 저절로 연 적이 없고 기록한 방이 없는 사람)에게는 본 방 기록 지도에서 한 번 저절로 연다.
 * 첫 화면을 늦추지 않도록 지도에 매물 마커가 붙은 뒤(`jachwi:map-overlay-attached`)에 열고, 연 순간 봤음으로 저장한다.
 * 튜토리얼이 화면을 옮겨 다녀도 닫히지 않도록 라우트 밖, 앱 맨 위에 둔다.
 */
const TutorialHost = () => {
  const location = useLocation();
  const [startedKey, setStartedKey] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isAutoSeen] = useState(hasSeenAutoTutorial);
  const watchesAuto = !isAutoSeen && startedKey === null && location.pathname === RECORDS_PATH;
  const isMapReady = usePerformanceMark(MAP_TIMING.overlayAttached, watchesAuto);
  // 마커가 붙었으면 기록 지도가 받은 매물 목록이 캐시에 있다. 목록 API 코드를 첫 화면 번들에 넣지 않도록 캐시만 읽는다.
  // 기록한 방이 있는 회원은 처음 온 사람으로 보지 않는다.
  const queryClient = useQueryClient();
  const recordCount =
    watchesAuto && isMapReady ? countFirstPageProperties(queryClient.getQueryData(propertyQueryKeys.list(''))) : null;
  // 같은 이동(location.key)으로 다시 그려질 때는 다시 열지 않는다. 닫은 뒤에도 그 이동에 머무는 동안은 닫힌 채 둔다.
  if (isTutorialStart(location.state) && startedKey !== location.key) {
    setStartedKey(location.key);
    setIsOpen(true);
  } else if (recordCount === 0) {
    markAutoTutorialSeen();
    setStartedKey(AUTO_KEY);
    setIsOpen(true);
  }
  if (!isOpen || startedKey === null) return null;
  return (
    <LogScreen
      key={startedKey}
      event="tutorial_started"
      params={{ trigger: startedKey === AUTO_KEY ? 'auto' : 'menu' }}
    >
      <Suspense fallback={null}>
        <TutorialTour key={startedKey} onClose={() => setIsOpen(false)} />
      </Suspense>
    </LogScreen>
  );
};

export default TutorialHost;
