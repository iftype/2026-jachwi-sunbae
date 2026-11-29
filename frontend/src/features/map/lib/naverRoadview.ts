import type { MapCoordinate } from './mapLocation';
import { judgeRoadview, roadviewPovToward, type RoadviewResult } from './roadview';

/** 로드뷰 안에서 누르면 다른 촬영 지점으로 옮겨 간다. 이 칸은 그 자리 둘러보기만 하므로 누름을 SDK에 넘기지 않는다. */
const BLOCKED_EVENTS = ['click', 'dblclick'] as const;

/**
 * `container`에 매물 자리에서 가장 가까운 로드뷰를 띄우고 매물 쪽을 바라보게 돌린다. `loadNaverPanorama` 뒤에 부른다.
 * 끌어서 둘러보기만 되고 길 따라 옮겨 가기는 막는다. 누름은 바깥 칸에서 먼저 받아 버리고,
 * 그래도 다른 지점으로 옮겨 가면 처음 지점으로 되돌린다(SDK에 화살표를 숨기는 공개 옵션이 없다).
 * 결과는 처음 조회가 끝날 때 한 번 `onResult`로 알린다. 돌려준 함수로 정리한다.
 */
export const mountNaverRoadview = (
  container: HTMLElement,
  target: MapCoordinate,
  onResult: (result: RoadviewResult) => void,
): (() => void) => {
  const maps = window.naver?.maps;
  const Panorama = maps?.Panorama;
  if (maps === undefined || Panorama === undefined) {
    onResult({ status: 'none' });
    return () => undefined;
  }
  const block = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
  };
  BLOCKED_EVENTS.forEach((name) => container.addEventListener(name, block, true));

  const view = document.createElement('div');
  view.style.width = '100%';
  view.style.height = '100%';
  container.append(view);
  const panorama = new Panorama(view, {
    position: new maps.LatLng(target.latitude, target.longitude),
    pov: { pan: 0, tilt: 0, fov: 100 },
    flightSpot: false,
    aroundControl: false,
    zoomControl: false,
    logoControl: true,
    // 아래쪽은 상세 정보 칸이 덮으므로 NAVER 로고를 오른쪽 위로 올려 늘 보이게 한다.
    ...(maps.Position === undefined ? {} : { logoControlOptions: { position: maps.Position.TOP_RIGHT } }),
  });

  let anchorPanoId: string | null = null;
  const listeners = [
    maps.Event.addListener(panorama, 'pano_status', (status) => {
      if (anchorPanoId === null && status !== 'OK') {
        anchorPanoId = '';
        onResult({ status: 'none' });
      }
    }),
    maps.Event.addListener(panorama, 'pano_changed', () => {
      const location = panorama.getLocation();
      if (anchorPanoId === null) {
        anchorPanoId = location?.panoId ?? '';
        const shot =
          location === null
            ? null
            : {
                coordinate: { latitude: location.coord.lat(), longitude: location.coord.lng() },
                photoDate: location.photodate,
              };
        const result = judgeRoadview(target, shot);
        if (result.status === 'ready' && shot !== null) panorama.setPov(roadviewPovToward(shot.coordinate, target));
        onResult(result);
        return;
      }
      if (anchorPanoId !== '' && location !== null && location.panoId !== anchorPanoId) {
        panorama.setPanoIdWithPov(anchorPanoId, panorama.getPov());
      }
    }),
  ];

  return () => {
    listeners.forEach((listener) => maps.Event.removeListener(listener));
    BLOCKED_EVENTS.forEach((name) => container.removeEventListener(name, block, true));
    view.remove();
  };
};
