import type { MapCoordinate } from './mapLocation';
import { formatRoadviewPhotoDate, judgeRoadview, roadviewPovToward, type RoadviewResult } from './roadview';

/** 지금 보고 있는 촬영 지점과 시야. 길 따라 옮겨 가면 촬영 지점과 촬영일이 바뀐다. */
export type RoadviewView = {
  pov: NaverPanoramaPov;
  shot: MapCoordinate;
  photoDate: string | null;
  /** 처음 찾은(매물에서 가장 가까운) 촬영 지점에 있는지. */
  isAnchor: boolean;
};

/**
 * `container`에 매물 자리에서 가장 가까운 로드뷰를 띄우고 매물 쪽을 바라보게 돌린다. `loadNaverPanorama` 뒤에 부른다.
 * 끌어서 둘러보고, 길 위 화살표나 바닥을 눌러 다른 촬영 지점으로 옮겨 갈 수 있다.
 * 결과는 처음 조회가 끝날 때 한 번 `onResult`로 알린다. 그 뒤 돌리거나 옮겨 간 시야는 한 화면 그림(프레임)에 한 번만 `onView`로 알린다.
 * 칸 크기가 바뀌면(대표 영역을 키우면) 로드뷰 크기도 맞춘다. 돌려준 `resetView`는 처음 지점과 매물 쪽 시야로 되돌리고, `dispose`로 정리한다.
 */
export type MountedRoadview = { dispose: () => void; resetView: () => void };

export const mountNaverRoadview = (
  container: HTMLElement,
  target: MapCoordinate,
  onResult: (result: RoadviewResult) => void,
  onView: (view: RoadviewView) => void = () => undefined,
): MountedRoadview => {
  const maps = window.naver?.maps;
  const Panorama = maps?.Panorama;
  if (maps === undefined || Panorama === undefined) {
    onResult({ status: 'none' });
    return { dispose: () => undefined, resetView: () => undefined };
  }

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

  /** 처음 찾은 촬영 지점. 찾기 전이면 null, 없으면 빈 문자열이다. */
  let anchorPanoId: string | null = null;
  let initialPov: NaverPanoramaPov | null = null;
  let viewFrame: number | null = null;
  const reportView = () => {
    viewFrame = null;
    const location = panorama.getLocation();
    if (location === null) return;
    const { pan, tilt, fov } = panorama.getPov();
    onView({
      pov: { pan, tilt, fov },
      shot: { latitude: location.coord.lat(), longitude: location.coord.lng() },
      photoDate: formatRoadviewPhotoDate(location.photodate),
      isAnchor: location.panoId === anchorPanoId,
    });
  };
  /** 찾은 뒤에만, 한 프레임에 한 번만 알린다. 옮겨 가는 동안 지점과 시야가 연달아 바뀌어도 지도는 한 번만 다시 그린다. */
  const scheduleView = () => {
    if (anchorPanoId === null || anchorPanoId === '' || viewFrame !== null) return;
    viewFrame = window.requestAnimationFrame(reportView);
  };
  // SDK는 처음 만들 때 그림 칸에 픽셀 크기를 박아 두므로, 바깥 칸의 크기를 지켜보고 맞춘다.
  const resize =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => panorama.setSize?.({ width: container.clientWidth, height: container.clientHeight }));
  resize?.observe(container);
  const listeners = [
    maps.Event.addListener(panorama, 'pov_changed', scheduleView),
    maps.Event.addListener(panorama, 'pano_status', (status) => {
      if (anchorPanoId === null && status !== 'OK') {
        anchorPanoId = '';
        onResult({ status: 'none' });
      }
    }),
    maps.Event.addListener(panorama, 'pano_changed', () => {
      if (anchorPanoId !== null) {
        scheduleView();
        return;
      }
      const location = panorama.getLocation();
      anchorPanoId = location?.panoId ?? '';
      const shot =
        location === null
          ? null
          : {
              coordinate: { latitude: location.coord.lat(), longitude: location.coord.lng() },
              photoDate: location.photodate,
            };
      const result = judgeRoadview(target, shot);
      if (result.status === 'ready' && shot !== null) {
        initialPov = roadviewPovToward(shot.coordinate, target);
        panorama.setPov(initialPov);
      }
      onResult(result);
    }),
  ];

  return {
    dispose: () => {
      if (viewFrame !== null) window.cancelAnimationFrame(viewFrame);
      resize?.disconnect();
      listeners.forEach((listener) => maps.Event.removeListener(listener));
      view.remove();
    },
    resetView: () => {
      if (anchorPanoId === null || anchorPanoId === '' || initialPov === null) return;
      if (panorama.getLocation()?.panoId === anchorPanoId) panorama.setPov(initialPov);
      else panorama.setPanoIdWithPov(anchorPanoId, initialPov);
    },
  };
};
