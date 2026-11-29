import type { MapCoordinate } from './mapLocation';
import { COORDINATE_ACTION_Z_INDEX } from './mapMarkerPresentation';
import { type RoadviewSight, SIGHT_MAX_RADIUS_PX, sightRadiusPx, sightSectorPath } from './roadview';

/**
 * 로드뷰 시야 색. 매물(사진 카드), 500m 범위와 내 위치(파랑), 시설 점과 섞이지 않게 우리 노랑 계열 주황을 쓴다.
 * 부채꼴은 옅게 칠해 아래 길과 카드가 비치고, 촬영 지점은 흰 테두리의 진한 주황 점에 작은 카메라를 넣어 둔다.
 * 집이 바라보는 방향이 아니라 로드뷰에서 지금 보는 방향이라는 것을 카메라와 이름(`로드뷰 보는 방향`)으로 드러낸다.
 */
export const ROADVIEW_SIGHT_COLOR = '#f08c00';
export const ROADVIEW_SIGHT_LABEL = '로드뷰 보는 방향';
const SVG_NS = 'http://www.w3.org/2000/svg';
/** 촬영 지점 점 반지름(px). 카메라가 들어갈 만큼이되 매물 사진 카드보다 훨씬 작아 매물로 읽히지 않는다. */
const SHOT_DOT_RADIUS = 8;
/** 선택한 매물 카드를 포함한 모든 마커 위, 좌표 버튼과 말풍선 아래에 둔다. 부채꼴이 옅어 카드 글자는 비친다. */
const SIGHT_Z_INDEX = COORDINATE_ACTION_Z_INDEX - 1;

type Sdk = NaverMapsNamespace;
type SightMarker = NaverOverlay & { setPosition: (position: NaverLatLng) => void };

/** 그림 칸은 가장 큰 부채꼴에 맞춘 고정 크기로 두고 가운데를 촬영 지점에 맞춘다. 반지름이 바뀌어도 마커를 새로 만들지 않는다. */
const CANVAS_CENTER = SIGHT_MAX_RADIUS_PX;

const svgElement = <K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string | number>) => {
  const element = document.createElementNS(SVG_NS, name);
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
  return element;
};

/** 점 가운데의 작은 흰 카메라. 시야를 돌려도 돌지 않는다. */
const createCameraGlyph = () => {
  const c = CANVAS_CENTER;
  const camera = svgElement('g', { fill: '#fff' });
  camera.append(
    svgElement('rect', { x: c - 2, y: c - 4.5, width: 4, height: 2, rx: 0.5 }),
    svgElement('rect', { x: c - 4.5, y: c - 3, width: 9, height: 6.5, rx: 1.5 }),
    svgElement('circle', { cx: c, cy: c + 0.25, r: 1.7, fill: ROADVIEW_SIGHT_COLOR }),
  );
  return camera;
};

const createSightElement = () => {
  const size = CANVAS_CENTER * 2;
  const svg = svgElement('svg', {
    role: 'img',
    'aria-label': ROADVIEW_SIGHT_LABEL,
    width: size,
    height: size,
    viewBox: `0 0 ${size} ${size}`,
  });
  svg.style.display = 'block';
  svg.style.overflow = 'visible';
  svg.style.pointerEvents = 'none';
  const title = svgElement('title', {});
  title.textContent = ROADVIEW_SIGHT_LABEL;
  /** 시야를 돌리면 이 묶음(부채꼴)만 돈다. */
  const sight = svgElement('g', {});
  const sector = svgElement('path', {
    fill: ROADVIEW_SIGHT_COLOR,
    'fill-opacity': 0.3,
    stroke: ROADVIEW_SIGHT_COLOR,
    'stroke-width': 1.5,
    'stroke-opacity': 0.9,
  });
  sight.append(sector);
  const dot = svgElement('circle', {
    cx: CANVAS_CENTER,
    cy: CANVAS_CENTER,
    r: SHOT_DOT_RADIUS - 1,
    fill: ROADVIEW_SIGHT_COLOR,
    stroke: '#fff',
    'stroke-width': 2,
  });
  svg.append(title, sight, dot, createCameraGlyph());
  return { svg, sight, sector };
};

/**
 * 지도에 로드뷰 촬영 지점과 시야 부채꼴을 그린다. 공개 API `Marker` 하나에 SVG를 넣어 그린다.
 * 지도 도형(`Polygon`)은 매물 사진 카드 아래에 깔려, 촬영 지점이 매물 가까이 있으면 부채꼴이 카드에 다 가렸다.
 * 마커는 한 번만 만든다. 시야를 돌리면 부채꼴의 회전만, 길 따라 옮겨 가면 마커 자리만 바꾸고, 부채꼴 경로는 반지름이나 넓이가 바뀔 때만 다시 그린다.
 * `sync(null)`이면 걷는다.
 */
export const createMapRoadviewSightLayer = (map: NaverMap, sdk: Sdk) => {
  let marker: SightMarker | null = null;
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
        const offset = CANVAS_CENTER - radius;
        element.sector.setAttribute('d', sightSectorPath(radius, sight.fov));
        element.sector.setAttribute('transform', `translate(${offset} ${offset})`);
        drawn = { radius, fov: sight.fov };
      }
      element.sight.setAttribute('transform', `rotate(${sight.heading} ${CANVAS_CENTER} ${CANVAS_CENTER})`);
      const position = toLatLng(sight.shot);
      if (marker === null) {
        marker = new sdk.Marker({
          map,
          position,
          icon: { content: element.svg, anchor: new sdk.Point(CANVAS_CENTER, CANVAS_CENTER) },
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
