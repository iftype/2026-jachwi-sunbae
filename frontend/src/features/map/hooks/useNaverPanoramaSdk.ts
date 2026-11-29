import { useQuery } from '@tanstack/react-query';

import { usePublicConfig } from '@/shared/config/PublicConfigContext';

import { loadNaverPanorama } from '../lib/naverMapEngine';

/**
 * 네이버 로드뷰 서브모듈. `enabled`가 처음 true가 될 때(로드뷰 칸이 화면에 들어올 때) 한 번 받는다.
 * 실제 네이버 지도를 쓰지 않는 설정(데모 지도, Client ID 없음)이면 `isLive`가 false이고 받지 않는다.
 */
const useNaverPanoramaSdk = (enabled: boolean) => {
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
  return { isLive, isReady: sdk.isSuccess, isError: sdk.isError };
};

export default useNaverPanoramaSdk;
