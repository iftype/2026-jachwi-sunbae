import { css } from '@emotion/css';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { usePropertyList } from '@/features/property/api/useProperties';
import { withPreviewProperties } from '@/features/property/model/sampleProperties';
import { useLogger } from '@/shared/lib/analytics/logging';
import useElementRect, { type ElementRect } from '@/shared/lib/hooks/useElementRect';
import useEscapeKey from '@/shared/lib/hooks/useEscapeKey';
import useIsDesktop from '@/shared/lib/hooks/useIsDesktop';
import { propertyDetailPath } from '@/shared/lib/navigation/appPaths';
import { Button } from '@/shared/ui/button/Button';

import {
  isOnTutorialScreen,
  nextSectionIndex,
  sectionProgress,
  TUTORIAL_SECTION_LABELS,
  TUTORIAL_STEPS,
  tutorialScreenPath,
} from '../../model/tutorialSteps';

type Props = {
  onClose: () => void;
};

/** 가리킨 요소 둘레에 둘 여백(px). */
const SPOTLIGHT_GAP = 6;
/** 카드를 요소 위나 아래에 둘 때 필요한 높이(px). 모자라면 화면 아래에 띄운다. */
const CARD_ROOM = 210;
const EDGE = 16;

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
  return { bottom: EDGE + 72, left };
};

/**
 * 사용 가이드 튜토리얼. 단계마다 실제 화면의 요소를 밝게 남기고 나머지를 어둡게 덮은 뒤, 옆에 설명 카드를 띄운다.
 * 덮개는 누름을 막지 않아 설명을 보며 그 요소를 바로 써 볼 수 있다. `다음`은 다음 단계 화면으로 옮기고,
 * `건너뛰기`는 지금 영역(동네 찾기, 찜, 등록, 수정, 메모)을 넘기고, `끝내기`와 Esc는 언제든 닫는다.
 */
const TutorialTour = ({ onClose }: Props) => {
  const [index, setIndex] = useState(0);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isDesktop = useIsDesktop();
  const { log } = useLogger();
  const properties = usePropertyList();
  const firstPropertyId = withPreviewProperties(
    properties.data?.pages.flatMap((page) => page.content) ?? [],
    properties.isSuccess,
  ).properties[0]?.propertyId;
  const propertyPath = firstPropertyId === undefined ? '' : propertyDetailPath(firstPropertyId);

  const step = TUTORIAL_STEPS[index] ?? TUTORIAL_STEPS[0];
  const rect = useElementRect(step.targets);
  const progress = sectionProgress(TUTORIAL_STEPS, index);
  const isLast = index === TUTORIAL_STEPS.length - 1;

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
    // 매물이 아직 없으면(목록을 받는 중) 지금 화면에 두고 카드만 바꾼다.
    if (nextStep.screen === 'property' && propertyPath === '') return;
    if (!isOnTutorialScreen(nextStep.screen, pathname, propertyPath))
      navigate(tutorialScreenPath(nextStep.screen, propertyPath));
  };

  const skipSection = () => {
    log('tutorial_section_skipped', { section: step.section });
    const next = nextSectionIndex(TUTORIAL_STEPS, index);
    if (next === null) close('closed');
    else goTo(next);
  };

  const placement = placeCard(rect, isDesktop);
  const body = isDesktop && step.desktopBody !== undefined ? step.desktopBody : step.body;

  return (
    <div className={styles.layer}>
      {rect !== null ? (
        <div
          className={styles.spotlight}
          aria-hidden="true"
          style={{
            top: rect.top - SPOTLIGHT_GAP,
            left: rect.left - SPOTLIGHT_GAP,
            width: rect.width + SPOTLIGHT_GAP * 2,
            height: rect.height + SPOTLIGHT_GAP * 2,
          }}
        />
      ) : (
        <div className={styles.dim} aria-hidden="true" />
      )}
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
        <p className={styles.section}>
          {TUTORIAL_SECTION_LABELS[step.section]}
          <span>
            {progress.position} / {progress.total}
          </span>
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
          <Button variant="text" className={styles.end} onClick={() => close('closed')}>
            끝내기
          </Button>
          <Button variant="secondary" onClick={skipSection}>
            건너뛰기
          </Button>
          {/* 단계가 바뀌면 카드가 새로 그려져 다음 버튼이 초점을 받는다. 키보드로 이어서 넘길 수 있다. */}
          <Button autoFocus onClick={() => (isLast ? close('finished') : goTo(index + 1))}>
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

  spotlight: css`
    label: TutorialTour-spotlight;
    position: fixed;
    border-radius: var(--radius-md);
    box-shadow:
      0 0 0 2px var(--color-surface),
      0 0 0 9999px rgb(17 20 28 / 48%);
    transition:
      top 200ms ease,
      left 200ms ease,
      width 200ms ease,
      height 200ms ease;

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  `,

  dim: css`
    label: TutorialTour-dim;
    position: fixed;
    inset: 0;
    background: rgb(17 20 28 / 48%);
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

    & > span:first-of-type {
      color: var(--color-ink-soft);
      font-weight: 600;
    }
  `,

  actions: css`
    label: TutorialTour-actions;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.9rem;
  `,

  /* 끝내기는 왼쪽 끝에 두고 건너뛰기와 다음은 오른쪽에 모은다. */
  end: css`
    label: TutorialTour-end;
    margin-right: auto;
  `,
};

export default TutorialTour;
