import type { MapCoordinate } from './mapLocation';
import { COORDINATE_ACTION_Z_INDEX } from './mapMarkerPresentation';
import { type RoadviewSight, sightRadiusPx, sightSectorPath } from './roadview';

/**
 * 로드뷰 시야 색. 매물(사진 카드), 500m 범위와 내 위치(파랑), 시설 점과 섞이지 않게 우리 노랑 계열 주황을 쓴다.
 * 부채꼴은 옅게 칠해 아래 길과 카드가 비치고, 촬영 지점은 흰 테두리의 진한 주황 점으로 둔다.
 */
export const ROADVIEW_SIGHT_COLOR = '#f08c00';
const SVG_NS = 'http://www.w3.org/2000/svg';
/** 촬영 지점 점 반지름(px). 매물 사진 카드보다 훨씬 작아 매물로 읽히지 않는다. */
const SHOT_DOT_RADIUS = 6;
/** 선택한 매물 카드를 포함한 모든 마커 위, 좌표 버튼과 말풍선 아래에 둔다. 부채꼴이 옅어 카드 글자는 비친다. */
const SIGHT_Z_INDEX = COORDINATE_ACTION_Z_INDEX - 1;

type Sdk = NaverMapsNamespace;
type SightMarker = NaverOverlay & { setPosition: (position: NaverLatLng) => void };

const createSightElement = () => {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.display = 'block';
  svg.style.overflow = 'visible';
  svg.style.pointerEvents = 'none';
  const sector = document.createElementNS(SVG_NS, 'path');
  sector.setAttribute('fill', ROADVIEW_SIGHT_COLOR);
  sector.setAttribute('fill-opacity', '0.3');
  sector.setAttribute('stroke', ROADVIEW_SIGHT_COLOR);
  sector.setAttribute('stroke-width', '1.5');
  sector.setAttribute('stroke-opacity', '0.9');
  const dot = document.createElementNS(SVG_NS, 'circle');
  dot.setAttribute('r', String(SHOT_DOT_RADIUS - 1));
  dot.setAttribute('fill', ROADVIEW_SIGHT_COLOR);
  dot.setAttribute('stroke', '#fff');
  dot.setAttribute('stroke-width', '2');
  svg.append(sector, dot);
  return { svg, sector, dot };
};

/**
 * 지도에 로드뷰 촬영 지점과 시야 부채꼴을 그린다. 공개 API `Marker` 하나에 SVG를 넣어 그린다.
 * 지도 도형(`Polygon`)은 매물 사진 카드 아래에 깔려, 촬영 지점이 매물 가까이 있으면 부채꼴이 카드에 다 가렸다.
 * 시야를 돌리면 새로 만들지 않고 SVG의 회전만 바꾸고, 반지름은 지도 배율이 바뀔 때만 다시 그린다. `sync(null)`이면 걷는다.
 */
export const createMapRoadviewSightLayer = (map: NaverMap, sdk: Sdk) => {
  let marker: SightMarker | null = null;
  /** 마커의 기준점(anchor)을 잡은 반지름. 반지름이 바뀌면 기준점도 바꿔야 해 마커를 다시 만든다. */
  let markerRadius = -1;
  const element = createSightElement();
  let drawn = { radius: -1, fov: -1 };
  const toLatLng = (point: MapCoordinate) => new sdk.LatLng(point.latitude, point.longitude);
  const clear = () => {
    marker?.setMap(null);
    marker = null;
  };
  return {
    /** `metersPerPixel`은 지금 지도의 1px 길이(m)다. 부채꼴 반지름을 매물까지 거리에 맞출 때 쓴다. */
    sync: (sight: RoadviewSight | null, metersPerPixel: number) => {
      if (sight === null || sdk.Marker === undefined || sdk.Point === undefined) {
        clear();
        return;
      }
      const radius = sightRadiusPx(sight.distanceMeters, metersPerPixel);
      if (radius !== drawn.radius || sight.fov !== drawn.fov) {
        const size = String(radius * 2);
        element.svg.setAttribute('width', size);
        element.svg.setAttribute('height', size);
        element.svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
        element.sector.setAttribute('d', sightSectorPath(radius, sight.fov));
        element.dot.setAttribute('cx', String(radius));
        element.dot.setAttribute('cy', String(radius));
        element.svg.style.transformOrigin = `${radius}px ${radius}px`;
        drawn = { radius, fov: sight.fov };
      }
      element.svg.style.transform = `rotate(${sight.heading}deg)`;
      const position = toLatLng(sight.shot);
      if (marker === null || markerRadius !== radius) {
        clear();
        markerRadius = radius;
        marker = new sdk.Marker({
          map,
          position,
          icon: { content: element.svg, anchor: new sdk.Point(radius, radius) },
          clickable: false,
          zIndex: SIGHT_Z_INDEX,
        });
        return;
      }
      marker.setPosition(position);
    },
    dispose: clear,
  };
};
