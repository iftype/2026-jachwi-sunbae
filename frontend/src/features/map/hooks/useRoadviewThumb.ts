import { useCallback, useState } from 'react';

import type { MapCoordinate } from '../lib/mapLocation';
import { attachRoadviewThumb } from '../lib/naverRoadviewThumb';
import type { RoadviewResult } from '../lib/roadview';
import useNaverPanoramaSdk from './useNaverPanoramaSdk';

export type RoadviewThumbState = { status: 'unavailable' | 'loading' | 'error' } | RoadviewResult;

/**
 * 매물 카드 사진 자리의 로드뷰 한 장면. 화면 전체에서 로드뷰 하나를 돌려써, 카드를 넘기면 자리만 바꾼다.
 * `enabled`가 처음 true가 될 때(카드가 화면에 들어올 때) 서브모듈을 받고, 받은 뒤 `slotRef`를 붙인 칸에 붙인다.
 * 결과는 자리마다 한 번 정해지므로, 자리가 바뀌면 부르는 쪽이 새로 붙인다(key).
 */
const useRoadviewThumb = (target: MapCoordinate, enabled: boolean) => {
  const sdk = useNaverPanoramaSdk(enabled);
  const [result, setResult] = useState<RoadviewResult | null>(null);
  const { latitude, longitude } = target;
  const slotRef = useCallback(
    (element: HTMLDivElement | null) => {
      if (element === null) return;
      return attachRoadviewThumb(element, { latitude, longitude }, setResult);
    },
    [latitude, longitude],
  );
  const state: RoadviewThumbState = !sdk.isLive
    ? { status: 'unavailable' }
    : sdk.isError
      ? { status: 'error' }
      : (result ?? { status: 'loading' });
  return { state, isSdkReady: sdk.isReady, slotRef };
};

export default useRoadviewThumb;
