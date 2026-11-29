import type { MapRegion } from '../model/MapCanvas';
import { mapZoomScale } from './mapMarkerPresentation';
import { regionLabelPosition } from './mapRegionSummary';

/** 앱 확대 단계 1이 네이버 zoom 19다(`naverMapEngine`의 변환과 같다). */
const NAVER_ZOOM_BASE = 20;
/** 이름표 글자 한 칸과 안쪽 여백, 높이를 px로 어림한다. 이름표끼리 이만큼 떨어져 있어야 함께 보인다. */
const CHAR_WIDTH = 15;
const CHIP_PADDING = 26;
const CHIP_HEIGHT = 28;
const CHIP_GAP = 4;
/** 추천 동 이름 앞 `추천` 배지(11px 글자 두 칸과 안쪽 여백, 간격)의 너비. */
const RECOMMENDED_BADGE_WIDTH = 34;

/** 지도 축척(256px 타일)에서 위경도를 세계 픽셀 좌표로 바꾼다. 같은 단계 안의 상대 거리만 쓰므로 화면을 움직여도 결과가 같다. */
const worldPixel = (point: { latitude: number; longitude: number }, zoom: number) => {
  const size = 256 * 2 ** zoom;
  const sin = Math.sin((point.latitude * Math.PI) / 180);
  return {
    x: ((point.longitude + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
};

const commuteMinutes = (region: MapRegion) => {
  const minutes = Number.parseInt(region.rentLabel?.commute ?? '', 10);
  return Number.isNaN(minutes) ? Infinity : minutes;
};

type ChipBox = { left: number; right: number; top: number; bottom: number };

/** 확대 단계 `level`에서 이름표가 차지할 자리(세계 픽셀). 이름표 크기는 그 단계의 마커 배율을 따른다. */
const chipBox = (region: MapRegion, level: number): ChipBox => {
  const { x, y } = worldPixel(regionLabelPosition(region), NAVER_ZOOM_BASE - level);
  const scale = mapZoomScale(level);
  const text = region.name.length + (region.rentLabel?.commute?.length ?? 0) + (region.rentLabel?.isBookmarked ? 1 : 0);
  const badge = region.rentLabel?.recommended ? RECOMMENDED_BADGE_WIDTH : 0;
  const halfWidth = ((text * CHAR_WIDTH + CHIP_PADDING + badge) * scale + CHIP_GAP) / 2;
  const halfHeight = (CHIP_HEIGHT * scale + CHIP_GAP) / 2;
  return { left: x - halfWidth, right: x + halfWidth, top: y - halfHeight, bottom: y + halfHeight };
};

const overlaps = (a: ChipBox, b: ChipBox) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * 휴대폰 이름표 가운데 서로 겹치지 않는 것만 고른다. 고른 동네, 찜한 동네, 월세 조건 안, 통근이 짧은 동네 순으로 먼저 자리를 잡고,
 * 앞서 자리 잡은 이름표와 겹치는 것은 숨긴다. 멀리 볼수록 동이 촘촘해져 보이는 수가 저절로 줄어든다.
 *
 * 단계마다 처음부터 새로 고르면, 확대할 때 새로 자리 잡은 이름표가 먼 단계에서 보이던 이름표를 가려 오히려 사라지는 동이 생겼다
 * (강남역 40분 결과, 8단계에서 7단계로 확대하면 10개가 사라졌다). 그래서 이름표가 처음 나오는 가장 먼 단계(`fromLevel`)부터
 * 한 단계씩 다가오며 고르고, 먼 단계에서 자리 잡은 이름표는 가까운 단계에서도 그대로 둔다. 확대하면 이름표는 늘기만 하고 줄지 않는다.
 * 한 단계 다가갈 때 거리는 두 배가 되고 이름표 배율은 그보다 적게 커지므로, 먼 단계에서 자리 잡은 이름표끼리는 가까운 단계에서도 겹치지 않는다.
 * 소수 단계는 올림한 단계(조금 더 먼 쪽)로 고른다. 배율은 정수 단계 사이에서 같고 거리는 더 짧게 잡으므로 실제로 겹치지 않는다.
 */
export const pickVisibleChips = (
  regions: MapRegion[],
  selectedId: string | null,
  level: number,
  fromLevel = Math.ceil(level),
): Set<string> => {
  const rank = (region: MapRegion) => [
    region.id === selectedId ? 0 : 1,
    region.rentLabel?.isBookmarked === true || (region.showsName === true && !region.rentLabel) ? 0 : 1,
    region.rentLabel?.filteredOut === true ? 1 : 0,
    commuteMinutes(region),
  ];
  const ordered = regions
    .map((region, index) => ({ region, index, rank: rank(region) }))
    .sort((a, b) => {
      for (let i = 0; i < a.rank.length; i++) if (a.rank[i] !== b.rank[i]) return a.rank[i] - b.rank[i];
      return a.index - b.index;
    })
    .map(({ region }) => region);
  const target = Math.ceil(level - 1e-9);
  const visible = new Set<string>();
  for (let step = Math.max(Math.ceil(fromLevel), target); step >= target; step--) {
    // 먼 단계에서 자리 잡은 이름표를 먼저 놓고, 남은 동을 차례대로 끼워 넣는다.
    const placed = ordered.filter((region) => visible.has(region.id)).map((region) => chipBox(region, step));
    for (const region of ordered) {
      if (visible.has(region.id)) continue;
      const box = chipBox(region, step);
      if (placed.some((other) => overlaps(box, other))) continue;
      placed.push(box);
      visible.add(region.id);
    }
  }
  return visible;
};
