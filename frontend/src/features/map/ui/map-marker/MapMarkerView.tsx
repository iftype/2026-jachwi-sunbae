import { css, cx, keyframes } from '@emotion/css';
import { createElement, type MouseEvent, type ReactElement } from 'react';

import { PROPERTY_PLACEHOLDER } from '@/shared/assets/propertyImageAssets';
import { reportPostHogFirstListingCard } from '@/shared/lib/analytics/posthog';

import { mapCategoryMarkerSrc, propertyMarkerSrc } from '../../lib/mapIconAssets';
import { isMarkerSelected, isPinMarker } from '../../lib/mapMarkerPresentation';
import type { MapMarker } from '../../model/Map';

type MapMarkerViewProps = {
  marker: MapMarker;
  selectedMarkerId?: string | null;
  onSelectMarker?: (marker: MapMarker) => void;
};

const markerSymbol = (marker: MapMarker): string => {
  if (marker.tone === 'cluster' || marker.tone === 'propertyCluster') return String(marker.count ?? '');
  return '•';
};

/** 현재 위치는 지도 앱 관례대로 글리프 없는 파란 점 하나로 그린다. */
const isCurrentLocationDot = (marker: MapMarker): boolean => marker.tone === 'current';

/** 시설 마커는 카테고리 핀을, 매물 마커는 집 핀을 쓴다. */
const pinImageSrc = (marker: MapMarker): string =>
  marker.category !== undefined && (marker.tone === 'place' || marker.tone === 'cluster')
    ? mapCategoryMarkerSrc(marker.category, marker.variant)
    : propertyMarkerSrc;

/** 군집은 핀 오른쪽 위 숫자 배지로 개별 마커와 구분한다. 겹친 매물 군집은 매물 핀 그대로에 배지를 단다. */
const usesCountBadge = (marker: MapMarker): boolean => marker.count !== undefined && marker.category !== undefined;

const markerClassName = (marker: MapMarker, selectedMarkerId: string | null | undefined): string =>
  [
    styles.marker,
    isPinMarker(marker) ? styles.pinMarker : '',
    marker.photo !== undefined && (marker.tone === 'property' || marker.tone === 'propertyCluster')
      ? styles.photoMarker
      : '',
    marker.appear ? styles.appearMarker : '',
    marker.pop ? styles.popMarker : '',
    marker.tone === 'property' || marker.tone === 'propertyCluster' ? styles.propertyMarker : '',
    marker.tone === 'current' ? styles.currentMarker : '',
    marker.tone === 'dot' ? styles.dotMarker : '',
    marker.tone === 'selected' ? styles.selectedMarker : '',
    marker.tone === 'destination' || marker.tone === 'flash' ? styles.destinationMarker : '',
    marker.tone === 'pinLabel' ? styles.pinLabelMarker : '',
    marker.tone === 'rank' ? styles.rankMarker : '',
    marker.tone === 'flash' ? styles.flashMarker : '',
    marker.tone === 'place' ? styles.placeMarker : '',
    marker.tone === 'cluster' ? styles.clusterMarker : '',
    isMarkerSelected(marker, selectedMarkerId) ? styles.activeMarker : '',
  ]
    .filter(Boolean)
    .join(' ');

type MarkerTag = 'div' | 'button' | 'span' | 'strong' | 'small' | 'b' | 'img';
/** HTML 속성 이름 그대로 쓴다(`class`, `data-*`, `aria-*`). 값이 `undefined`면 붙이지 않는다. */
type MarkerAttributes = Record<string, string | undefined>;
type MarkerStyle = { animationDelay?: string; background?: string };
type MarkerChild = MarkerNode | string;
type MarkerNode = { tag: MarkerTag; attributes: MarkerAttributes; style?: MarkerStyle; children: MarkerChild[] };

const h = (
  tag: MarkerTag,
  attributes: MarkerAttributes,
  ...children: Array<MarkerChild | false | null | undefined>
): MarkerNode => ({
  tag,
  attributes,
  children: children.filter((child): child is MarkerChild => child !== false && child != null && child !== ''),
});

const pinImage = (className: string, src: string | undefined, attributes: MarkerAttributes = {}) =>
  h('img', { class: className, src, alt: '', draggable: 'false', decoding: 'async', ...attributes });

