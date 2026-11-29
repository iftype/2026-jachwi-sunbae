import type { MapAddress } from '@/features/map/model/Map';

import { readMapAddress } from './mapAddress';

/** 주소 검색 화면이 기록 지도로 돌아가며 라우터 상태에 실어 보내는 값. */
export type SearchedAddressState = { searchedAddress: MapAddress };

export const readSearchedAddress = (state: unknown): MapAddress | null => {
  if (typeof state !== 'object' || state === null || !('searchedAddress' in state)) return null;
  return readMapAddress(state.searchedAddress);
};

/**
 * 동네 찾기 지도로 가며 이 주소를 출퇴근 장소로 정하고 지금 조건으로 바로 찾게 하는 상태.
 * 사용 가이드 튜토리얼이 출퇴근 장소 없이 `다음`을 눌렀을 때 초기값으로 결과까지 보여 줄 때 쓴다.
 */
export const commuteSearchState = (address: MapAddress) => ({ searchedAddress: address, analyzeCommute: true });

export const readAnalyzeCommute = (state: unknown): boolean =>
  typeof state === 'object' && state !== null && 'analyzeCommute' in state && state.analyzeCommute === true;
