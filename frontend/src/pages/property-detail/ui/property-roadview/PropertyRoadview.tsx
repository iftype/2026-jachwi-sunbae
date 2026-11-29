import { css } from '@emotion/css';

import useNaverRoadview from '@/features/map/hooks/useNaverRoadview';
import useFirstVisible from '@/shared/lib/hooks/useFirstVisible';

type PropertyRoadviewProps = {
  latitude: number;
  longitude: number;
};

/**
 * 사진 없는 매물의 대표 이미지 위에 덮는 로드뷰. 매물 자리에서 가장 가까운 촬영 지점에서 매물 쪽을 바라보고, 끌어서 그 자리만 둘러본다.
 * 찾기 전이나 로드뷰가 없는 자리, 불러오지 못했을 때는 아무것도 그리지 않아 아래 기본 이미지가 그대로 보인다.
 * 로드뷰 서브모듈은 이 칸이 화면 가까이 올 때만 받는다. 데모 지도에서는 받지 않는다.
 * 자리가 바뀌면 다시 찾도록 부르는 쪽에서 좌표를 key로 준다.
 */
const PropertyRoadview = ({ latitude, longitude }: PropertyRoadviewProps) => {
  const [sectionRef, isVisible] = useFirstVisible<HTMLDivElement>();
  const { state, isSdkReady, viewRef } = useNaverRoadview({ latitude, longitude }, isVisible);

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
          {state.photoDate === null ? '로드뷰' : `로드뷰, ${state.photoDate} 촬영`}
        </span>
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

  caption: css`
    label: PropertyRoadview-caption;
    position: absolute;
    /* 위는 뒤로 가기 버튼과 NAVER 로고, 아래 2rem은 상세 정보 칸이 덮으므로 그 위 왼쪽에 둔다. */
    bottom: 2.75rem;
    left: 0.75rem;
    z-index: 1;
    padding: 0.25rem 0.55rem;
    border-radius: 999px;
    background: rgb(33 33 36 / 72%);
    color: #fff;
    font-size: 0.72rem;
    font-weight: 700;
    pointer-events: none;
  `,
};

export default PropertyRoadview;