const markerContent = (marker: MapMarker, isPhotoMarker: boolean): Array<MarkerChild | false | null | undefined> => {
  const pinKind = marker.pinKind ?? 'search';
  return [
    marker.summary !== undefined &&
      !isPhotoMarker &&
      h(
        'span',
        { class: styles.markerSummaryCard },
        h('strong', { title: marker.label }, marker.label),
        h('small', { title: marker.summary.amount }, marker.summary.amount),
      ),
    ...(marker.tone === 'rank'
      ? [h('span', { class: styles.rankLabel }, h('b', {}, String(marker.rank ?? '')), marker.caption ?? marker.label)]
      : marker.tone === 'pinLabel'
        ? // 검색 핀(흰 바탕, 파란 글씨)과 출퇴근 장소 마커(진한 파란 바탕, 흰 글씨)를 한 모양으로 그린다. 꼬리와 점이 정확한 좌표를 가리킨다.
          [
            h(
              'span',
              { class: styles.pinLabel, 'data-kind': pinKind },
              h(
                'span',
                { class: styles.pinLabelBody },
                marker.caption && h('small', {}, marker.caption),
                h('span', { class: styles.pinLabelText, title: marker.label }, marker.label),
              ),
            ),
            h('span', { class: styles.pinLabelTail, 'data-kind': pinKind, 'aria-hidden': 'true' }),
            h('span', { class: styles.pinLabelDot, 'data-kind': pinKind, 'aria-hidden': 'true' }),
            // 평소에는 숨겨 둔 동작 카드. 마커를 누르거나(데스크탑은 마우스를 올리면) 펼친다. 클릭은 `createMapMarkerElement`가 DOM에서 붙인다.
            marker.pinKind === 'search' &&
              marker.removable === true &&
              h(
                'span',
                { class: styles.pinActions, role: 'group', 'aria-label': '검색한 장소 동작' },
                marker.setsCommute === true &&
                  h(
                    'button',
                    { type: 'button', 'data-action': 'set-commute', class: styles.pinActionPrimary },
                    '출퇴근 장소로 설정',
                  ),
                h('button', { type: 'button', 'data-action': 'clear', class: styles.pinActionText }, '지우기'),
              ),
          ]
        : marker.tone === 'destination' || marker.tone === 'flash'
          ? [
              h(
                'span',
                { class: styles.destinationLabel },
                ...(marker.tally
                  ? [
                      marker.tally.positive > 0 &&
                        h('span', { 'data-variant': 'positive' }, `👍 ${marker.tally.positive}`),
                      marker.tally.negative > 0 &&
                        h('span', { 'data-variant': 'negative' }, `👎 ${marker.tally.negative}`),
                    ]
                  : [marker.label]),
              ),
              h('span', { class: styles.destinationTail, 'aria-hidden': 'true' }),
            ]
          : isPhotoMarker
            ? // 사진 오른쪽에 이름과 월세를 두 줄로 붙인 파란 카드. 흰 바탕과 테두리는 두지 않는다.
              [
                h(
                  'span',
                  { class: styles.photoCard, 'data-has-text': marker.summary ? '' : undefined },
                  pinImage(styles.photoPin, marker.photo, {
                    'data-listing-thumbnail': marker.photo === PROPERTY_PLACEHOLDER.src2x ? undefined : '',
                  }),
                  // 겹친 매물은 사진 카드 오른쪽 위 모서리에 걸친 흰 배지에 파란 숫자로 개수를 적는다.
                  marker.count !== undefined && h('strong', { class: styles.photoCount }, String(marker.count)),
                  marker.summary &&
                    h(
                      'span',
                      { class: styles.photoText },
                      h('strong', { title: marker.label }, marker.label),
                      h('small', { title: marker.summary.amount }, marker.summary.amount),
                    ),
                ),
              ]
            : isCurrentLocationDot(marker) || marker.tone === 'dot'
              ? []
              : isPinMarker(marker)
                ? [pinImage(styles.pinImage, pinImageSrc(marker))]
                : [h('span', { class: styles.markerIcon, 'aria-hidden': 'true' }, markerSymbol(marker))]),
    usesCountBadge(marker) && !isPhotoMarker && h('strong', { class: styles.markerCount }, String(marker.count ?? '')),
  ];
};

/**
 * 마커 한 개의 마크업. 지도 SDK에는 `createMapMarkerElement`가 DOM 요소로, 데모 지도와 스토리에는 `MapMarkerView`가
 * React 요소로 바꿔 그린다. 마커 수백 개를 서버 렌더러(`react-dom/server`) 없이 바로 만들려고 JSX 대신 이 템플릿을 쓴다.
 */
const markerTemplate = (marker: MapMarker, selectedMarkerId: string | null, canSelect: boolean): MarkerNode => {
  const isPhotoMarker = marker.photo !== undefined && (marker.tone === 'property' || marker.tone === 'propertyCluster');
  const root = h(
    canSelect ? 'button' : 'div',
    {
      class: markerClassName(marker, selectedMarkerId),
      'data-tone': marker.tone ?? 'property',
      'data-category': marker.category,
      'data-variant': marker.variant,
      'data-tally': marker.tally ? '' : undefined,
      'data-rank': marker.rank === undefined ? undefined : String(marker.rank),
      'aria-label': marker.label,
      ...(canSelect ? { type: 'button' } : { role: 'img' }),
    },
    ...markerContent(marker, isPhotoMarker),
  );
  if (marker.pop || (marker.tone === 'dot' && marker.color)) {
    root.style = {
      ...(marker.pop && { animationDelay: `${marker.pop.delayMs}ms` }),
      ...(marker.tone === 'dot' && marker.color && { background: marker.color }),
    };
  }
  return root;
};

const toElement = (node: MarkerNode): HTMLElement => {
  const element = document.createElement(node.tag);
  for (const [name, value] of Object.entries(node.attributes)) {
    if (value !== undefined) element.setAttribute(name, value);
  }
  if (node.style) Object.assign(element.style, node.style);
  element.append(...node.children.map((child) => (typeof child === 'string' ? child : toElement(child))));
  return element;
};

