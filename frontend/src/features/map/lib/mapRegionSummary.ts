import { formatTransactionCount } from '../api/commuteApi';
import type { MapRegion } from '../model/MapCanvas';

import * as styles from '../ui/map-canvas/MapRegionSummary.styles';

export const regionLabelPosition = (region: MapRegion) => {
  if (region.center) return region.center;
  const points = region.paths[0].slice(0, -1);
  return {
    latitude: points.reduce((sum, point) => sum + point.latitude, 0) / points.length,
    longitude: points.reduce((sum, point) => sum + point.longitude, 0) / points.length,
  };
};

export const createRegionSummaryElement = (region: MapRegion, selected: boolean, onSelect: () => void) => {
  const button = document.createElement('button');
  button.className = styles.summary;
  if (region.appearance) {
    button.dataset.colored = 'true';
    button.style.setProperty('--region-accent', region.appearance.strokeColor);
  }
  const rows = regionSummaryRows(region);
  button.setAttribute('aria-label', `${region.name} ${rows.map(([label]) => label).join('과 ')}`);
  button.setAttribute('aria-pressed', String(selected));
  const name = document.createElement('strong');
  name.textContent = region.name;
  button.append(name);
  const cells = document.createElement('span');
  cells.className = styles.cells;
  for (const [label, value] of rows) {
    const cell = document.createElement('span');
    const caption = document.createElement('small');
    caption.textContent = label ?? '';
    const text = document.createElement('b');
    text.textContent = value ?? '정보 부족';
    cell.append(caption, text);
    cells.append(cell);
  }
  button.append(cells);
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    onSelect();
  });
  return button;
};

export const regionSummaryRows = (region: MapRegion): [string, string][] => {
  const rows: [string, string][] = [];
  if (region.summary?.travel !== undefined) rows.push(['이동 시간', region.summary.travel]);
  if (region.summary?.price !== undefined) rows.push(['월세 시세', region.summary.price]);
  return rows;
};

/** 월세 라벨과 휴대폰 이름표가 함께 쓰는 상태 표시(찜, 고름)와 읽기 도구 이름. 월세는 글자에 없어도 여기서 읽어 준다. */
const describeRegionLabel = (button: HTMLButtonElement, region: MapRegion, selected: boolean) => {
  const rent = region.rentLabel;
  const isSaved = rent?.isBookmarked === true;
  if (isSaved) button.dataset.saved = 'true';
  // 월세 줄 없이 이름만 두는 라벨(찜한 동네)은 크게 그려 찜한 영역이 눈에 띄게 한다.
  const isBookmark = region.showsName === true && !rent;
  if (isBookmark) button.dataset.bookmark = 'true';
  button.setAttribute('aria-pressed', String(selected));
  const commuteText = rent?.commute ? `통근 ${rent.commute}` : null;
  const priceText = rent?.price
    ? `월세 ${rent.price}, 거래 ${rent.count}건${rent.sparse ? ', 자료 적음' : ''}`
    : rent
      ? '월세 정보 없음'
      : null;
  const caption = isBookmark ? region.nameCaption : undefined;
  const isRecommended = rent?.recommended === true;
  if (isRecommended) button.dataset.recommended = 'true';
  button.setAttribute(
    'aria-label',
    [isSaved ? '찜한 동네' : null, isRecommended ? '추천' : null, region.name, commuteText, priceText, caption]
      .filter(Boolean)
      .join(' '),
  );
  return { isSaved, isBookmark, caption, isRecommended };
};

/**
 * 추천 동 이름 앞에 붙이는 작은 `추천` 글자 배지. 시설과 매물 마커(동그란 아이콘, 가격 핀)와 헷갈리지 않게 지도 위에 따로 띄우지 않고
 * 동 이름표 안에 둔다. 그래서 이름표가 보이는 확대 단계에서만 보이고, 휴대폰에서 겹치는 이름표를 숨길 때 함께 숨는다.
 */
