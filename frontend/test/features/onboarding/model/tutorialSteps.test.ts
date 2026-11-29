import { describe, expect, it } from 'vitest';

import {
  countFirstPageProperties,
  isTutorialStart,
  TUTORIAL_START_STATE,
} from '@/features/onboarding/lib/tutorialStart';
import { isOnTutorialScreen, TUTORIAL_STEPS } from '@/features/onboarding/model/tutorialSteps';

describe('tutorialSteps', () => {
  it('동네 찾기, 찜, 매물 등록, 수정 순서로 둔다', () => {
    expect([...new Set(TUTORIAL_STEPS.map((step) => step.section))]).toEqual(['finder', 'bookmark', 'record', 'edit']);
  });

  it('동네 결과 주소와 매물 상세 주소에서는 화면을 옮기지 않는다', () => {
    expect(isOnTutorialScreen('neighborhoods', '/neighborhoods/areas/1168064000')).toBe(true);
    expect(isOnTutorialScreen('records', '/neighborhoods')).toBe(false);
    // 방금 만든 매물처럼 다른 매물 상세에 있어도 그 화면을 따른다.
    expect(isOnTutorialScreen('property', '/properties/31')).toBe(true);
    expect(isOnTutorialScreen('property', '/properties/-1')).toBe(true);
    expect(isOnTutorialScreen('property', '/properties/31/photos')).toBe(false);
  });

  it('시작 표시는 모양을 확인해 읽는다', () => {
    expect(isTutorialStart(TUTORIAL_START_STATE)).toBe(true);
    expect(isTutorialStart({ startTutorial: 'yes' })).toBe(false);
    expect(isTutorialStart(null)).toBe(false);
  });

  it('캐시의 매물 목록은 모양을 확인해 첫 쪽 매물 수를 센다', () => {
    expect(countFirstPageProperties({ pages: [{ content: [{}, {}] }] })).toBe(2);
    expect(countFirstPageProperties({ pages: [{ content: [] }] })).toBe(0);
    expect(countFirstPageProperties(undefined)).toBeNull();
    expect(countFirstPageProperties({ pages: [{}] })).toBeNull();
  });
});
