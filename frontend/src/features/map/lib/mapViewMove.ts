/**
 * 지도 시점을 코드로 옮기는 방식. 앱 안의 모든 이동(현재 위치, 검색, 목록과 마커 선택, 동 선택, 매물 넘기기)이 이 규칙 하나를 쓴다.
 *
 * 예전(#821)에는 먼 곳으로 갈 때 줄였다가 옮기고 다시 확대하는 비행(`morph` 세 단계)을 썼는데, 지도가 멀어졌다 가까워지며 어지러웠다.
 * 이제 확대 단계는 건드리지 않고 그 자리로 한 번에 옮긴다. 두 곳이 화면 긴 변 안이면 `panTo`로 짧게 미끄러지고(`pan`),
 * 더 멀면 애니메이션 없이 바로(`jump`) 옮긴다. 확대 단계를 바꾸는 이동(동 선택, 현재 위치처럼 단계를 함께 정하는 곳)은 단계를 먼저 바꾼 뒤 바로 옮긴다.
 */

/** 가까운 곳으로 미끄러지듯 옮기는 시간. */
export const NEAR_MOVE_MS = 180;

export const planDirectMove = ({
  distancePx,
  viewport,
  sameZoom,
}: {
  distancePx: number;
  viewport: { width: number; height: number };
  sameZoom: boolean;
}): 'pan' | 'jump' => {
  if (!sameZoom || !Number.isFinite(distancePx)) return 'jump';
  return distancePx <= Math.max(1, Math.max(viewport.width, viewport.height)) ? 'pan' : 'jump';
};
