import { css } from '@emotion/css';

import useNaverRoadview from '@/features/map/hooks/useNaverRoadview';
import useFirstVisible from '@/shared/lib/hooks/useFirstVisible';
import Icon from '@/shared/ui/icon/Icon';

type PropertyRoadviewProps = {
  latitude: number;
  longitude: number;
};

/**
 * 매물 상세 대표 영역의 사진(없으면 기본 이미지) 위에 덮는 로드뷰. 매물 자리에서 가장 가까운 촬영 지점에서 매물 쪽을 바라본다.
 * 끌어서 둘러보고, 길 위 화살표나 바닥을 눌러 길 따라 옮겨 갈 수 있다. 촬영일과 매물까지 거리는 지금 보는 지점 기준이다.
 * 찾기 전이나 로드뷰가 없는 자리, 불러오지 못했을 때는 아무것도 그리지 않아 아래 사진이나 기본 이미지가 그대로 보인다.
 * 로드뷰 서브모듈은 이 칸이 화면 가까이 올 때만 받는다. 데모 지도에서는 받지 않는다.
 * 자리가 바뀌면 다시 찾도록 부르는 쪽에서 좌표를 key로 준다.
 */
const PropertyRoadview = ({ latitude, longitude }: PropertyRoadviewProps) => {
  const [sectionRef, isVisible] = useFirstVisible<HTMLDivElement>();
  const { state, isSdkReady, viewRef, isAway, resetView } = useNaverRoadview({ latitude, longitude }, isVisible);

  if (state.status === 'unavailable' || state.status === 'none' || state.status === 'error') return null;
  const isReady = state.status === 'ready';
  return (
    <div
      ref={sectionRef}
      className={styles.layer}
      data-ready={isReady ? 'true' : undefined}
      role="region"
      aria-label="매물 로드뷰"
      aria-hidden={isReady ? undefined : 'true'}
    >
      {isSdkReady && <div ref={viewRef} className={styles.view} aria-label="로드뷰 둘러보기" />}
      {isReady && (
        <span className={styles.caption}>
          <span>{state.photoDate === null ? '로드뷰' : `로드뷰, ${state.photoDate} 촬영`}</span>
          <span>{`매물에서 약 ${Math.round(state.distanceMeters)}m`}</span>
        </span>
      )}
      {/* 처음 촬영 지점에서 옮겨 갔거나 시야를 돌렸을 때만 보인다. */}
      {isReady && isAway && (
        <button
          className={styles.reset}
          type="button"
          aria-label="로드뷰를 처음 촬영 지점의 매물 앞으로 되돌리기"
          onClick={resetView}
        >
          <Icon name="refresh" size={14} />
          매물 앞으로
        </button>
      )}
    </div>
  );
};

const styles = {
  /* 매물 쪽으로 돌려 놓기 전에는 숨겨 기본 이미지가 보이고, 엉뚱한 방향이 잠깐 보이지 않게 한다. */
  layer: css`
    label: PropertyRoadview-layer;
    position: absolute;
    inset: 0;
    /* 로드뷰는 끌거나 옮겨 가는 동안 계속 다시 그린다. 이 칸만 따로 합성하고 그림이 칸 밖으로 번지지 않게 해 아래 상세 칸을 건드리지 않는다. */
    contain: paint;
    transform: translateZ(0);
    opacity: 0;
    pointer-events: none;
    transition: opacity 200ms ease;

    &[data-ready='true'] {
      opacity: 1;
      pointer-events: auto;
    }
  `,

  view: css`
    label: PropertyRoadview-view;
    position: absolute;
    inset: 0;
    cursor: grab;
  `,

  /* 돌리거나 옮겨 갔을 때 바로 눈에 띄게 로드뷰 안 가운데 위에 띄운다. 위 오른쪽은 NAVER 로고 자리다. */
  reset: css`
    label: PropertyRoadview-reset;
    position: absolute;
    top: 0.75rem;
    left: 50%;
    transform: translateX(-50%);
    z-index: 1;
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 2rem;
    padding: 0 0.7rem;
    border: 0;
    border-radius: 999px;
    background: rgb(255 255 255 / 94%);
    box-shadow: 0 2px 8px rgb(0 0 0 / 18%);
    color: var(--color-ink);
    font-size: 0.75rem;
    font-weight: 700;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }
  `,

  caption: css`
    label: PropertyRoadview-caption;
    position: absolute;
    /* 위는 뒤로 가기 버튼과 NAVER 로고, 아래 2rem은 상세 정보 칸이 덮으므로 그 위 왼쪽에 둔다. */
    bottom: 2.75rem;
    left: 0.75rem;
    z-index: 1;
    display: grid;
    gap: 0.1rem;
    padding: 0.3rem 0.6rem;
    border-radius: 0.6rem;
    background: rgb(33 33 36 / 72%);
    color: #fff;
    font-size: 0.72rem;
    font-weight: 700;
    pointer-events: none;

    /* 거리 줄은 촬영일 아래에 조금 작고 옅게 둔다. */
    & > span + span {
      font-size: 0.68rem;
      font-weight: 600;
      opacity: 0.85;
    }
  `,
};

export default PropertyRoadview;
