import type { MapCoordinate } from './mapLocation';
import { judgeRoadview, roadviewPovToward, type RoadviewResult } from './roadview';

type SharedThumb = {
  element: HTMLDivElement;
  panorama: NaverPanorama;
  target: MapCoordinate;
  /** 지금 자리의 첫 조회 결과를 아직 알리지 않았으면 그 결과를 받을 함수. 알렸거나 칸을 뗐으면 null이다. */
  pending: ((result: RoadviewResult) => void) | null;
};

/** 화면에 하나만 두는 카드용 로드뷰. 카드를 넘겨도 새로 만들지 않고 자리만 바꾼다. */
let shared: SharedThumb | null = null;

const report = (thumb: SharedThumb, result: RoadviewResult) => {
  const pending = thumb.pending;
  thumb.pending = null;
  pending?.(result);
};

/** 작은 칸에서는 길 위 이동 화살표(바닥에 그린다)가 크게 보여, 시야를 조금 들어 화살표를 아래로 내보내고 건물을 더 보인다. */
const THUMB_TILT = 12;

const createShared = (
  slot: HTMLElement,
  maps: NaverMapsNamespace,
  Panorama: NonNullable<NaverMapsNamespace['Panorama']>,
  target: MapCoordinate,
) => {
  const element = document.createElement('div');
  element.style.width = '100%';
  element.style.height = '100%';
  // 작은 카드에서는 둘러보지 않는다. 누르면 카드 단추가 받아 상세로 간다.
  element.style.pointerEvents = 'none';
  element.setAttribute('aria-hidden', 'true');
  // 칸에 먼저 붙여야 SDK가 칸 크기로 로고와 화면을 잡는다. 떼어 둔 채 만들면 로고가 칸 밖에 놓였다.
  slot.append(element);
  const panorama = new Panorama(element, {
    position: new maps.LatLng(target.latitude, target.longitude),
    pov: { pan: 0, tilt: 0, fov: 100 },
    flightSpot: false,
    aroundControl: false,
    zoomControl: false,
    logoControl: true,
  });
  const thumb: SharedThumb = { element, panorama, target, pending: null };
  maps.Event.addListener(panorama, 'pano_status', (status) => {
    if (status !== 'OK') report(thumb, { status: 'none' });
  });
  maps.Event.addListener(panorama, 'pano_changed', () => {
    if (thumb.pending === null) return;
    const location = panorama.getLocation();
    const shot =
      location === null
        ? null
        : {
            coordinate: { latitude: location.coord.lat(), longitude: location.coord.lng() },
            photoDate: location.photodate,
          };
    const result = judgeRoadview(thumb.target, shot);
    if (result.status === 'ready')
      panorama.setPov({ ...roadviewPovToward(result.shot, thumb.target), tilt: THUMB_TILT });
    report(thumb, result);
  });
  return thumb;
};

/**
 * 매물 카드 사진 자리(`slot`)에 매물 쪽을 바라보는 로드뷰 한 장면을 붙인다. `loadNaverPanorama` 뒤에 부른다.
 * 로드뷰는 화면에 하나만 만들고, 다른 카드로 넘기면 그 칸으로 옮겨 붙이고 자리만 바꾼다(`setPosition`).
 * 누름과 끌기는 받지 않는다. 결과는 자리마다 한 번 `onResult`로 알린다. 돌려준 함수로 칸에서 뗀다.
 */
export const attachRoadviewThumb = (
  slot: HTMLElement,
  target: MapCoordinate,
  onResult: (result: RoadviewResult) => void,
): (() => void) => {
  const maps = window.naver?.maps;
  const Panorama = maps?.Panorama;
  if (maps === undefined || Panorama === undefined) {
    onResult({ status: 'none' });
    return () => undefined;
  }
  const isNew = shared === null;
  const thumb = shared ?? createShared(slot, maps, Panorama, target);
  shared = thumb;
  // 앞 카드가 아직 결과를 기다리고 있었으면 그 결과는 버린다.
  thumb.pending = onResult;
  thumb.target = target;
  slot.append(thumb.element);
  thumb.panorama.setSize?.({ width: slot.clientWidth, height: slot.clientHeight });
  if (!isNew) thumb.panorama.setPosition?.(new maps.LatLng(target.latitude, target.longitude));
  return () => {
    if (thumb.pending === onResult) thumb.pending = null;
    if (thumb.element.parentElement === slot) thumb.element.remove();
  };
};
