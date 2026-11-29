declare const __API_BASE_URL__: string;
declare const __MAP_PROVIDER_MODE__: string;
declare const __NAVER_MAP_CLIENT_ID__: string;
declare const __POSTHOG_PROJECT_TOKEN__: string;
declare const __POSTHOG_HOST__: string;
declare const __APP_VERSION__: string;
declare const __APP_ENVIRONMENT__: 'production' | 'development';
declare const __ENABLE_MSW__: boolean;
declare const __COMMUTE_DATA_SOURCE__: 'mock' | 'server';
declare const __ADMIN_BOUNDARY_BASE_URL__: string;

interface Window {
  jachwiNaverSdkReady?: () => void;
  navermap_authFailure?: () => void;
  naver?: { maps: NaverMapsNamespace };
}

type NaverLatLng = { lat: () => number; lng: () => number };
type NaverLatLngBounds = { getSW: () => NaverLatLng; getNE: () => NaverLatLng };
type NaverPoint = { x: number; y: number };
type NaverMap = {
  /** GL 모드의 내부 준비 상태. 공개 API가 아니므로 없을 수 있다. */
  _glReady?: boolean;
  getBounds: () => NaverLatLngBounds;
  getCenter: () => NaverLatLng;
  getZoom: () => number;
  setCenter: (center: NaverLatLng) => void;
  setZoom: (zoom: number) => void;
  /** 확대 단계를 `deltaZoom`만큼(소수 가능) 바꾼다. `origin` 좌표가 화면에서 제자리에 남는다. `effect`가 false면 바로 옮긴다. */
  zoomBy?: (deltaZoom: number, origin?: NaverLatLng, effect?: boolean) => void;
  getProjection?: () => {
    fromOffsetToCoord: (offset: NaverPoint) => NaverLatLng;
    fromCoordToOffset?: (coord: NaverLatLng) => NaverPoint;
  };
  /** 확대 단계는 두고 가운데만 옮긴다. 옮길 거리가 화면보다 멀면 SDK가 애니메이션 없이 바로 옮긴다. */
  panTo: (center: NaverLatLng, options?: { duration: number; easing: string }) => void;
  /** 지도가 알고 있는 자기 크기(px). 지도 칸이 숨어 있을 때 창 크기가 바뀌면 SDK가 0으로 맞춰 둔다. */
  getSize: () => { width: number; height: number };
  refresh: () => void;
  autoResize: () => void;
  destroy: () => void;
};
type NaverOverlay = {
  setMap: (map: NaverMap | null) => void;
  setPosition?: (position: NaverLatLng) => void;
  getProjection?: () => { fromCoordToOffset: (position: NaverLatLng) => { x: number; y: number } };
  getPanes?: () => { overlayLayer: HTMLElement };
  onAdd?: () => void;
  draw?: () => void;
  onRemove?: () => void;
};
type NaverMapsNamespace = {
  LatLng: new (latitude: number, longitude: number) => NaverLatLng;
  LatLngBounds: new (sw: NaverLatLng, ne: NaverLatLng) => NaverLatLngBounds;
  Point?: new (x: number, y: number) => NaverPoint;
  Map: new (
    container: HTMLElement,
    options: {
      center: NaverLatLng;
      zoom: number;
      gl?: boolean;
      customStyleId?: string;
      minZoom?: number;
      maxZoom?: number;
      maxBounds?: NaverLatLngBounds;
    },
  ) => NaverMap;
  OverlayView: new (...args: never[]) => NaverOverlay;
  /** HTML 아이콘 마커. 로드뷰 촬영 지점 점에 쓴다. */
  Marker?: new (options: {
    map: NaverMap;
    position: NaverLatLng;
    icon: { content: string | Element; anchor?: NaverPoint };
    clickable?: boolean;
    zIndex?: number;
  }) => NaverOverlay & { setPosition: (position: NaverLatLng) => void };
  Polygon: new (options: {
    map: NaverMap;
    paths: NaverLatLng[][];
    strokeWeight: number;
    strokeColor: string;
    strokeOpacity?: number;
    /** 테두리 모양. 네이버 지도 v3는 `solid`, `shortdash` 등을 받는다. */
    strokeStyle?: 'solid' | 'shortdash';
    fillColor: string;
    fillOpacity: number;
    clickable: boolean;
    zIndex: number;
  }) => NaverOverlay & {
    setPaths: (paths: NaverLatLng[][]) => void;
    setOptions: (options: {
      fillOpacity?: number;
      fillColor?: string;
      strokeColor?: string;
      strokeWeight?: number;
      strokeStyle?: 'solid' | 'shortdash';
      zIndex?: number;
    }) => void;
  };
  Polyline: new (options: {
    map: NaverMap;
    path: NaverLatLng[];
    strokeWeight: number;
    strokeColor: string;
    strokeOpacity?: number;
    strokeStyle?: string;
    strokeLineCap?: string;
    strokeLineJoin?: string;
    zIndex?: number;
  }) => NaverOverlay;
  Circle: new (options: {
    map: NaverMap;
    center: NaverLatLng;
    radius: number;
    strokeWeight: number;
    strokeColor: string;
    strokeOpacity: number;
    fillColor: string;
    fillOpacity: number;
  }) => NaverOverlay;
  /** 로드뷰(거리뷰). `maps-panorama.js` 서브모듈을 불러온 뒤에만 있다. */
  Panorama?: new (container: HTMLElement, options: NaverPanoramaOptions) => NaverPanorama;
  /** 컨트롤 자리 상수. 값의 모양은 SDK가 정한다. */
  Position?: { TOP_RIGHT: unknown };
  Event: {
    addListener: {
      /** 로드뷰 조회 결과. SDK가 넘기는 값이라 `unknown`으로 받아 `'OK'`인지 확인한다. */
      (target: object, eventName: 'pano_status', callback: (status: unknown) => void): unknown;
      (target: object, eventName: string, callback: (event?: { coord?: NaverLatLng }) => void): unknown;
    };
    removeListener: (listener: unknown) => void;
  };
};
type NaverPanoramaPov = { pan: number; tilt: number; fov: number };
type NaverPanoramaOptions = {
  position: NaverLatLng;
  pov?: NaverPanoramaPov;
  visible?: boolean;
  flightSpot?: boolean;
  logoControl?: boolean;
  logoControlOptions?: { position: unknown };
  zoomControl?: boolean;
  aroundControl?: boolean;
  minZoom?: number;
  maxZoom?: number;
};
type NaverPanorama = {
  getPanoId: () => string;
  getPov: () => NaverPanoramaPov;
  setPov: (pov: NaverPanoramaPov) => void;
  setPanoIdWithPov: (panoId: string, pov: NaverPanoramaPov) => void;
  /** 지금 보고 있는 촬영 지점. 촬영일(`photodate`)은 SDK가 주는 문자열이다. */
  getLocation: () => { panoId: string; coord: NaverLatLng; photodate?: unknown } | null;
  setVisible: (visible: boolean) => void;
  setSize?: (size: { width: number; height: number }) => void;
  /** 그 자리에서 가장 가까운 촬영 지점(반경 300m)으로 옮긴다. `pano_status`와 `pano_changed`가 따른다. */
  setPosition?: (position: NaverLatLng) => void;
};

declare module '*.svg' {
  const source: string;
  export default source;
}

declare module '*.png' {
  const source: string;
  export default source;
}

declare module '*.webp' {
  const source: string;
  export default source;
}

declare module '*.jpg' {
  const source: string;
  export default source;
}

declare module '*.mp4' {
  const source: string;
  export default source;
}
