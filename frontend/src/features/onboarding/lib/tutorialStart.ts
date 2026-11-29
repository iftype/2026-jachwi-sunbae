/** 사용 가이드를 열 때 첫 화면 이동에 싣는 표시. 이 표시를 단 이동마다 튜토리얼을 처음부터 시작한다. */
export const TUTORIAL_START_STATE = { startTutorial: true } as const;

/** 주소 이동 상태(`location.state`)는 밖에서 들어온 값이라 모양을 확인해 읽는다. */
export const isTutorialStart = (state: unknown): boolean =>
  typeof state === 'object' && state !== null && 'startTutorial' in state && state.startTutorial === true;