const recommendedBadgeElement = () => {
  const badge = document.createElement('em');
  badge.className = styles.recommendedBadge;
  badge.textContent = '추천';
  badge.setAttribute('aria-hidden', 'true');
  return badge;
};

const regionNameElement = (region: MapRegion, isSaved: boolean, isRecommended = false) => {
  const name = document.createElement('strong');
  name.textContent = region.name;
  if (isRecommended) name.prepend(recommendedBadgeElement());
  if (isSaved) {
    const star = document.createElement('span');
    star.textContent = '★';
    star.className = styles.savedStar;
    star.setAttribute('aria-hidden', 'true');
    name.prepend(star);
  }
  return name;
};

/**
 * 휴대폰 지도의 동 이름표. 좁은 화면에서 지저분하지 않게 `동 이름 통근 시간` 한 줄만 적는다(예: `삼성2동 4분`).
 * 월세 시세는 글자로 적지 않고 동네 시트에서 보여 주며, 읽기 도구 이름에는 월세 라벨과 같게 넣는다.
 */
export const createRegionChipElement = (region: MapRegion, selected: boolean, onSelect: () => void) => {
  const button = document.createElement('button');
  button.className = styles.chip;
  // 사용 가이드 튜토리얼이 결과에서 동네 하나를 골라 보일 때 찾는 표시.
  button.dataset.regionLabel = region.id;
  button.dataset.filteredOut = String(region.rentLabel?.filteredOut ?? false);
  const { isSaved, isRecommended } = describeRegionLabel(button, region, selected);
  button.append(regionNameElement(region, isSaved, isRecommended));
  const commute = region.rentLabel?.commute;
  if (commute) {
    const time = document.createElement('b');
    time.textContent = commute;
    button.append(time);
  }
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    onSelect();
  });
  return button;
};

/**
 * 동 이름 아래에 통근 시간과 평균 월세를 붙인 가벼운 라벨. 동네마다 하나씩 둔다.
 * 월세 시세가 없는 동은 `월세 정보 없음`을 적고, 시세가 있는 동은 그 아래에 `거래 N건`을 작게 적는다.
 * 거래가 적은 동은 회색으로 흐리게 한다.
 */
export const createRegionRentLabelElement = (region: MapRegion, selected: boolean, onSelect: () => void) => {
  const rent = region.rentLabel;
  const button = document.createElement('button');
  button.className = styles.rentLabel;
  button.dataset.regionLabel = region.id;
  button.dataset.sparse = String(rent?.sparse ?? false);
  button.dataset.filteredOut = String(rent?.filteredOut ?? false);
  const { isSaved, caption, isRecommended } = describeRegionLabel(button, region, selected);
  button.append(regionNameElement(region, isSaved, isRecommended));
  // 찜한 동네는 이름 옆에 월세 시세를 붙인다.
  if (caption) {
    const note = document.createElement('small');
    note.textContent = caption;
    button.append(note);
  }
  // 통근 시간은 동 색(15분 이하, 16~30분...)으로 이미 알리므로 이름표 글자에는 쓰지 않는다. 화면 낭독기에는 위 aria-label로 읽어 준다.
  if (rent) {
    const line = document.createElement('span');
    const price = document.createElement('b');
    price.textContent = rent.price ? `월세 ${rent.price}` : '월세 정보 없음';
    price.dataset.empty = String(!rent.price);
    line.append(price);
    // 자료가 적은 동은 글자 없이 회색(data-sparse)으로만 구분한다.
    button.append(line);
    // 시세를 낸 거래 건수를 월세 아래 작게 적어, 몇 건으로 낸 시세인지 지도에서 바로 보이게 한다.
    if (rent.price) {
      const count = document.createElement('small');
      count.textContent = `거래 ${formatTransactionCount(rent.count)}`;
      button.append(count);
    }
  }
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    onSelect();
  });
  return button;
};
