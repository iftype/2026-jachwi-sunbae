import { css } from '@emotion/css';
import { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { commuteSearchState } from '@/features/map/lib/searchedAddressState';
import { SAMPLE_PROPERTIES } from '@/features/property/model/sampleProperties';
import { useLogger } from '@/shared/lib/analytics/logging';
import useDocumentClick from '@/shared/lib/hooks/useDocumentClick';
import useElementRect, { type ElementRect, findVisibleElement } from '@/shared/lib/hooks/useElementRect';
import useEscapeKey from '@/shared/lib/hooks/useEscapeKey';
import useIsDesktop from '@/shared/lib/hooks/useIsDesktop';
import useTimeout from '@/shared/lib/hooks/useTimeout';
import { NEIGHBORHOODS_PATH, propertyDetailPath } from '@/shared/lib/navigation/appPaths';
import { Button } from '@/shared/ui/button/Button';

import { clearResultOverview, requestResultOverview } from '../../lib/tutorialResultOverview';
import {
  AREA_BOOKMARK,
  AREA_BOOKMARK_ADD,
  CHOSEN_DESTINATION,
  FINDER_SUBMIT,
  isOnTutorialScreen,
  RESULT_AREAS,
  RESULT_MAP,
  TUTORIAL_DEFAULT_DESTINATION,
  TUTORIAL_SECTION_LABELS,
  TUTORIAL_STEPS,
  tutorialScreenPath,
} from '../../model/tutorialSteps';

/** 단계를 마치는 조건이 요소 생김이 아닐 때 넘길 빈 선택자 목록. */
const NO_SELECTORS: readonly string[] = [];

/** 튜토리얼이 대신 찜한 뒤 별이 켜진 모습을 보여 주는 시간(ms). 그 뒤 다음 단계로 넘어간다. */
const SHOW_BOOKMARK_MS = 900;

type Props = {
  onClose: () => void;
};

/** 가리킨 요소 둘레에 둘 여백(px). */
const SPOTLIGHT_GAP = 6;
/** 카드를 요소 위나 아래에 둘 때 필요한 높이(px). 모자라면 화면 아래에 띄운다. */
const CARD_ROOM = 210;
const EDGE = 16;
/** 휴대폰에서 넓은 영역을 가리킬 때 카드를 화면 위에 고정하는 자리(px). 상세 머리(뒤로가기, 탭) 바로 아래다. */
const MOBILE_TOP_OFFSET_FIXED = 64;
/** 휴대폰 지도 머리(로고, 검색, 동네 칩) 아래 자리(px). */
const MOBILE_TOP_OFFSET = 128;

type CardPlacement = { top?: number; bottom?: number; left?: number };

/** 데스크탑 카드 폭(24rem)과 같은 값(px). 옆에 둘 자리가 있는지 잴 때 쓴다. */
const DESKTOP_CARD_WIDTH = 384;
/** 데스크탑에서 카드를 옆에 둘 때 화면 아래로 넘치지 않게 남길 높이(px). */
const DESKTOP_CARD_HEIGHT = 220;

/**
 * 가리킨 요소와 그 아래 펼쳐지는 목록(검색 결과 등)을 가리지 않는 쪽에 카드를 둔다.
 * 데스크탑은 오른쪽에 자리가 있으면 옆에 두고, 아니면 아래나 위에 둔다. 위아래 모두 좁으면(지도처럼 큰 요소) 화면 아래에 띄운다.
 */
const placeCard = (rect: ElementRect | null, isDesktop: boolean): CardPlacement => {
  if (rect === null) return { bottom: EDGE + 72 };
  const viewportHeight = window.innerHeight;
  const right = rect.left + rect.width;
  if (isDesktop && window.innerWidth - right >= DESKTOP_CARD_WIDTH + EDGE * 2)
    return {
      top: Math.max(EDGE, Math.min(rect.top, viewportHeight - DESKTOP_CARD_HEIGHT - EDGE)),
      left: right + SPOTLIGHT_GAP + 12,
    };
  const left = isDesktop
    ? Math.max(EDGE, Math.min(rect.left, window.innerWidth - DESKTOP_CARD_WIDTH - EDGE))
    : undefined;
  if (viewportHeight - (rect.top + rect.height) >= CARD_ROOM)
    return { top: rect.top + rect.height + SPOTLIGHT_GAP + 10, left };
  if (rect.top >= CARD_ROOM) return { bottom: viewportHeight - rect.top + SPOTLIGHT_GAP + 10, left };
  // 지도처럼 화면을 거의 채우는 요소는 휴대폰에서 위쪽 머리 아래에 둔다. 누른 뒤 아래에서 올라오는 시트(새 매물 카드 등)를 가리지 않는다.
  return isDesktop ? { bottom: EDGE + 72, left } : { top: MOBILE_TOP_OFFSET };
};

/**
 * 사용 가이드 튜토리얼. 단계마다 실제로 누를 요소를 파란 테두리로 강조하고 나머지는 아주 옅게 덮은 뒤, 옆에 설명 카드를 띄운다.
 * 덮개는 누름을 막지 않는다. 사용자가 강조한 요소를 직접 누르면 실제 동작이 일어나고 튜토리얼은 다음 단계로 넘어간다
 * (단계마다 마치는 조건은 `TutorialStep.advance`). 동작 없이 넘기려면 `다음`을 누르면 다음 단계 화면으로 옮기고,
 * `끝내기`와 Esc는 언제든 닫는다. 마지막 단계는 `완료`로 닫는다.
 */
const TutorialTour = ({ onClose }: Props) => {
  const [index, setIndex] = useState(0);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isDesktop = useIsDesktop();
  const { log } = useLogger();
  // 매물 단계는 실제 매물을 만들지 않고 예시 매물 상세로 등록 뒤 화면을 보인다. 사용자가 직접 만들었으면 그 상세를 그대로 쓴다.
  const samplePropertyId = SAMPLE_PROPERTIES[0]?.propertyId;
  const propertyPath = samplePropertyId === undefined ? '' : propertyDetailPath(samplePropertyId);

  const step = TUTORIAL_STEPS[index] ?? TUTORIAL_STEPS[0];
  const rect = useElementRect(step.targets);
  const isLast = index === TUTORIAL_STEPS.length - 1;
  // 사용자가 강조한 요소로 실제 동작을 마쳤는지. 동작이 화면을 바꾸면(동네 찾기 지도, 매물 상세) 튜토리얼은 그 화면을 그대로 따라간다.
  const advance = step.advance;
  const hasAppeared = useElementRect(advance.kind === 'appear' ? advance.selectors : NO_SELECTORS) !== null;
  const hasRouted = advance.kind === 'route' && advance.pattern.test(pathname);
  if ((hasAppeared || hasRouted) && !isLast) setIndex(index + 1);

  const close = (reason: 'finished' | 'closed') => {
    log(reason === 'finished' ? 'tutorial_completed' : 'tutorial_closed', { step: step.id });
    onClose();
  };
  useEscapeKey(() => close('closed'));
  const goTo = (next: number) => {
    const nextStep = TUTORIAL_STEPS[next];
    if (nextStep === undefined) {
      close('finished');
      return;
    }
    setIndex(next);
    // 결과 단계로 넘어가면 결과가 나온 뒤 칠해진 동네가 한눈에 보이게 지도를 넓힌다(튜토리얼에서만).
    if (nextStep.id === 'finder-results') requestResultOverview();
    else clearResultOverview();
    // 예시 매물이 없으면 지금 화면에 두고 카드만 바꾼다.
    if (nextStep.screen === 'property' && propertyPath === '') return;
    if (!isOnTutorialScreen(nextStep.screen, pathname)) navigate(tutorialScreenPath(nextStep.screen, propertyPath));
  };

  // 튜토리얼이 대신 누르는 동안은 아래 누름 감지가 단계를 또 넘기지 않게 한다.
  const isAutoClicking = useRef(false);
  const autoClick = (element: HTMLElement | null) => {
    if (element === null) return false;
    isAutoClicking.current = true;
    element.click();
    isAutoClicking.current = false;
    return true;
  };
  // 튜토리얼이 찜을 대신 누르면 별이 켜진 모습을 잠깐 보인 뒤 다음 단계로 넘어간다.
  const [pendingNext, setPendingNext] = useState<number | null>(null);
  useTimeout(
    () => {
      if (pendingNext === null) return;
      setPendingNext(null);
      goTo(pendingNext);
    },
    pendingNext === null ? null : SHOW_BOOKMARK_MS,
  );
  const searchDefaultDestination = () =>
    navigate(NEIGHBORHOODS_PATH, { state: commuteSearchState(TUTORIAL_DEFAULT_DESTINATION) });
  const stepIndex = (id: string) => TUTORIAL_STEPS.findIndex((candidate) => candidate.id === id);

  /**
   * `다음`. 사용자가 그 단계의 동작을 하지 않았으면 튜토리얼이 대신 채워 다음 단계가 비지 않게 한다.
   * 출퇴근 장소가 없으면 초기값(강남역, 앱 기본 조건)으로 찾고, 찾지 않았으면 찾기를 누르고, 동네를 고르지 않았으면 결과의 첫 동네를 고르고,
   * 찜하지 않았으면 고른 동네를 찜한다(별이 켜지는 모습을 보인다). 사용자가 넣은 값은 그대로 쓴다. 매물은 대신 만들지 않는다.
   */
  const next = () => {
    if (pendingNext !== null) return;
    if (isLast) {
      close('finished');
      return;
    }
    if (step.id === 'finder-destination' && findVisibleElement(CHOSEN_DESTINATION) === null) {
      searchDefaultDestination();
      goTo(stepIndex('finder-results'));
      return;
    }
    if (step.id === 'finder-submit' && findVisibleElement(RESULT_MAP) === null) {
      const submit = findVisibleElement(FINDER_SUBMIT);
      if (!(submit instanceof HTMLButtonElement && !submit.disabled && autoClick(submit))) searchDefaultDestination();
    }
    if (step.id === 'finder-results' && findVisibleElement(AREA_BOOKMARK) === null) {
      autoClick(findVisibleElement(RESULT_AREAS));
    }
    if (step.id === 'bookmark' && autoClick(findVisibleElement(AREA_BOOKMARK_ADD))) {
      setPendingNext(index + 1);
      return;
    }
    goTo(index + 1);
  };

  // 강조한 요소를 누르면 누름은 그대로 그 요소에 가서 실제 동작이 일어나고, 튜토리얼은 다음 단계로 넘어간다.
  useDocumentClick((event) => {
    if (isAutoClicking.current || advance.kind !== 'click' || !(event.target instanceof Element)) return;
    if (event.target.closest((step.clickTargets ?? step.targets).join(', ')) === null) return;
    if (isLast) close('finished');
    // 동작이 스스로 다음 화면으로 옮기면(동네 찾기 입구) 그 화면을 따르고, 아니면 다음 단계 화면으로 옮긴다(찜 뒤 기록 지도).
    else if (step.selfNavigates === true) setIndex(index + 1);
    else goTo(index + 1);
  });

  const placement =
    !isDesktop && step.cardPlacement === 'top' ? { top: MOBILE_TOP_OFFSET_FIXED } : placeCard(rect, isDesktop);
  // 가리킬 요소가 없으면 화면 가운데의 크기 없는 점으로 두어 화면 전체를 옅게 덮는다. 요소가 생기면 그 자리에 바로 그린다.
  const spotlight =
    rect === null
      ? { top: window.innerHeight / 2, left: window.innerWidth / 2, width: 0, height: 0 }
      : {
          top: rect.top - SPOTLIGHT_GAP,
          left: rect.left - SPOTLIGHT_GAP,
          width: rect.width + SPOTLIGHT_GAP * 2,
          height: rect.height + SPOTLIGHT_GAP * 2,
        };
  const body = isDesktop && step.desktopBody !== undefined ? step.desktopBody : step.body;

  return (
    <div className={styles.layer}>
      {/* 강조 칸은 단계가 바뀌면 다음 요소 자리에 바로 옮긴다.
          가운데는 비어 있어 아래의 실제 요소가 그대로 보이고 눌린다. 파란 테두리로 누를 곳을 알린다. */}
      <div className={styles.spotlight} data-empty={rect === null || undefined} aria-hidden="true" style={spotlight} />
      <section
        key={step.id}
        className={styles.card}
        data-desktop={isDesktop || undefined}
        style={placement}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tutorial-title"
        aria-describedby="tutorial-body"
      >
        {/* 화면에는 영역 이름만 둔다. 몇 번째 단계인지는 읽기 프로그램에만 알린다. */}
        <p className={styles.section}>
          {TUTORIAL_SECTION_LABELS[step.section]}
          <span className="sr-only">
            , {TUTORIAL_STEPS.length}단계 중 {index + 1}단계
          </span>
        </p>
        <h2 id="tutorial-title">{step.title}</h2>
        <p id="tutorial-body" className={styles.body}>
          {body}
          {rect === null && step.missingNote !== undefined && <> {step.missingNote}</>}
        </p>
        <div className={styles.actions}>
          {/* 마지막 단계는 완료 하나만 둔다. 그 전에는 언제든 끝내기로 닫는다. */}
          {!isLast && (
            <Button variant="text" className={styles.end} onClick={() => close('closed')}>
              끝내기
            </Button>
          )}
          {/* 단계가 바뀌면 카드가 새로 그려져 다음 버튼이 초점을 받는다. 키보드로 이어서 넘길 수 있다. */}
          <Button autoFocus onClick={next}>
            {isLast ? '완료' : '다음'}
          </Button>
        </div>
      </section>
    </div>
  );
};

const styles = {
  /* 덮개는 누름을 그대로 아래 화면에 넘겨, 설명을 보며 가리킨 요소를 바로 써 볼 수 있다. 카드만 누름을 받는다. */
  layer: css`
    label: TutorialTour-layer;
    position: fixed;
    inset: 0;
    z-index: 1100;
    pointer-events: none;
  `,

  /* 가운데는 비워 실제 요소가 그대로 보이고 눌린다. 바깥은 아주 옅게만 덮어 화면이 막힌 느낌이 들지 않게 한다.
     단계가 바뀌면 움직이지 않고 다음 요소 자리에 바로 그린다(움직임이 어지럽다는 의견으로 애니메이션을 두지 않는다). */
  spotlight: css`
    label: TutorialTour-spotlight;
    position: fixed;
    border-radius: var(--radius-md);
    box-shadow:
      0 0 0 3px var(--color-brand-blue),
      0 0 0 9999px rgb(17 20 28 / 22%);

    /* 가리킬 요소가 없을 때는 테두리를 감춰 화면 전체가 고르게 옅게 덮인다. */
    &[data-empty] {
      box-shadow:
        0 0 0 0 transparent,
        0 0 0 9999px rgb(17 20 28 / 22%);
    }
  `,

  card: css`
    label: TutorialTour-card;
    position: fixed;
    right: ${EDGE}px;
    left: ${EDGE}px;
    padding: 1.1rem 1.1rem 0.9rem;
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow: var(--shadow-dialog);
    color: var(--color-ink);
    pointer-events: auto;

    &[data-desktop] {
      right: auto;
      width: 24rem;
    }

    & h2 {
      margin: 0.35rem 0 0.4rem;
      font-size: 1.05rem;
      line-height: 1.4;
    }
  `,

  body: css`
    label: TutorialTour-body;
    margin: 0;
    color: var(--color-ink-soft);
    font-size: 0.875rem;
    line-height: 1.55;
    word-break: keep-all;
  `,

  section: css`
    label: TutorialTour-section;
    display: flex;
    gap: 0.4rem;
    margin: 0;
    color: var(--color-primary);
    font-size: 0.75rem;
    font-weight: 700;
  `,

  actions: css`
    label: TutorialTour-actions;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.5rem;
    margin-top: 0.9rem;
  `,

  /* 끝내기는 왼쪽 끝에, 다음은 오른쪽 끝에 둔다. */
  end: css`
    label: TutorialTour-end;
    margin-right: auto;
  `,
};

export default TutorialTour;
