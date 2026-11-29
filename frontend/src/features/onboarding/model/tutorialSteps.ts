import type { MapAddress } from '@/features/map/model/Map';
import { NEIGHBORHOODS_PATH, RECORDS_PATH } from '@/shared/lib/navigation/appPaths';

/** 튜토리얼이 가리키는 요소에 다는 속성 이름. 화면 쪽은 `data-tutorial="<id>"`로 단다. */
export const TUTORIAL_TARGET_ATTRIBUTE = 'data-tutorial';

const target = (id: string) => `[${TUTORIAL_TARGET_ATTRIBUTE}="${id}"]`;

export type TutorialSection = 'finder' | 'bookmark' | 'record' | 'edit';

export const TUTORIAL_SECTION_LABELS: Record<TutorialSection, string> = {
  finder: '동네 찾기',
  bookmark: '동네 찜',
  record: '매물 등록',
  edit: '매물 수정',
};

/**
 * 단계가 열릴 화면. `records`는 본 방 기록 지도, `neighborhoods`는 동네 찾기 지도,
 * `property`는 매물 상세다. `다음`으로 옮길 때는 실제 매물을 만들지 않고 예시 매물 `(미리보기) 코엑스 근처`를 연다.
 */
export type TutorialScreen = 'records' | 'neighborhoods' | 'property';

/**
 * 단계를 마치는 조건. 사용자가 강조한 요소를 직접 써서 실제 동작이 일어나면 다음 단계로 넘어간다.
 * `click`은 가리킨 요소를 눌렀을 때, `appear`는 그 동작의 결과로 요소가 생겼을 때(장소를 고름 등),
 * `route`는 그 동작으로 화면 주소가 바뀌었을 때(매물 상세가 열림 등)다. 어느 단계든 카드의 `다음`으로도 넘길 수 있다.
 */
export type TutorialAdvance =
  { kind: 'click' } | { kind: 'appear'; selectors: readonly string[] } | { kind: 'route'; pattern: RegExp };

export type TutorialStep = {
  id: string;
  section: TutorialSection;
  screen: TutorialScreen;
  /** 가리킬 요소. 앞에서부터 화면에 보이는 첫 요소를 고른다. 없으면 카드만 가운데 아래에 띄운다. */
  targets: readonly string[];
  advance: TutorialAdvance;
  /** 누르면 단계를 마치는 요소. 없으면 `targets`와 같다(넓은 영역을 가리키고 그 안의 항목만 누름으로 칠 때 둔다). */
  clickTargets?: readonly string[];
  /** 휴대폰에서 카드를 둘 자리. 가리킨 영역이 크거나 아래로 밀릴 수 있으면 화면 위에 고정한다. */
  cardPlacement?: 'top';
  /** 가리킨 요소의 실제 동작이 스스로 다음 단계 화면으로 옮긴다. 이때 튜토리얼은 화면을 옮기지 않고 따라간다. */
  selfNavigates?: boolean;
  title: string;
  body: string;
  /** 데스크탑에서 동작이 다를 때만 둔다. */
  desktopBody?: string;
  /** 가리킬 요소가 아직 없을 때(앞 단계를 하지 않았을 때) 덧붙이는 말. */
  missingNote?: string;
};

/** 결과에서 동네를 고르면 동네 카드에 나오는 찜 별. */
export const AREA_BOOKMARK = ['[aria-label="찜한 동네에 추가"]', '[aria-label="찜한 동네에서 삭제"]'] as const;
/** 아직 찜하지 않은 동네의 찜 별. */
export const AREA_BOOKMARK_ADD = ['[aria-label="찜한 동네에 추가"]'] as const;
/** 출퇴근 장소를 고른 칸. */
export const CHOSEN_DESTINATION = [`${target('finder-destination')}[data-chosen]`] as const;
/** 찾기 버튼. */
export const FINDER_SUBMIT = [target('finder-submit')] as const;
/** 결과가 나온 지도(휴대폰, 데스크탑 같다). */
export const RESULT_MAP = ['[aria-label="행정동 프리셋 지도"]'] as const;
/** 결과에서 고를 동네(데스크탑 목록 카드, 지도 위 동 이름표). */
export const RESULT_AREAS = ['[aria-label="찾은 동네 목록"] button', '[data-region-label]'] as const;

/**
 * 출퇴근 장소를 고르지 않고 `다음`을 눌렀을 때 튜토리얼이 대신 넣는 출퇴근 장소. 통근 시간, 환승, 월세는 앱 기본 조건 그대로다.
 * 이름이 그대로 보이도록 주소 칸에 역 이름을 둔다.
 */
export const TUTORIAL_DEFAULT_DESTINATION: MapAddress = {
  address: '강남역',
  roadAddress: null,
  jibunAddress: null,
  latitude: 37.497952,
  longitude: 127.027619,
};