const toReact = (node: MarkerNode, rootProps?: { onClick: (event: MouseEvent) => void }): ReactElement => {
  const { class: className, ...attributes } = node.attributes;
  return createElement(
    node.tag,
    { ...attributes, className, style: node.style, ...rootProps },
    ...node.children.map((child) => (typeof child === 'string' ? child : toReact(child))),
  );
};

/** 데모 지도와 스토리에서 쓰는 마커. 지도 SDK 마커(`createMapMarkerElement`)와 같은 템플릿을 그린다. */
const MapMarkerView = ({ marker, selectedMarkerId = null, onSelectMarker }: MapMarkerViewProps) => {
  const canSelect = marker.actionable === true && onSelectMarker !== undefined;
  const template = markerTemplate(marker, selectedMarkerId, canSelect);
  if (!canSelect) return toReact(template);
  return toReact(template, {
    onClick: (event) => {
      event.stopPropagation();
      onSelectMarker(marker);
    },
  });
};

/** 마우스가 마커에서 동작 카드로 옮겨 가는 사이 카드가 닫히지 않게 나갈 때 기다리는 시간. */
const PIN_ACTIONS_HIDE_DELAY_MS = 150;

/**
 * 검색 핀: 평소에는 이름만 있는 작은 알약이고, 누르면(데스크탑은 마우스를 올려도) 아래에 `출퇴근 장소로 설정`과 `지우기` 카드가 펼쳐진다.
 * React 밖에서 만든 DOM이라 클릭을 DOM에서 붙인다. 카드 바깥을 누르면 접힌다.
 */
const bindSearchPinActions = (
  element: HTMLElement,
  marker: MapMarker,
  onSelectMarker?: (marker: MapMarker) => void,
) => {
  let hideTimer: number | undefined;
  const setOpen = (isOpen: boolean) => {
    element.dataset.open = String(isOpen);
  };
  const closeOnOutside = (event: Event) => {
    if (event.target instanceof Node && element.contains(event.target)) return;
    setOpen(false);
    document.removeEventListener('pointerdown', closeOnOutside, true);
  };
  const open = () => {
    window.clearTimeout(hideTimer);
    setOpen(true);
    document.addEventListener('pointerdown', closeOnOutside, true);
  };
  element.addEventListener('click', (event) => {
    event.stopPropagation();
    const target = event.target instanceof Element ? event.target.closest('[data-action]') : null;
    const action = target?.getAttribute('data-action');
    if (action === 'set-commute') {
      onSelectMarker?.({ ...marker, id: `${marker.id}:set-commute` });
      setOpen(false);
    } else if (action === 'clear') {
      onSelectMarker?.(marker);
    } else if (element.dataset.open === 'true') setOpen(false);
    else open();
  });
  element.addEventListener('mouseenter', () => {
    if (window.matchMedia('(hover: hover)').matches) open();
  });
  element.addEventListener('mouseleave', () => {
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => setOpen(false), PIN_ACTIONS_HIDE_DELAY_MS);
  });
};

export const createMapMarkerElement = (
  marker: MapMarker,
  selectedMarkerId: string | null,
  onSelectMarker?: (marker: MapMarker) => void,
): HTMLElement => {
  const element = toElement(
    markerTemplate(marker, selectedMarkerId, marker.actionable === true && onSelectMarker !== undefined),
  );

  if (marker.tone === 'pinLabel' && marker.pinKind === 'search' && marker.removable) {
    bindSearchPinActions(element, marker, onSelectMarker);
  } else if (marker.actionable === true && onSelectMarker !== undefined) {
    element.addEventListener('click', (event) => {
      event.stopPropagation();
      onSelectMarker(marker);
    });
  }
  // 기본 이미지가 아닌 실제 대표 사진이 그려진 순간이 첫 매물 카드가 보인 때다. 우리가 만든 요소의 `load`만 듣는다.
  element
    .querySelector('img[data-listing-thumbnail]')
    ?.addEventListener('load', () => reportPostHogFirstListingCard(), { once: true });
  return element;
};

const markerFlashKeyframes = keyframes`
  0% {
    opacity: 0;
    translate: 0 0.5rem;
  }
  12% {
    opacity: 1;
    translate: 0 0;
  }
  70% {
    opacity: 1;
    translate: 0 -0.6rem;
  }
  100% {
    opacity: 0;
    translate: 0 -2rem;
  }
`;

const markerAppearKeyframes = keyframes`
  from {
    opacity: 0;
    translate: 0 0.9rem;
    scale: calc(var(--map-marker-scale, 1) * 0.85);
  }
  60% {
    opacity: 1;
    translate: 0 -0.2rem;
    scale: calc(var(--map-marker-scale, 1) * 1.03);
  }
  to {
    opacity: 1;
    translate: 0 0;
    scale: calc(var(--map-marker-scale, 1) * 1);
  }
`;

const markerPopKeyframes = keyframes`
  0% {
    opacity: 0;
    scale: calc(var(--map-marker-scale, 1) * 0.3);
  }
  55% {
    opacity: 1;
    scale: calc(var(--map-marker-scale, 1) * 1.12);
  }
  78% {
    scale: calc(var(--map-marker-scale, 1) * 0.96);
  }
  100% {
    opacity: 1;
    scale: calc(var(--map-marker-scale, 1) * 1);
  }
`;

const markerFlashFadeKeyframes = keyframes`
  0%,
  80% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
`;

