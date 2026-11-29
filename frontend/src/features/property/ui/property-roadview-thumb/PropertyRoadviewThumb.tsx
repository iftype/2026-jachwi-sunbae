import { css } from '@emotion/css';

import useRoadviewThumb from '@/features/map/hooks/useRoadviewThumb';
import useFirstVisible from '@/shared/lib/hooks/useFirstVisible';

type PropertyRoadviewThumbProps = {
  latitude: number;
  longitude: number;
};

/**
 * 선택한 매물 카드의 사진 자리(집 그림) 위에 덮는 로드뷰 한 장면. 매물 쪽을 바라본 채 고정하고 누름은 아래 카드 단추가 받는다.
 * 찾기 전, 로드뷰가 없는 자리, 불러오지 못했을 때는 그리지 않아 집 그림이 그대로 보인다. 자리가 바뀌면 부르는 쪽이 좌표를 key로 준다.
 */
const PropertyRoadviewThumb = ({ latitude, longitude }: PropertyRoadviewThumbProps) => {
  const [layerRef, isVisible] = useFirstVisible<HTMLDivElement>('0px');
  const { state, isSdkReady, slotRef } = useRoadviewThumb({ latitude, longitude }, isVisible);
  if (state.status === 'unavailable' || state.status === 'none' || state.status === 'error') return null;
  return (
    <div
      ref={layerRef}
      className={styles.layer}
      data-ready={state.status === 'ready' ? 'true' : undefined}
      aria-hidden="true"
    >
      {isSdkReady && <div ref={slotRef} className={styles.slot} />}
      {state.status === 'ready' && <span className={styles.badge}>로드뷰</span>}
    </div>
  );
};

const styles = {
  /* 매물 쪽으로 돌려 놓기 전에는 숨겨 집 그림이 보인다. 카드 단추가 눌림을 받도록 이 층은 누름을 통과시킨다. */
  layer: css`
    label: PropertyRoadviewThumb-layer;
    position: absolute;
    inset: 0;
    overflow: hidden;
    contain: paint;
    opacity: 0;
    pointer-events: none;
    transition: opacity 200ms ease;

    &[data-ready='true'] {
      opacity: 1;
    }
  `,

  slot: css`
    label: PropertyRoadviewThumb-slot;
    position: absolute;
    inset: 0;
  `,

  /* NAVER 로고(오른쪽 아래)를 가리지 않게 왼쪽 위에 작게 둔다. */
  badge: css`
    label: PropertyRoadviewThumb-badge;
    position: absolute;
    top: 0.3rem;
    left: 0.3rem;
    z-index: 1;
    padding: 0.1rem 0.35rem;
    border-radius: 0.35rem;
    background: rgb(33 33 36 / 72%);
    color: #fff;
    font-size: 0.6rem;
    font-weight: 700;
  `,
};

export default PropertyRoadviewThumb;
