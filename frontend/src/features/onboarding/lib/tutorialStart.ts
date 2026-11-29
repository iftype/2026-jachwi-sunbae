/** 사용 가이드를 열 때 첫 화면 이동에 싣는 표시. 이 표시를 단 이동마다 튜토리얼을 처음부터 시작한다. */
export const TUTORIAL_START_STATE = { startTutorial: true } as const;

/** 주소 이동 상태(`location.state`)는 밖에서 들어온 값이라 모양을 확인해 읽는다. */
export const isTutorialStart = (state: unknown): boolean =>
  typeof state === 'object' && state !== null && 'startTutorial' in state && state.startTutorial === true;

/** 처음 온 사람에게 튜토리얼을 한 번 저절로 열었는지 저장하는 키. 서버에 상태가 없어 이 브라우저(앱 웹뷰)에만 남는다. */
export const TUTORIAL_AUTO_SEEN_KEY = 'jachwi.tutorial-auto-seen';

export const hasSeenAutoTutorial = (): boolean => {
  try {
    return localStorage.getItem(TUTORIAL_AUTO_SEEN_KEY) === 'true';
  } catch {
    // 저장소를 못 쓰면 매번 뜨지 않도록 본 것으로 친다.
    return true;
  }
};

export const markAutoTutorialSeen = () => {
  try {
    localStorage.setItem(TUTORIAL_AUTO_SEEN_KEY, 'true');
  } catch {
    // 저장소를 쓸 수 없으면 이번 화면에서만 다시 뜨지 않는다.
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** 캐시에 든 매물 목록(무한 목록)의 첫 쪽 매물 수. 캐시는 모양을 믿지 않고 확인해 읽는다. 없거나 모양이 다르면 `null`이다. */
export const countFirstPageProperties = (data: unknown): number | null => {
  if (!isRecord(data) || !Array.isArray(data.pages)) return null;
  const [first]: unknown[] = data.pages;
  return isRecord(first) && Array.isArray(first.content) ? first.content.length : null;
};
