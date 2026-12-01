import { css, cx } from '@emotion/css';
import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { focusElement } from '@/shared/lib/focus/focusElement';
import { MAP_LAYER } from '@/shared/lib/map-layers/mapLayers';

import Icon from '../icon/Icon';

type BottomSheetProps = {
  title: string;
  /** 참이면 제목을 화면에서 숨기고(읽는 프로그램에는 그대로 읽힌다) 닫기 버튼만 남긴다. 내용이 스스로 무엇인지 보여 줄 때 쓴다. */
  hideTitle?: boolean;
  /** 참이면 제목줄 전체(제목, 닫기)를 화면에서 숨긴다. 내용 안에 닫기를 직접 두는 시트가 쓴다. 제목은 읽는 프로그램에 그대로 읽힌다. */
  hideHeader?: boolean;
  /** 참이면 닫기(X)를 테두리 없는 작은 아이콘으로 그린다. */
  compactClose?: boolean;
  children: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  showCloseButton?: boolean;
  initialHeightPercent?: number;
  resizable?: boolean;
  /** 값이 바뀔 때마다 제목만 보이는 높이로 내린다. 지도 빈 곳을 찍으면 시트를 비키게 할 때 쓴다. */
  peekSignal?: number;
  /** 있으면 제목 왼쪽에 뒤로가기를 둔다. 시트 안에서 목록→정보로 넘어갔을 때 목록으로 돌아가게 한다. */
  onBack?: () => void;
  /** 제목 오른쪽 끝에 둘 동작(외부 링크 아이콘 등). 페이지로 열려 닫기가 생기면 그 왼쪽에 둔다. */
  headerEnd?: ReactNode;
  /** 시트를 크게(expanded) 열면 `headerEnd`를 숨긴다. 작게 올라와 있을 때만 쓰는 이동 도구용이다. */
  hidesHeaderEndWhenExpanded?: boolean;
  /** 제목 아래 작은 한 줄(주소 등). */
  subtitle?: string;
  /**
   * 참이면 아래로 끌어 내리거나 머리의 접기 버튼을 눌러 제목만 남기고 접을 수 있다(닫지 않으므로 보던 것은 그대로다).
   * 접힌 시트는 손잡이나 펼치기 버튼을 누르거나 위로 끌면 다시 열린다. 닫기는 닫기 버튼과 Escape로만 한다.
   */
  collapsible?: boolean;
  /**
   * 처음 열 때 높이 단계. 접어 둔 선호를 이어 갈 때 `peek`을 준다.
   * 접혀 있는 동안 `default`로 바뀌면(마커를 눌러 펼치는 경우) 시트도 펼친다.
   */
  initialMode?: SheetMode;
  /**
   * 끌어 올리거나 키보드로 펼칠 수 있는 가장 높은 단계. `default`면 처음 높이가 끝이라 위로 끌어도 그 높이에 머문다.
   * 내리기와 닫기는 그대로다. 주지 않으면 크게(`expanded`)까지 연다.
   */
  maxMode?: SheetMode;
  /** 높이 단계가 바뀌면(처음 열 때 포함) 알린다. */
  onModeChange?: (mode: SheetMode) => void;
  /**
   * 시트 바로 위 오른쪽에 띄울 것(지도 현재 위치 버튼 등). 시트와 함께 오르내려 시트에 가리지 않는다.
   * 시트 밖 아래층(`MAP_LAYER.sheetFloating`)에 두어, 시트를 올려 지도 위 카드 높이에 닿으면 카드 밑으로 깔린다. 페이지로 열면 숨긴다.
   */
  floating?: ReactNode;
  /** 시트 상자에 덧붙일 클래스. 내용이 바뀔 때 다시 올라오는 전환처럼 화면마다 다른 움직임만 덧붙인다. */
  className?: string;
};

/** 시트 높이 단계. 낮은 것부터 제목만(peek), 처음 높이(default), 크게(expanded). */
export type SheetMode = 'peek' | 'default' | 'expanded';

/**
 * 시트가 올라갈 수 있는 가장 높은 높이(시트가 놓인 칸 대비 %). 처음 높이, 크게 연 높이, 끄는 동안의 높이 모두 이 위로 가지 않는다.
 * 예전에는 끝까지 올리면 화면 전체를 덮는 페이지(full)로 열었는데, 손잡이와 제목줄과 목록이 화면 맨 위 머리와 겹쳐 쌓여 보였다.
 * 이제 모든 시트가 화면 위쪽(머리, 칩 줄)을 남긴다.
 */
