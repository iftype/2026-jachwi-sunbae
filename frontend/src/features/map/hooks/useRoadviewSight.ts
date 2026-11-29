import { useSyncExternalStore } from 'react';

import { roadviewSightStore } from '../lib/roadviewSightStore';

/** 지금 보이는 로드뷰의 시야. 없으면 null이다. */
const useRoadviewSight = () => useSyncExternalStore(roadviewSightStore.subscribe, roadviewSightStore.get, () => null);

export default useRoadviewSight;
