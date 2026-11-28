import { css, cx } from '@emotion/css';

import { SegmentedControl, SegmentedControlItem } from '@/shared/ui/segmented-control/SegmentedControl';

import type { AreaViewMode } from '../../model/recommendedAreas';

type Props = {
  mode: AreaViewMode;
  recommendedCount: number;
  totalCount: number;
  onChange: (mode: AreaViewMode) => void;
  className?: string;
};

/** 결과 지도에 추천 동만 칠할지, 조건에 맞는 동을 모두 칠할지 고르는 전환. 데스크탑과 휴대폰이 함께 쓴다. */
const AreaViewToggle = ({ mode, recommendedCount, totalCount, onChange, className }: Props) => (
  <SegmentedControl
    className={cx(styles.root, className)}
    aria-label="지도에 칠할 동네"
    value={mode}
    onValueChange={(value) => onChange(value === 'all' ? 'all' : 'recommended')}
  >
    <SegmentedControlItem value="recommended">추천 {recommendedCount}곳</SegmentedControlItem>
    <SegmentedControlItem value="all">전체 {totalCount}곳</SegmentedControlItem>
  </SegmentedControl>
);

const styles = {
  root: css`
    label: AreaViewToggle-root;
    pointer-events: auto;
    flex: none;
    border: 1px solid var(--color-border);
    background: var(--color-surface);
    box-shadow: 0 1px 6px rgb(0 0 0 / 8%);

    && button {
      min-height: 2rem;
      padding: 0 0.6rem;
      font-size: 0.75rem;
    }

    && button[aria-checked='true'] {
      background: var(--color-card-surface);
      box-shadow: none;
    }
  `,
};

export default AreaViewToggle;
