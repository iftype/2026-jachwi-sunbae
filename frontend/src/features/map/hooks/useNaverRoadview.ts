import { useQuery } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { usePublicConfig } from '@/shared/config/PublicConfigContext';

import type { MapCoordinate } from '../lib/mapLocation';
import { loadNaverPanorama } from '../lib/naverMapEngine';
import { mountNaverRoadview } from '../lib/naverRoadview';
import type { RoadviewResult } from '../lib/roadview';

export type NaverRoadviewState =
  /** 실제 네이버 지도를 쓰지 않는 설정(데모 지도, Client ID 없음). 로드뷰 칸을 두지 않는다. */
  { status: 'unavailable' } | { status: 'loading' } | { status: 'error' } | RoadviewResult;

/**
 * 매물 자리의 네이버 로드뷰. `enabled`가 처음 true가 될 때(칸이 화면에 들어올 때) 로드뷰 서브모듈을 받는다.
 * 받은 뒤 `viewRef`를 붙인 칸에 로드뷰를 띄운다. 결과는 처음 찾은 한 번만 남기므로, 자리가 바뀌면 부르는 쪽이 새로 붙인다(key).
 */
const useNaverRoadview = (target: MapCoordinate, enabled: boolean) => {
  const config = usePublicConfig();
  const clientId = config.mapProviderMode === 'naver' ? (config.naverMapClientId ?? '') : '';
  const isLive = clientId !== '';
  const sdk = useQuery({
    queryKey: ['naver-panorama-sdk', clientId],
    queryFn: async () => {
      await loadNaverPanorama(clientId);
      return true;
    },
    enabled: isLive && enabled,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  const [result, setResult] = useState<RoadviewResult | null>(null);
  const { latitude, longitude } = target;
  const viewRef = useCallback(
    (element: HTMLDivElement | null) => {
      if (element === null) return;
      return mountNaverRoadview(element, { latitude, longitude }, setResult);
    },
    [latitude, longitude],
  );

  const state: NaverRoadviewState = !isLive
    ? { status: 'unavailable' }
    : sdk.isError
      ? { status: 'error' }
      : (result ?? { status: 'loading' });
  return { state, isSdkReady: sdk.isSuccess, viewRef };
};

export default useNaverRoadview;
