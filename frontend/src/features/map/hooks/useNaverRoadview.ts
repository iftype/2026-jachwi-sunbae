import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { usePublicConfig } from '@/shared/config/PublicConfigContext';

import type { MapCoordinate } from '../lib/mapLocation';
import { loadNaverPanorama } from '../lib/naverMapEngine';
import { type MountedRoadview, mountNaverRoadview } from '../lib/naverRoadview';
import { isPovAway, roadviewPovToward, type RoadviewResult, type RoadviewSight } from '../lib/roadview';
import { roadviewSightStore } from '../lib/roadviewSightStore';

/** 이보다 덜 돌렸으면 지도의 시야를 다시 그리지 않는다. */
const SIGHT_STEP_DEGREES = 1;

export type NaverRoadviewState =
  /** 실제 네이버 지도를 쓰지 않는 설정(데모 지도, Client ID 없음). 로드뷰 칸을 두지 않는다. */
  { status: 'unavailable' } | { status: 'loading' } | { status: 'error' } | RoadviewResult;

/**
 * 매물 자리의 네이버 로드뷰. `enabled`가 처음 true가 될 때(칸이 화면에 들어올 때) 로드뷰 서브모듈을 받는다.
 * 받은 뒤 `viewRef`를 붙인 칸에 로드뷰를 띄운다. 찾은 로드뷰의 촬영 지점과 시야는 `roadviewSightStore`에 올려 같은 화면의 지도가 그린다. 결과는 처음 찾은 한 번만 남기므로, 자리가 바뀌면 부르는 쪽이 새로 붙인다(key).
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
  /** 사용자가 끌어서 처음 시야(매물 쪽)에서 벗어났는지. `처음 방향` 버튼을 이때만 보인다. */
  const [isAway, setIsAway] = useState(false);
  const mountedRef = useRef<MountedRoadview | null>(null);
  const { latitude, longitude } = target;
  const viewRef = useCallback(
    (element: HTMLDivElement | null) => {
      if (element === null) return;
      const target = { latitude, longitude };
      // 이 칸이 띄운 시야만 고치고 지운다. 그사이 다른 매물의 로드뷰가 시야를 올렸으면 건드리지 않는다.
      let published: RoadviewSight | null = null;
      const publish = (next: RoadviewSight) => {
        const current = roadviewSightStore.get();
        if (published !== null && current !== published) return;
        published = next;
        roadviewSightStore.set(next);
      };
      let initialPov: NaverPanoramaPov | null = null;
      const mounted = mountNaverRoadview(
        element,
        target,
        (next) => {
          setResult(next);
          if (next.status !== 'ready') return;
          initialPov = roadviewPovToward(next.shot, target);
          publish({
            shot: next.shot,
            heading: initialPov.pan,
            fov: initialPov.fov,
            distanceMeters: next.distanceMeters,
          });
        },
        (pov) => {
          if (initialPov !== null) setIsAway(isPovAway(initialPov, pov));
          if (published === null) return;
          if (Math.abs(pov.pan - published.heading) < SIGHT_STEP_DEGREES && pov.fov === published.fov) return;
          publish({ ...published, heading: pov.pan, fov: pov.fov });
        },
      );
      mountedRef.current = mounted;
      return () => {
        mounted.dispose();
        if (mountedRef.current === mounted) mountedRef.current = null;
        if (published !== null && roadviewSightStore.get() === published) roadviewSightStore.set(null);
      };
    },
    [latitude, longitude],
  );

  const state: NaverRoadviewState = !isLive
    ? { status: 'unavailable' }
    : sdk.isError
      ? { status: 'error' }
      : (result ?? { status: 'loading' });
  return {
    state,
    isSdkReady: sdk.isSuccess,
    viewRef,
    isAway,
    /** 처음 시야(매물 쪽 방향, 기울기, 넓이)로 되돌린다. 지도의 시야 부채꼴도 따라 돈다. */
    resetView: () => mountedRef.current?.resetPov(),
  };
};

export default useNaverRoadview;