const SHEET_MAX_PERCENT = 75;
const SHEET_MIN_PERCENT = 25;

const BottomSheet = ({
  title,
  hideTitle = false,
  hideHeader = false,
  compactClose = false,
  children,
  onClose,
  closeLabel = '상세 닫기',
  showCloseButton = true,
  initialHeightPercent = 58,
  resizable = true,
  peekSignal,
  onBack,
  headerEnd,
  hidesHeaderEndWhenExpanded = false,
  subtitle,
  collapsible = false,
  initialMode = 'default',
  maxMode,
  onModeChange,
  floating,
  className,
}: BottomSheetProps) => {
  const [mode, setMode] = useState<SheetMode>(initialMode);
  const onModeChangeRef = useRef(onModeChange);
  onModeChangeRef.current = onModeChange;
  useEffect(() => {
    onModeChangeRef.current?.(mode);
  }, [mode]);
  // 접어 둔 선호가 밖에서 풀리면 접힌 시트를 펼친다. 시트를 직접 끌어 올린 경우는 이미 peek이 아니라 건드리지 않는다.
  const [lastInitialMode, setLastInitialMode] = useState(initialMode);
  if (lastInitialMode !== initialMode) {
    setLastInitialMode(initialMode);
    if (initialMode === 'default' && mode === 'peek') setMode('default');
  }
  const allModes: SheetMode[] = ['peek', 'default', 'expanded'];
  const maxIndex = maxMode === undefined ? -1 : allModes.indexOf(maxMode);
  const modes = maxIndex < 0 ? allModes : allModes.slice(0, maxIndex + 1);
  const canExpand = modes.includes('expanded');
  const [lastPeekSignal, setLastPeekSignal] = useState(peekSignal);
  if (lastPeekSignal !== peekSignal) {
    setLastPeekSignal(peekSignal);
    setMode('peek');
  }
  // frame: 끌기 시작에 한 번 늘려 둔 시트 실제 높이. 끄는 동안은 이 높이를 그대로 두고 transform으로만 움직인다.
  const gesture = useRef<{
    startX: number;
    startY: number;
    height: number;
    limit: number;
    frame: number | null;
  } | null>(null);
  // 누른 뒤 손가락이 움직였는지. 끌었거나 옆으로 쓸었으면 손을 뗄 때 누르기(펼치기)로 치지 않는다.
  const dragged = useRef(false);
  const sheetRef = useRef<HTMLElement>(null);
  const floatingRef = useRef<HTMLDivElement>(null);
  // 띄운 버튼 줄은 시트 밖에 있어 시트 높이를 직접 따라가지 못한다. 시트의 지금 높이(끄는 동안 밀어 내린 것은 빼고)와 키패드 높이를 옮겨 적는다.
  const syncFloating = () => {
    const sheet = sheetRef.current;
    const floatingLayer = floatingRef.current;
    if (!sheet || !floatingLayer) return;
    floatingLayer.style.setProperty('--sheet-offset', `${sheet.offsetHeight}px`);
    floatingLayer.style.setProperty('--keyboard-inset', sheet.style.getPropertyValue('--keyboard-inset'));
    floatingLayer.style.transform = sheet.style.transform;
  };
  const hasFloating = Boolean(floating);
  useLayoutEffect(() => {
    if (!hasFloating) return;
    syncFloating();
    const sheet = sheetRef.current;
    if (sheet === null || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(syncFloating);
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [hasFloating, mode]);
  // 휴대폰 키패드가 오르면 시트 아래쪽이 가려진다. 키패드 높이만큼 시트를 위로 올려, 시트를 높게 열지 않아도 입력칸이 보이게 한다.
  // 시트 요소가 붙을 때 화면 크기 구독을 걸고 떨어질 때 푼다.
  const attachSheet = useCallback((sheet: HTMLElement | null) => {
    sheetRef.current = sheet;
    const viewport = window.visualViewport;
    if (viewport === null || viewport === undefined || sheet === null) return;
    const update = () => {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      sheet.style.setProperty('--keyboard-inset', `${Math.round(inset)}px`);
      syncFloating();
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      sheetRef.current = null;
    };
    // syncFloating은 ref만 읽는다.
  }, []);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // 터치로 열었으면 초점 테두리 없이 초점만 옮긴다. 키보드로 열었을 때만 테두리가 보인다.
    focusElement(showCloseButton ? closeButtonRef.current : resizable ? handleRef.current : sheetRef.current, {
      preventScroll: true,
    });
  }, [showCloseButton, resizable]);
  const back = onBack;
  // 끄는 동안 직접 넣은 인라인 높이와 위치를 지운다. 놓은 뒤 높이는 mode가 정한다.
  const clearDrag = () => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.style.removeProperty('--sheet-height');
    sheet.style.removeProperty('transform');
    delete sheet.dataset.dragging;
    syncFloating();
  };
  // 옆으로 쓸거나 누르는 동작은 시트 끌기로 잡지 않는다. 손을 놓을 때까지 시트를 그대로 둔다.
  const abandon = (event: PointerEvent<HTMLButtonElement>) => {
    gesture.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    clearDrag();
  };
  const finish = (event: PointerEvent<HTMLButtonElement>) => {
    const start = gesture.current;
    gesture.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    clearDrag();
    if (!start || !dragged.current) return;
    const released = start.height + start.startY - event.clientY;
    if (collapsible && mode === 'peek' && released > start.height + 24) setMode('default');
    else if (released < start.limit * 0.25) {
      if (collapsible) setMode('peek');
      else onClose();
    } else setMode(canExpand && released > start.limit * 0.6 ? 'expanded' : 'default');
  };
  return (
    <>
      {hasFloating && (
        <div ref={floatingRef} className={styles.floating} data-mode={mode}>
          {floating}
        </div>
      )}
      <section
        ref={attachSheet}
        className={className ? cx(styles.sheet, className) : styles.sheet}
        aria-label={title}
        tabIndex={-1}
        data-resizable={resizable}
        data-expanded={mode === 'expanded' || undefined}
        data-mode={mode}
        style={
          {
            '--sheet-default-height': `${Math.max(SHEET_MIN_PERCENT, Math.min(SHEET_MAX_PERCENT, initialHeightPercent))}%`,
          } as CSSProperties
        }
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            onClose();
          }
        }}
      >
        {resizable && (
          <button
            ref={handleRef}
            className={styles.grabber}
            type="button"
            aria-label="상세 패널 높이 조절"
            aria-expanded={mode === 'expanded'}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              dragged.current = false;
              const sheet = sheetRef.current;
              if (!sheet) return;
              gesture.current = {
                startX: event.clientX,
                startY: event.clientY,
                height: sheet.getBoundingClientRect().height,
                limit: sheet.parentElement?.getBoundingClientRect().height ?? window.innerHeight,
                frame: null,
              };
              event.currentTarget.setPointerCapture?.(event.pointerId);
            }}
            onPointerMove={(event) => {
              const start = gesture.current;
              const sheet = sheetRef.current;
              if (!start || !sheet) return;
              const dx = Math.abs(event.clientX - start.startX);
              const dy = Math.abs(event.clientY - start.startY);
              if (start.frame === null) {
                if (Math.max(dx, dy) < 6) return;
                dragged.current = true;
                // 처음 움직임이 세로보다 가로로 크면 옆으로 쓰는 동작이다. 시트를 끌지 않고 이번 누름을 놓아준다.
                if (dx > dy) {
                  abandon(event);
                  return;
                }
              }
              // 펼칠 단계가 없으면 처음 높이 위로는 끌려 올라가지 않는다. 펼칠 수 있어도 가장 높은 높이(SHEET_MAX_PERCENT) 위로는 가지 않는다.
              const max = canExpand || mode === 'peek' ? (start.limit * SHEET_MAX_PERCENT) / 100 : start.height;
              const target = Math.max(80, Math.min(max, start.height + start.startY - event.clientY));
              // 높이를 바꾸면 움직일 때마다 시트 안 전체를 다시 배치하고 그린다. 시작에 한 번만 최대 높이로 늘리고,
              // 그 뒤로는 보이는 높이만큼만 올라오게 아래로 밀어(transform) 합성만 일어나게 한다.
              if (start.frame === null) {
                sheet.dataset.dragging = 'true';
                sheet.style.setProperty('--sheet-height', `${max}px`);
                // max-height에 걸리면 덜 늘어나므로 실제 높이를 기준으로 민다.
                start.frame = sheet.getBoundingClientRect().height;
              }
              // 끄는 동안에도 3D 변환으로 두어, 시트가 처음부터 올라가 있던 자기 레이어(translateZ)에서 내려오지 않게 한다(아래 sheet 스타일 참고).
              sheet.style.transform = `translate3d(0, ${Math.max(0, start.frame - Math.min(target, start.frame))}px, 0)`;
              syncFloating();
            }}
            onPointerUp={finish}
            onPointerCancel={abandon}
            // 누르기만 해서는 높이를 바꾸지 않는다. 끌어서 바꾸고, 키보드는 위·아래 화살표로 한 단계씩 바꾼다.
            onClick={() => {
              const wasDragged = dragged.current;
              dragged.current = false;
              if (collapsible && mode === 'peek' && !wasDragged) setMode('default');
            }}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
              event.preventDefault();
              const index = modes.indexOf(mode);
              setMode(modes[Math.max(0, Math.min(modes.length - 1, index + (event.key === 'ArrowUp' ? 1 : -1)))]);
            }}
          >
            <span />
          </button>
        )}
        <header className={hideHeader ? `${styles.header} sr-only` : styles.header}>
          {back && (
            <button type="button" className={styles.back} aria-label="뒤로 가기" onClick={back}>
              <Icon name="chevron-left" size={22} />
            </button>
          )}
          <div className={styles.titles}>
            <h2 className={hideTitle ? 'sr-only' : undefined}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {hidesHeaderEndWhenExpanded && mode === 'expanded' ? null : headerEnd}
          {collapsible && (
            <button
              type="button"
              aria-label={mode === 'peek' ? '시트 펼치기' : '시트 접기'}
              aria-expanded={mode !== 'peek'}
              onClick={() => setMode(mode === 'peek' ? 'default' : 'peek')}
            >
              <Icon name={mode === 'peek' ? 'chevron-up' : 'chevron-down'} size={20} />
            </button>
          )}
          {showCloseButton && (
            <button
              ref={closeButtonRef}
              type="button"
              className={compactClose ? styles.compactClose : undefined}
              onClick={onClose}
              aria-label={closeLabel}
            >
              <Icon name="close" size={compactClose ? 16 : 20} />
            </button>
          )}
        </header>
        <div className={styles.content} data-header-hidden={hideHeader || undefined}>
          {children}
        </div>
      </section>
    </>
  );
};