/** 매물 상세 주소(`/properties/12`, 미리보기 매물은 음수). */
const PROPERTY_DETAIL_PATTERN = /^\/properties\/-?\d+$/;

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: 'finder-entry',
    section: 'finder',
    screen: 'records',
    targets: [target('finder-entry'), target('nav-neighborhoods')],
    advance: { kind: 'click' },
    selfNavigates: true,
    title: '출퇴근 시간으로 동네를 찾아요',
    body: '회사나 학교까지 걸리는 시간으로 살 동네를 골라요. “출퇴근 시간으로 동네 찾기”를 눌러 시작해요.',
    desktopBody: '회사나 학교까지 걸리는 시간으로 살 동네를 골라요. 왼쪽 메뉴의 “동네 찾기”를 눌러 시작해요.',
  },
  {
    id: 'finder-destination',
    section: 'finder',
    screen: 'neighborhoods',
    targets: [target('finder-destination')],
    advance: { kind: 'appear', selectors: CHOSEN_DESTINATION },
    title: '출퇴근 장소를 골라요',
    body: '학교나 회사를 검색해 골라요. “지도에서 선택”을 누르면 지도에서 직접 골라요.',
  },
  {
    id: 'finder-submit',
    section: 'finder',
    screen: 'neighborhoods',
    targets: FINDER_SUBMIT,
    advance: { kind: 'click' },
    title: '조건을 정하고 찾아요',
    body: '통근, 환승, 월세를 정하고 맨 아래 “…에서 찾기”를 눌러요.',
    desktopBody: '통근 시간과 환승 횟수를 정하고 “이 조건으로 동네 찾기”를 눌러요.',
  },
  {
    id: 'finder-results',
    section: 'finder',
    screen: 'neighborhoods',
    targets: ['[aria-label="찾은 동네 목록"]', '[aria-label="행정동 프리셋 지도"]'],
    // 동네를 골라 그 동네 카드(찜 별)가 나오면 넘어간다. 지도를 끌거나 빈 곳을 누른 것으로는 넘어가지 않는다.
    advance: { kind: 'appear', selectors: AREA_BOOKMARK },
    title: '결과에서 동네를 골라 봐요',
    body: '조건에 맞는 동네가 지도에 칠해져요. 칠해진 동네를 눌러 가는 길과 월세를 봐요.',
    missingNote: '출퇴근 장소를 골라 찾으면 여기에 결과가 나와요.',
  },
  {
    id: 'bookmark',
    section: 'bookmark',
    screen: 'neighborhoods',
    targets: AREA_BOOKMARK,
    advance: { kind: 'click' },
    title: '마음에 드는 동네는 찜해요',
    body: '동네 이름 옆 별을 눌러 찜해요. 찜한 동네는 지도의 “찜”에서 모아 봐요.',
    missingNote: '결과에서 동네를 고르면 동네 카드에 별이 나와요.',
  },
  {
    id: 'record-create',
    section: 'record',
    screen: 'records',
    targets: ['section[aria-label="본 방 기록 지도"]'],
    advance: { kind: 'route', pattern: PROPERTY_DETAIL_PATTERN },
    title: '본 방은 지도에서 기록해요',
    body: '본 방 자리를 지도에서 누르고 “본 방 기록하기”를 눌러요. 생긴 매물 카드를 누르면 상세가 열려요. “다음”을 누르면 예시 매물로 기록한 뒤 화면을 보여 드려요.',
    desktopBody:
      '본 방 자리를 지도에서 누르고 “본 방 기록하기”를 누르면 기록되고 옆 칸에 상세가 열려요. “다음”을 누르면 예시 매물로 기록한 뒤 화면을 보여 드려요.',
  },
  {
    id: 'property-edit',
    section: 'edit',
    screen: 'property',
    // 위 대표 영역의 로드뷰가 늦게 떠서 아래로 밀려도 강조 안에 그대로 있도록 항목 한 줄이 아니라 기본 정보 섹션 전체를 가리킨다.
    targets: ['section[aria-label="매물 기본 정보"]'],
    clickTargets: ['section[aria-label="매물 기본 정보"] [aria-label$=", 수정"]'],
    advance: { kind: 'click' },
    cardPlacement: 'top',
    title: '고칠 항목을 바로 눌러요',
    body: '기본 정보의 “매물 이름”, “보증금 / 월세”, 주소를 누르면 그 자리에서 바로 고쳐요.',
  },
];

/** 단계가 열릴 화면의 주소. 매물 상세는 부르는 쪽이 정한 매물 주소(튜토리얼은 예시 매물)를 쓴다. */
export const tutorialScreenPath = (screen: TutorialScreen, propertyPath: string) =>
  screen === 'records' ? RECORDS_PATH : screen === 'neighborhoods' ? NEIGHBORHOODS_PATH : propertyPath;

/** 지금 주소가 이미 그 단계의 화면이면 옮기지 않는다(동네 결과 주소, 방금 만든 매물 상세 등). */
export const isOnTutorialScreen = (screen: TutorialScreen, pathname: string) =>
  screen === 'records'
    ? pathname === RECORDS_PATH
    : screen === 'neighborhoods'
      ? pathname === NEIGHBORHOODS_PATH || pathname.startsWith(`${NEIGHBORHOODS_PATH}/areas/`)
      : PROPERTY_DETAIL_PATTERN.test(pathname);