const styles = {
  marker: css`
    label: MapMarkerView-marker;
    position: relative;
    scale: var(--map-marker-scale, 1);
    transform-origin: 50% 100%;
    display: grid;
    width: 1.55rem;
    height: 1.55rem;
    padding: 0;
    margin: 0;
    box-sizing: border-box;
    border: 2px solid white;
    border-radius: 50%;
    background: #64748b;
    box-shadow: none;
    color: white;
    cursor: default;
    place-items: center;

    button& {
      cursor: pointer;
    }

    /* WebView에서 지도 이동 중 DOM 마커의 그림자·캡션 합성 비용을 줄인다. */
    [data-map-gesture='true'] & {
      box-shadow: none;
      filter: none;
    }
  `,

  /* 핀 이미지가 모양과 색을 모두 담으므로 기본 원형 배경과 테두리를 지운다. 아래 꼭짓점이 좌표를 가리킨다. */
  // 다른 요소의 선택자에서 `.MapMarkerView-pinMarker`로 가리킨다.
  pinMarker: cx(
    css`
      label: MapMarkerView-pinMarker;

      & {
        width: 2rem;
        height: 2rem;
        border: 0;
        border-radius: 0;
        background: transparent;
        box-shadow: none;
        filter: none;
        transform-origin: 50% 100%;
      }
    `,
    'MapMarkerView-pinMarker',
  ),

  /* 새로 생긴 마커는 꼬리 끝을 축으로 아래에서 떠오르며 나타난다. */
  appearMarker: css`
    label: MapMarkerView-appearMarker;
    transform-origin: 50% 100%;
    animation: ${markerAppearKeyframes} 560ms cubic-bezier(0.22, 1, 0.36, 1) both;

    @media (prefers-reduced-motion: reduce) {
      animation: none;
    }
  `,

  /* 메모 말풍선은 꼬리 끝을 축으로 작게 시작해 통통 튀어나온다. 나타난 뒤에는 움직이지 않아 누르기 쉽다. */
  popMarker: css`
    label: MapMarkerView-popMarker;
    transform-origin: 50% 100%;
    animation: ${markerPopKeyframes} 420ms cubic-bezier(0.34, 1.56, 0.64, 1) both;

    @media (prefers-reduced-motion: reduce) {
      animation: none;
    }
  `,

  pinImage: css`
    label: MapMarkerView-pinImage;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    pointer-events: none;
  `,

  /* 대표 사진이 있는 매물 마커: 사진을 모서리 둥근 네모로 잘라 흰 테두리와 파란 고리로 두른다. */
  photoMarker: css`
    label: MapMarkerView-photoMarker;

    /* 지도 SDK의 오버레이 칸은 폭이 0에 가깝게 잡혀, 폭이 auto면 마커가 가장 좁은 폭으로 줄어 글자가 잘린다. 내용 폭을 그대로 쓴다. */
    &&& {
      width: max-content;
      height: auto;
      min-width: 0;
      padding-bottom: 0.75rem;
      border: 0;
      border-radius: 0;
      background: transparent;
      box-shadow: none;

      /* 사진, 글자, 꼬리가 한꺼번에 같은 배율로 커지고 작아지게 마커 전체를 꼬리 끝(아래 가운데)을 기준으로 줄인다. */
      scale: var(--map-marker-scale, 1);
      transform-origin: 50% 100%;
    }

    /* 고른 마커는 배율에 1.12배를 더 곱한다. */
    &&&.MapMarkerView-activeMarker {
      scale: calc(var(--map-marker-scale, 1) * 1.12);
    }

    /* 카드 아래 가운데에 붙는 파란 꼬리(핀). 카드 안쪽으로 겹쳐 붙이고 그림자를 줘서 따로 떠 보이지 않게 한다. 꼭짓점이 지도 좌표를 가리킨다. */
    &::after {
      position: absolute;
      bottom: 0;
      left: 50%;
      width: 0;
      height: 0;
      border-top: 0.5rem solid #3f82f7;
      border-right: 0.38rem solid transparent;
      border-left: 0.38rem solid transparent;
      content: '';
      filter: drop-shadow(0 1px 1px rgb(0 0 0 / 18%));
      transform: translateX(-50%);
    }
  `,

  /* 사진은 테두리 없이 카드 왼쪽 끝에 붙이고, 이름과 월세는 흰 바탕에 파란 글씨로 둔다. 글이 없는 겹친 매물은 사진만 둔다. */
  photoCard: css`
    label: MapMarkerView-photoCard;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    position: relative;
    width: max-content;
    padding: 0;
    border-radius: 0.9rem;
    background: transparent;
    color: #3f82f7;
    white-space: nowrap;

    &[data-has-text] {
      padding-right: 0.8rem;
      background: #fff;
      box-shadow: 0 1px 5px rgb(0 0 0 / 18%);
    }

    /* 멀리 볼 때는 이름과 월세 글자를 숨기므로, 글이 있던 카드도 흰 바탕과 오른쪽 여백 없이 사진만 남긴다. 남기면 사진 오른쪽이 하얀 빈칸이 된다. */
    [data-far='true'] &[data-has-text] {
      padding-right: 0;
      background: transparent;
      box-shadow: none;
    }
  `,

  photoCount: css`
    label: MapMarkerView-photoCount;
    position: absolute;
    top: -0.55rem;
    right: -0.55rem;
    display: grid;
    min-width: 1.45rem;
    height: 1.45rem;
    padding: 0 0.3rem;
    border-radius: 999px;
    background: #fff;
    box-shadow: 0 0 0 2px #3f82f7;
    color: #3f82f7;
    font-size: 0.78rem;
    font-weight: 850;
    line-height: 1;
    place-items: center;
  `,

  photoPin: css`
    label: MapMarkerView-photoPin;
    display: block;
    flex: none;
    width: 2.8rem;
    height: 2.8rem;
    border-radius: 0.9rem;
    background: #e5e7ea;

    /* 글이 붙은 카드에서는 사진이 카드 왼쪽 끝에 맞닿으므로 오른쪽 모서리는 직각이다. */
    [data-has-text] > & {
      border-radius: 0.9rem 0 0 0.9rem;
    }

    /* 멀리 볼 때 글자를 숨기면 사진만 남으므로 네 모서리를 다시 둥글게 한다. */
    [data-far='true'] [data-has-text] > & {
      border-radius: 0.9rem;
    }
    object-fit: cover;
    pointer-events: none;
  `,

  /* 사진 오른쪽의 이름(위)과 월세(아래). 숫자가 길어도 카드가 넓어지지 않게 줄인다. */
  photoText: css`
    label: MapMarkerView-photoText;

    /* 멀리 볼 때는 이름과 월세 글자를 숨기고 사진 핀만 둔다. */
    [data-far='true'] & {
      display: none;
    }
    display: grid;
    max-width: 8.5rem;
    gap: 0.1rem;
    text-align: left;

    & strong,
    & small {
      overflow: hidden;
      line-height: 1.2;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    & strong {
      color: #1f2328;
      font-size: 0.8rem;
      font-weight: 750;
    }

    & small {
      color: #7a828c;
      font-size: 0.72rem;
      font-weight: 600;
    }
  `,

  placeMarker: css`
    label: MapMarkerView-placeMarker;

    button&::before {
      position: absolute;
      inset: -0.55rem;
      content: '';
    }

    & {
      z-index: 5;
    }
  `,

  /* 카테고리가 없는 군집만 숫자를 담은 어두운 원으로 그린다. 카테고리 군집은 핀과 숫자 배지로 그린다. */
  clusterMarker: css`
    label: MapMarkerView-clusterMarker;

    button&::before {
      position: absolute;
      inset: -0.55rem;
      content: '';
    }

    & {
      z-index: 5;
      width: 1.95rem;
      height: 1.95rem;
      background: #212124;
      box-shadow: 0 0 0 0.22rem rgb(0 0 0 / 12%);
    }

    &.MapMarkerView-pinMarker {
      width: 2.3rem;
      height: 2.3rem;
      background: transparent;
      box-shadow: none;
    }
  `,

  // 다른 요소의 선택자에서 `.MapMarkerView-propertyMarker`로 가리킨다.
  propertyMarker: cx(
    css`
      label: MapMarkerView-propertyMarker;

      & {
        z-index: 8;
        width: 2.35rem;
        height: 2.35rem;
      }
    `,
    'MapMarkerView-propertyMarker',
  ),

  markerSummaryCard: css`
    label: MapMarkerView-markerSummaryCard;

    [data-far='true'] & {
      display: none;
    }
    position: absolute;
    z-index: 3;
    left: 50%;
    bottom: calc(100% + 0.45rem);
    display: grid;
    box-sizing: border-box;
    width: 6.5rem;
    height: 2.8rem;
    padding: 0.3rem 0.25rem;
    overflow: hidden;
    border: 1px solid #d8dbe0;
    border-radius: 1.05rem;
    background: #fff;
    box-shadow: none;
    color: #25282d;
    text-align: center;
    transform: translateX(-50%);

    /* 카드는 마커 버튼 안에 있으므로, 카드를 눌러도 그 매물을 고른다. */
    button & {
      cursor: pointer;
    }

    &::after {
      position: absolute;
      bottom: -0.6rem;
      left: calc(50% - 0.3rem);
      width: 0.55rem;
      height: 0.55rem;
      border-right: 1px solid #d8dbe0;
      border-bottom: 1px solid #d8dbe0;
      background: #fff;
      content: '';
      transform: rotate(45deg);
    }

    & strong,
    & small {
      display: block;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    & strong {
      font-size: 0.78rem;
      font-weight: 600;
      line-height: 1.3;
    }

    & small {
      color: #626975;
      font-size: 0.66rem;
      line-height: 1.3;
    }
  `,

  selectedMarker: css`
    label: MapMarkerView-selectedMarker;
    z-index: 9;
    width: 2.6rem;
    height: 2.6rem;
  `,

  // 다른 요소의 선택자에서 `.MapMarkerView-activeMarker`로 가리킨다.
  activeMarker: cx(
    css`
      label: MapMarkerView-activeMarker;

      & {
        outline: 1px solid #212124;
        outline-offset: 2px;
        scale: calc(var(--map-marker-scale, 1) * 1.08);
      }

      /* 핀은 테두리 대신 아래 꼭짓점을 기준으로 조금 키워 고른 것을 보여준다. */
      &.MapMarkerView-pinMarker {
        outline: 0;
        scale: calc(var(--map-marker-scale, 1) * 1.15);
      }
    `,
    'MapMarkerView-activeMarker',
  ),

  /* 현재 위치는 지도 앱 관례대로 파란 점으로 그린다. */
  currentMarker: css`
    label: MapMarkerView-currentMarker;
    z-index: 7;
    width: 1.15rem;
    height: 1.15rem;
    border: 3px solid white;
    border-radius: 50%;
    background: #1a73e8;
    box-shadow: 0 0 0 0.45rem rgb(26 115 232 / 16%);
  `,

  /* 시설을 아이콘 없이 작은 색 점으로 그린다. 색은 marker.color로 준다. */
  dotMarker: css`
    label: MapMarkerView-dotMarker;
    /* 기본 마커의 흰 테두리를 확실히 덮도록 선택자를 겹친다. */
    && {
      width: 0.4rem;
      height: 0.4rem;
      border: 0;
      border-radius: 50%;
      box-shadow: none;
    }
  `,

  markerCount: css`
    label: MapMarkerView-markerCount;

    & {
      position: absolute;
      right: -0.28rem;
      bottom: -0.28rem;
      display: grid;
      min-width: 0.92rem;
      height: 0.92rem;
      padding: 0 0.2rem;
      border: 2px solid white;
      border-radius: 999px;
      background: #252a23;
      color: white;
      font-size: 0.46rem;
      place-items: center;
    }

    /* 핀 군집은 둥근 머리 오른쪽 위에 배지를 단다. */
    .MapMarkerView-pinMarker & {
      top: -0.25rem;
      right: -0.35rem;
      bottom: auto;
      min-width: 1.2rem;
      height: 1.2rem;
      /* 매물 군집 배지는 흰 바탕에 파란 숫자와 파란 고리로, 파란 카드 위에서도 잘 보이게 한다. */
      top: -0.55rem;
      right: -0.55rem;
      min-width: 1.45rem;
      height: 1.45rem;
      border: 0;
      background: #fff;
      box-shadow: 0 0 0 2px #3f82f7;
      color: #3f82f7;
      font-size: 0.78rem;
      font-weight: 850;
    }
  `,

  markerIcon: css`
    label: MapMarkerView-markerIcon;
    font-size: 0.78rem;
    font-weight: 900;
    line-height: 1;
  `,

  markerCaption: css`
    label: MapMarkerView-markerCaption;
    position: absolute;
    top: calc(100% + 0.35rem);
    left: 50%;
    padding: 0.15rem 0.45rem;
    border: 1px solid var(--color-border, #eaebed);
    border-radius: var(--radius-sm, 0.35rem);
    background: rgb(255 255 255 / 96%);
    box-shadow: none;
    color: var(--color-ink, #212124);
    font-size: 0.68rem;
    font-weight: 750;
    line-height: 1.25;
    text-align: center;
    white-space: nowrap;
    transform: translateX(-50%);
    pointer-events: none;

    [data-map-gesture='true'] & {
      visibility: hidden;
    }
  `,

  /* 고른 장소(동네 찾기 목적지)는 이름이 든 말풍선 핀으로 그린다. 아래 꼬리 끝이 좌표를 가리킨다. */
  /* 검색해서 고른 곳과 지도를 눌러 고른 곳의 라벨 마커. 요소 아래 가운데가 좌표이고, 점이 그 자리를 덮는다. */
  pinLabelMarker: css`
    label: MapMarkerView-pinLabelMarker;
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    /* 지도 SDK의 오버레이 칸은 폭이 0이라, auto면 라벨이 가장 좁은 폭으로 줄어 글자가 잘린다. 내용 폭을 그대로 쓴다. */
    width: max-content;
    height: auto;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    filter: none;
    padding: 0;
  `,
  pinLabel: css`
    label: MapMarkerView-pinLabel;
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    box-sizing: border-box;
    max-width: 180px;
    padding: 0.25rem 0.55rem;
    border: 1px solid color-mix(in srgb, var(--color-brand-blue-ink, #3f6fc4) 25%, transparent);
    border-radius: 8px;
    background: #fff;
    color: var(--color-brand-blue-ink, #3f6fc4);
    box-shadow: 0 2px 8px rgb(0 0 0 / 14%);
    font-size: 0.8rem;
    font-weight: 700;
    line-height: 1.3;

    /* 주소가 길어도 지도 공간을 덮지 않게 줄인다. */
    &[data-kind='commute'] {
      max-width: 180px;
      padding: 0.2rem 0.5rem;
      font-size: 0.75rem;
    }
  `,
  pinLabelBody: css`
    label: MapMarkerView-pinLabelBody;
    display: grid;
    min-width: 0;
    text-align: left;

    & small {
      font-size: 0.65rem;
      font-weight: 600;
      opacity: 0.85;
    }

    [data-kind='commute'] > & small {
      font-size: 0.6rem;
    }
  `,
  pinActions: css`
    label: MapMarkerView-pinActions;
    position: absolute;
    top: calc(100% + 14px);
    left: 50%;
    z-index: 2;
    display: none;
    gap: 0.3rem;
    width: max-content;
    padding: 0.45rem;
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 2px 10px rgb(0 0 0 / 16%);
    transform: translateX(-50%);

    [data-open='true'] > & {
      display: grid;
    }
  `,
  pinActionPrimary: css`
    label: MapMarkerView-pinActionPrimary;
    min-height: 2rem;
    padding: 0 0.8rem;
    border: 0;
    border-radius: 8px;
    background: var(--color-brand-blue-ink, #3f6fc4);
    color: #fff;
    font: inherit;
    font-size: 0.75rem;
    font-weight: 800;
    cursor: pointer;
  `,
  pinActionText: css`
    label: MapMarkerView-pinActionText;
    min-height: 1.75rem;
    border: 0;
    background: transparent;
    color: var(--color-muted, #868b94);
    font: inherit;
    font-size: 0.72rem;
    cursor: pointer;
  `,
  pinLabelText: css`
    label: MapMarkerView-pinLabelText;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  `,
  /* 라벨 아래 꼬리 화살표. 점 위쪽에 둬서 아래 지도 글자를 가리지 않는다. */
  pinLabelTail: css`
    label: MapMarkerView-pinLabelTail;
    width: 0.6rem;
    height: 0.6rem;
    margin-top: -0.32rem;
    margin-bottom: 0.3rem;
    border-right: 1px solid color-mix(in srgb, var(--color-brand-blue-ink, #3f6fc4) 25%, transparent);
    border-bottom: 1px solid color-mix(in srgb, var(--color-brand-blue-ink, #3f6fc4) 25%, transparent);
    background: #fff;
    transform: rotate(45deg);

    &[data-kind='commute'] {
      width: 0.5rem;
      height: 0.5rem;
      margin-bottom: 0.35rem;
      border-color: var(--color-brand-blue-ink, #3f6fc4);
      background: var(--color-brand-blue-ink, #3f6fc4);
    }
  `,
  pinLabelDot: css`
    label: MapMarkerView-pinLabelDot;
    position: absolute;
    bottom: -7px;
    left: 50%;
    width: 14px;
    height: 14px;
    box-sizing: border-box;
    margin-left: -7px;
    border: 2px solid #fff;
    border-radius: 50%;
    background: var(--color-brand-blue-ink, #3f6fc4);
    box-shadow: 0 1px 4px rgb(0 0 0 / 30%);

    /* 출퇴근 장소는 더 큰 점으로 구분한다. */
    &[data-kind='commute'] {
      bottom: -9px;
      width: 18px;
      height: 18px;
      margin-left: -9px;
    }
  `,
  destinationMarker: css`
    label: MapMarkerView-destinationMarker;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: auto;
    height: auto;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    filter: none;

    /* 말풍선(거리 메모 등)은 눌러도 테두리를 두지 않는다. 고른 메모는 옆 칸이나 시트에서 보여 준다. */
    &.MapMarkerView-activeMarker {
      outline: 0;
      scale: var(--map-marker-scale, 1);
    }

    /*
     * 거리 메모 말풍선은 가로로 길게 두고 두 줄까지 보여 준다. 넘치면 둘째 줄 끝을 줄인다.
     * 색 바탕 위 흰 글자가 뭉개지지 않게 굵기를 한 단계 낮추고 줄 간격과 안쪽 여백을 넉넉히 둔다.
     */
    &[data-category='MEMO'] .MapMarkerView-destinationLabel {
      display: -webkit-box;
      /* 지도 겹 안의 마커는 폭이 좁게 잡혀 짧은 글도 접히므로, 글 길이만큼 펴고 최대 폭에서만 줄을 바꾼다. */
      width: max-content;
      max-width: min(22rem, 75vw);
      padding: 0.45rem 0.9rem;
      border-radius: 0.8rem;
      font-size: 0.82rem;
      font-weight: 600;
      line-height: 1.45;
      letter-spacing: -0.01em;
      text-align: center;
      white-space: normal;
      word-break: keep-all;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }

    /* 거리 메모 말풍선은 좋아요(positive)를 옅은 파랑, 싫어요(negative)를 옅은 빨강으로 칠하고 진한 같은 계열 글자를 올린다. */
    &[data-variant='positive'] .MapMarkerView-destinationLabel,
    &[data-tally] .MapMarkerView-destinationLabel [data-variant='positive'] {
      background: var(--color-memo-like, #cfe2fa);
      color: var(--color-memo-like-ink, #24497f);
    }

    &[data-variant='positive'] .MapMarkerView-destinationTail {
      border-top-color: var(--color-memo-like, #cfe2fa);
    }

    &[data-variant='negative'] .MapMarkerView-destinationLabel,
    &[data-tally] .MapMarkerView-destinationLabel [data-variant='negative'] {
      background: var(--color-memo-dislike, #f7cfcf);
      color: var(--color-memo-dislike-ink, #8a2c2c);
    }

    &[data-variant='negative'] .MapMarkerView-destinationTail {
      border-top-color: var(--color-memo-dislike, #f7cfcf);
    }

    /*
     * 가게처럼 한 화면에 여러 개가 겹치는 말풍선은 흰 바탕에 진한 글자로 가볍게 그린다(variant light).
     * 꼬리도 흰색이고, 얇은 테두리와 옅은 그림자만 둔다. 고른 마커는 파란 바탕에 흰 글자로 구분한다.
     */
    &[data-variant='light'] {
      filter: drop-shadow(0 1px 2px rgb(0 0 0 / 14%));
    }

    &[data-variant='light'] .MapMarkerView-destinationLabel {
      max-width: 9em;
      padding: 0.35rem 0.6rem;
      border: 1px solid #dcdfe4;
      background: white;
      color: #212124;
      font-size: 0.75rem;
      font-weight: 600;
    }

    &[data-variant='light'] .MapMarkerView-destinationTail {
      border-top-color: white;
    }

    &[data-variant='light'].MapMarkerView-activeMarker .MapMarkerView-destinationLabel {
      border-color: #3d6fe8;
      background: #3d6fe8;
      color: white;
    }

    &[data-variant='light'].MapMarkerView-activeMarker .MapMarkerView-destinationTail {
      border-top-color: #3d6fe8;
    }

    /* 거리 메모는 멀리 축소할수록 작게 그려, 넓은 화면에 큰 말풍선이 빽빽하게 덮지 않게 한다. 꼬리 끝(아래 가운데)을 기준으로 줄인다. */
    &[data-category='MEMO'] {
      scale: var(--map-marker-scale, 1);
      transform-origin: 50% 100%;
    }

    /* 겹친 메모 묶음은 글 대신 좋아요·싫어요 칸을 반반 나란히 두고 👍·👎와 개수를 적는다. 바탕은 칸이 칠한다. */
    &[data-tally] .MapMarkerView-destinationLabel {
      display: flex;
      padding: 0;
      background: transparent;
      font-weight: 700;
      white-space: nowrap;
    }

    &[data-tally] .MapMarkerView-destinationLabel > span {
      flex: 1;
      min-width: 2.2rem;
      padding: 0.4rem 0.7rem;
      text-align: center;
    }

    /* 데스크탑은 화면이 넓어 묶음 말풍선이 작아 보이므로 칸과 글자를 키운다. */
    @media (min-width: 1024px) {
      &[data-tally] .MapMarkerView-destinationLabel {
        font-size: 1.05rem;
      }

      &[data-tally] .MapMarkerView-destinationLabel > span {
        min-width: 3rem;
        padding: 0.6rem 1rem;
      }
    }
  `,

  /* 순위 알약은 동네 가운데에 띄운다. 바탕 없는 틀만 두고 모양은 안쪽 알약이 맡는다. */
  rankMarker: css`
    label: MapMarkerView-rankMarker;
    width: auto;
    height: auto;
    border: 0;
    border-radius: 999px;
    background: transparent;
    box-shadow: none;
    filter: none;

    &.MapMarkerView-activeMarker {
      outline: 0;
      scale: calc(var(--map-marker-scale, 1) * 1.08);
    }
  `,

  /* 앞쪽 파란 동그라미에 순위를, 뒤에 동네 이름을 둔다. 1위는 강조색으로 채운다. */
  rankLabel: css`
    label: MapMarkerView-rankLabel;
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.2rem 0.6rem 0.2rem 0.2rem;
    border: 1px solid #dfe3ea;
    border-radius: 999px;
    background: white;
    color: var(--color-ink, #25282d);
    font-size: 0.75rem;
    font-weight: 700;
    line-height: 1.2;
    white-space: nowrap;

    & > b {
      display: grid;
      width: 1.3rem;
      height: 1.3rem;
      place-items: center;
      border-radius: 50%;
      background: #3d6fe8;
      color: white;
      font-size: 0.72rem;
    }

    [data-rank='1'] > & > b {
      background: #f5b417;
    }
  `,

  // 다른 요소의 선택자에서 `.MapMarkerView-destinationLabel`로 가리킨다.
  destinationLabel: cx(
    css`
      label: MapMarkerView-destinationLabel;
      max-width: 11rem;
      padding: 0.45rem 0.75rem;
      overflow: hidden;
      border-radius: 999px;
      background: var(--color-ink, #25282d);
      color: white;
      font-size: 0.78rem;
      font-weight: 700;
      line-height: 1.2;
      white-space: nowrap;
      text-overflow: ellipsis;
    `,
    'MapMarkerView-destinationLabel',
  ),

  // 다른 요소의 선택자에서 `.MapMarkerView-destinationTail`로 가리킨다.
  destinationTail: cx(
    css`
      label: MapMarkerView-destinationTail;
      width: 0;
      height: 0;
      margin-top: -1px;
      border-top: 0.45rem solid var(--color-ink, #25282d);
      border-right: 0.4rem solid transparent;
      border-left: 0.4rem solid transparent;
    `,
    'MapMarkerView-destinationTail',
  ),

  /* 방금 남긴 메모처럼 잠깐 알리는 말풍선. 그 자리에서 떠오르며 사라진다. */
  flashMarker: css`
    label: MapMarkerView-flashMarker;
    pointer-events: none;
    animation: ${markerFlashKeyframes} 2.4s ease-out forwards;

    & .MapMarkerView-destinationLabel {
      max-width: 14rem;
      background: var(--color-brand-blue, #6b9ae6);
    }

    & .MapMarkerView-destinationTail {
      border-top-color: var(--color-brand-blue, #6b9ae6);
    }

    @media (prefers-reduced-motion: reduce) {
      animation: ${markerFlashFadeKeyframes} 2.4s linear forwards;
    }
  `,
};

export default MapMarkerView;