const styles = {
  // 다른 요소의 선택자에서 `.BottomSheet-sheet`로 가리킨다.
  sheet: cx(
    css`
      label: BottomSheet-sheet;
      position: absolute;
      left: 0;
      right: 0;
      bottom: calc(var(--map-sheet-bottom, 0px) + var(--keyboard-inset, 0px));
      height: var(--sheet-height, var(--sheet-default-height, 58%));
      /* 내용 높이를 따르는 시트(height: auto)도 가장 높은 높이 위로는 올라가지 않는다. */
      max-height: min(
        calc(100% - var(--map-sheet-bottom, 0px) - var(--keyboard-inset, 0px) - 1rem),
        ${SHEET_MAX_PERCENT}%
      );
      display: flex;
      flex-direction: column;
      z-index: ${MAP_LAYER.sheet};
      border-radius: 1.25rem 1.25rem 0 0;
      background: var(--color-surface);
      color: var(--color-ink);
      box-shadow: 0 -0.35rem 1.4rem rgb(0 0 0 / 12%);
      /* 아이폰 사파리는 GL 지도 캔버스 위에 겹친 시트를 겹침 때문에 뒤늦게 레이어로 올리면서, 첫 터치 전까지 배경을 칠하지 않아
         양옆이 비어 보였다(#546). 처음부터 시트를 자기 레이어로 올려 만들 때 칠하게 한다. 끄는 동안은 인라인 translateY가 이 값을 덮는다. */
      transform: translateZ(0);
      backface-visibility: hidden;
      /* 시트 위로 띄운 버튼(floating)이 잘리지 않게 넘치는 것은 자르지 않는다. 내용은 content 안에서 스크롤한다. */

      &[data-mode='expanded'] {
        height: var(--sheet-height, ${SHEET_MAX_PERCENT}%);
      }

      /* 제목만 남기고 내린다. 높이는 손잡이와 제목줄에 맞춘다(제목 아래 줄이 있어도 잘리지 않는다). 내용은 끄는 동안에만 보인다. */
      &[data-mode='peek'] {
        height: var(--sheet-height, auto);
      }

      /* 끄는 동안은 transform만 바꾸므로 미리 레이어로 올려 둔다. */
      &[data-dragging='true'] {
        will-change: transform;
      }

      /* 태블릿(768~1023px)은 휴대폰 화면 구성을 써서 시트도 화면 폭을 채운다. 데스크탑만 30rem 폭으로 가운데에 띄운다. */
      @media (min-width: 1024px) {
        max-width: 30rem;
        margin-right: auto;
        margin-left: auto;
      }
    `,
    'BottomSheet-sheet',
  ),

  /* 시트 위 가장자리 바로 위 오른쪽. 시트의 형제라 지도 위 카드보다 아래층에 둘 수 있고, 높이와 끄는 동안의 transform은 시트에서 옮겨 적는다.
     빈 자리는 지도 조작을 막지 않는다. 다른 요소의 선택자에서 `.BottomSheet-floating`으로 가리킨다. */
  floating: cx(
    css`
      label: BottomSheet-floating;
      position: absolute;
      left: 0;
      right: 0;
      bottom: calc(var(--map-sheet-bottom, 0px) + var(--keyboard-inset, 0px) + var(--sheet-offset, 0px) + 0.75rem);
      z-index: ${MAP_LAYER.sheetFloating};
      display: flex;
      justify-content: flex-end;
      padding: 0 0.85rem;
      pointer-events: none;

      & > * {
        pointer-events: auto;
      }

      @media (min-width: 1024px) {
        max-width: 30rem;
        margin-right: auto;
        margin-left: auto;
      }
    `,
    'BottomSheet-floating',
  ),

  grabber: css`
    label: BottomSheet-grabber;
    flex: none;
    display: grid;
    place-items: center;
    width: 100%;
    height: 1.75rem;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: ns-resize;
    touch-action: none;

    & span {
      width: 2.5rem;
      height: 0.25rem;
      border-radius: 999px;
      background: var(--color-border-strong);
    }
  `,

  header: css`
    label: BottomSheet-header;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.25rem;
    padding: 0.35rem 1.25rem 0.7rem;
    flex: none;

    & h2 {
      overflow: hidden;
      font-size: 1.05rem;
      margin: 0;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .BottomSheet-sheet[data-resizable='false'] & {
      padding-top: 1.25rem;
    }

    & button {
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      padding: 0;
      background: none;
      color: inherit;
      border: 0;
      cursor: pointer;
    }
  `,

  /* 닫기를 테두리 없는 작은 회색 아이콘으로 둔다(메모처럼 가벼운 시트용). */
  compactClose: css`
    label: BottomSheet-compactClose;

    && {
      width: 1.75rem;
      height: 1.75rem;
      border: 0;
      color: var(--color-muted);
    }
  `,

  titles: css`
    label: BottomSheet-titles;
    display: grid;
    flex: 1;
    gap: 0.15rem;
    min-width: 0;

    & p {
      margin: 0;
      overflow: hidden;
      color: var(--color-muted);
      font-size: 0.78rem;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,

  back: css`
    label: BottomSheet-back;

    .BottomSheet-sheet & {
      margin-left: -0.5rem;
    }
  `,

  content: css`
    label: BottomSheet-content;
    /* 시트 안은 세로로만 스크롤한다. 내용이 시트보다 넓어져도 옆으로 끌리거나 흔들리지 않는다(가로로 넘기는 목록은 제 칸 안에서 스크롤한다). */
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    min-height: 0;
    flex: 1;
    padding: 0 1.25rem 1.5rem;

    /* 끄는 동안은 안을 스크롤하지 않는다. 아이폰 사파리는 끌기 시작에 시트를 늘릴 때 스크롤 칸이 늘어난 부분을 다시 그리지 않아
       중간 높이에서 글이 비어 보일 수 있었다. 끄는 동안 스크롤 칸을 풀어 시트와 함께 그리게 한다. */
    .BottomSheet-sheet[data-dragging] & {
      overflow-y: hidden;
    }

    /* 접힌 시트는 제목만 보인다. 첫 내용 윗부분이 제목 아래로 비치지 않게 숨기고, 끌어 올리는 동안에는 다시 보인다. */
    .BottomSheet-sheet[data-mode='peek']:not([data-dragging]) & {
      display: none;
    }

    /* 제목줄을 숨긴 시트는 내용이 맨 위부터 시작하므로 위쪽 여백을 준다. */
    &[data-header-hidden='true'] {
      padding-top: 1.25rem;
    }
  `,
};

export default BottomSheet;
