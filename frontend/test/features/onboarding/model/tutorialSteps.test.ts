import { describe, expect, it } from 'vitest';

import {
  countFirstPageProperties,
  isTutorialStart,
  TUTORIAL_START_STATE,
} from '@/features/onboarding/lib/tutorialStart';
import {
  isOnTutorialScreen,
  nextSectionIndex,
  sectionProgress,
  TUTORIAL_STEPS,
} from '@/features/onboarding/model/tutorialSteps';

describe('tutorialSteps', () => {
  it('동네 찾기, 찜, 매물 등록, 수정, 메모 순서로 둔다', () => {
    expect([...new Set(TUTORIAL_STEPS.map((step) => step.section))]).toEqual([
      'finder',
      'bookmark',
      'record',
      'edit',
      'memo',
    ]);
  });

  it('다음 영역의 첫 단계를 찾고, 마지막 영역이면 없다', () => {
    expect(nextSectionIndex(TUTORIAL_STEPS, 0)).toBe(4);
    expect(nextSectionIndex(TUTORIAL_STEPS, 2)).toBe(4);
    expect(nextSectionIndex(TUTORIAL_STEPS, TUTORIAL_STEPS.length - 1)).toBeNull();
  });

  it('영역 안에서 몇 번째 단계인지 센다', () => {
    expect(sectionProgress(TUTORIAL_STEPS, 2)).toEqual({ position: 3, total: 4 });
    expect(sectionProgress(TUTORIAL_STEPS, 4)).toEqual({ position: 1, total: 1 });
  });

  it('동네 결과 주소와 매물 상세 주소에서는 화면을 옮기지 않는다', () => {
    expect(isOnTutorialScreen('neighborhoods', '/neighborhoods/areas/1168064000', '/properties/7')).toBe(true);
    expect(isOnTutorialScreen('records', '/neighborhoods', '/properties/7')).toBe(false);
    expect(isOnTutorialScreen('property', '/properties/7', '/properties/7')).toBe(true);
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
