import type { RoadviewSight } from './roadview';

/**
 * 지금 화면에 보이는 로드뷰의 시야 하나. 매물 상세 대표 영역의 로드뷰가 쓰고, 같은 화면의 지도(휴대폰은 상세 안 작은 지도,
 * 데스크탑은 옆 큰 지도)가 읽어 촬영 지점과 시야를 그린다. 로드뷰가 사라지면 null이다.
 */
let current: RoadviewSight | null = null;
const listeners = new Set<() => void>();

export const roadviewSightStore = {
  get: (): RoadviewSight | null => current,
  set: (next: RoadviewSight | null) => {
    if (next === current) return;
    current = next;
    listeners.forEach((listener) => listener());
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
