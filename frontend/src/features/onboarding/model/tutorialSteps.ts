import { NEIGHBORHOODS_PATH, RECORDS_PATH } from '@/shared/lib/navigation/appPaths';

/** 튜토리얼이 가리키는 요소에 다는 속성 이름. 화면 쪽은 `data-tutorial="<id>"`로 단다. */
export const TUTORIAL_TARGET_ATTRIBUTE = 'data-tutorial';

const target = (id: string) => `[${TUTORIAL_TARGET_ATTRIBUTE}="${id}"]`;

export type TutorialSection = 'finder' | 'bookmark' | 'record' | 'edit' | 'memo';

export const TUTORIAL_SECTION_LABELS: Record<TutorialSection, string> = {
  finder: '동네 찾기',
  bookmark: '동네 찜',
  record: '매물 등록',
  edit: '매물 수정',
  memo: '메모(선택)',
};

/**
 * 단계가 열릴 화면. `records`는 본 방 기록 지도, `neighborhoods`는 동네 찾기 지도,
 * `property`는 기록한 첫 매물(없으면 미리보기 매물)의 상세다.
 */
export type TutorialScreen = 'records' | 'neighborhoods' | 'property';

export type TutorialStep = {
  id: string;
  section: TutorialSection;
  screen: TutorialScreen;
  /** 가리킬 요소. 앞에서부터 화면에 보이는 첫 요소를 고른다. 없으면 카드만 가운데 아래에 띄운다. */
  targets: readonly string[];
  title: string;
  body: string;
  /** 데스크탑에서 동작이 다를 때만 둔다. */
  desktopBody?: string;
  /** 가리킬 요소가 아직 없을 때(앞 단계를 하지 않았을 때) 덧붙이는 말. */
  missingNote?: string;
};

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: 'finder-entry',
    section: 'finder',
    screen: 'records',
    targets: [target('finder-entry'), target('nav-neighborhoods')],
    title: '출퇴근 시간으로 동네를 찾아요',
    body: '회사나 학교까지 대중교통으로 몇 분 걸리는지로 살 동네를 골라요. 여기서 시작해요.',
  },
  {
    id: 'finder-destination',
    section: 'finder',
    screen: 'neighborhoods',
    targets: [target('finder-destination')],
    title: '출퇴근 장소를 골라요',
    body: '학교나 회사를 검색하거나 “지도에서 선택”을 눌러 지도에서 직접 골라요.',
  },
  {
    id: 'finder-conditions',
    section: 'finder',
    screen: 'neighborhoods',
    targets: [target('finder-conditions')],
    title: '조건을 정하고 찾아요',
    body: '통근 시간, 환승 횟수, 월세를 정하고 찾기 버튼을 눌러요.',
  },
  {
    id: 'finder-results',
    section: 'finder',
    screen: 'neighborhoods',
    targets: [target('finder-results'), '[aria-label="행정동 프리셋 지도"]'],
    title: '결과에서 동네를 골라 봐요',
    body: '조건 안에 드는 동네가 지도에 칠해져요. 동네를 누르면 가는 길과 월세 시세를 볼 수 있어요.',
    missingNote: '출퇴근 장소를 골라 찾으면 여기에 결과가 나와요.',
  },
  {
    id: 'bookmark',
    section: 'bookmark',
    screen: 'neighborhoods',
    targets: ['[aria-label="찜한 동네에 추가"]', '[aria-label="찜한 동네에서 삭제"]', '[aria-label^="찜한 동네"]'],
    title: '마음에 드는 동네는 찜해요',
    body: '동네를 고른 뒤 별을 누르면 찜해요. 지도의 “찜” 버튼으로 찜한 동네만 모아 봐요.',
  },
  {
    id: 'record-create',
    section: 'record',
    screen: 'records',
    targets: ['section[aria-label="본 방 기록 지도"]'],
    title: '본 방은 지도에서 기록해요',
    body: '본 방 자리를 지도에서 누르고 “본 방 기록하기”를 누르면 바로 기록돼요.',
    desktopBody: '본 방 자리를 지도에서 누르면 바로 기록되고 옆 칸에 상세가 열려요.',
  },
  {
    id: 'property-edit',
    section: 'edit',
    screen: 'property',
    targets: ['[aria-label^="매물 이름 "]'],
    title: '고칠 항목을 바로 눌러요',
    body: '상세에서 이름, 보증금과 월세, 주소처럼 고칠 항목을 누르면 그 자리에서 바로 고쳐져요.',
  },
  {
    id: 'property-memo',
    section: 'memo',
    screen: 'property',
    targets: [target('property-memo')],
    title: '메모는 원하면 남겨요',
    body: '이 방에서 본 것, 다시 물어볼 것을 자유롭게 적어 두세요. 건너뛰어도 괜찮아요.',
  },
];

/** 다음 영역의 첫 단계 번호. 마지막 영역이면 `null`이다. */
export const nextSectionIndex = (steps: readonly TutorialStep[], index: number): number | null => {
  const section = steps[index]?.section;
  const next = steps.findIndex((step, position) => position > index && step.section !== section);
  return next === -1 ? null : next;
};

/** 같은 영역 안에서 몇 번째 단계인지와 영역의 단계 수. */
export const sectionProgress = (steps: readonly TutorialStep[], index: number) => {
  const section = steps[index]?.section;
  return {
    position: steps.filter((step, position) => position <= index && step.section === section).length,
    total: steps.filter((step) => step.section === section).length,
  };
};

/** 단계가 열릴 화면의 주소. 매물 상세는 부르는 쪽이 정한 매물 주소를 쓴다. */
export const tutorialScreenPath = (screen: TutorialScreen, propertyPath: string) =>
  screen === 'records' ? RECORDS_PATH : screen === 'neighborhoods' ? NEIGHBORHOODS_PATH : propertyPath;

/** 지금 주소가 이미 그 단계의 화면이면 옮기지 않는다(동네 결과 주소, 매물 상세 옆 칸 등). */
export const isOnTutorialScreen = (screen: TutorialScreen, pathname: string, propertyPath: string) =>
  screen === 'records'
    ? pathname === RECORDS_PATH
    : screen === 'neighborhoods'
      ? pathname === NEIGHBORHOODS_PATH || pathname.startsWith(`${NEIGHBORHOODS_PATH}/areas/`)
      : pathname === propertyPath;
