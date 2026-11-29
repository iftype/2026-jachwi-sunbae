/**
 * 마지막 입력이 키보드였는지. 스크립트로 초점을 옮길 때 초점 테두리(`:focus-visible`)를 보일지 정한다.
 * iOS Safari는 터치로 연 시트나 창에서 스크립트가 버튼에 초점을 주면 그 버튼에도 키보드용 초점 테두리를 그린다.
 */
let lastInputWasKeyboard = false;

if (typeof document !== 'undefined') {
  document.addEventListener(
    'keydown',
    (event) => {
      if (!event.metaKey && !event.ctrlKey && !event.altKey) lastInputWasKeyboard = true;
    },
    true,
  );
  document.addEventListener(
    'pointerdown',
    () => {
      lastInputWasKeyboard = false;
    },
    true,
  );
}

/**
 * 시트, 창, 메뉴를 열거나 닫을 때 초점을 옮긴다. 터치나 마우스로 열었으면 초점은 옮기되 테두리는 그리지 않고,
 * 키보드로 열었을 때만 디자인의 초점 테두리를 보인다. `focusVisible`을 모르는 브라우저는 원래 동작대로 둔다.
 */
export const focusElement = (element: HTMLElement | null | undefined, options: { preventScroll?: boolean } = {}) => {
  element?.focus({ preventScroll: options.preventScroll, focusVisible: lastInputWasKeyboard });
};
