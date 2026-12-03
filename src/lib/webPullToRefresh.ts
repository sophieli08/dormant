export const REFRESH_DISTANCE = 64;

// Track touch gestures on the scroll element so normal scrolling and sideways swipes still work.
export function attachPullToRefresh(
  node: HTMLElement,
  canRefresh: () => boolean,
  onPull: (distance: number) => void,
  onRefresh: () => void,
) {
  let start: Touch | undefined;
  let topY: number | undefined;
  let vertical = false;
  let distance = 0;
  const previousOverscroll = node.style.overscrollBehaviorY;
  node.style.overscrollBehaviorY = 'contain';

  function reset() {
    start = undefined;
    topY = undefined;
    vertical = false;
    if (distance > 0) onPull(0);
    distance = 0;
  }

  function touchStart(event: TouchEvent) {
    reset();
    if (event.touches.length !== 1 || !canRefresh()) return;
    start = event.touches[0];
    if (node.scrollTop <= 1) topY = start.clientY;
  }

  function touchMove(event: TouchEvent) {
    if (!start) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch.identifier !== start.identifier || !canRefresh()) {
      reset();
      return;
    }
    if (!vertical) {
      const dx = Math.abs(touch.clientX - start.clientX);
      const dy = Math.abs(touch.clientY - start.clientY);
      if (Math.max(dx, dy) < 8) return;
      if (dx >= dy) {
        reset();
        return;
      }
      vertical = true;
    }
    if (node.scrollTop > 1) {
      topY = undefined;
    } else {
      topY = Math.min(topY ?? touch.clientY, touch.clientY);
    }
    const pull = topY === undefined ? 0 : touch.clientY - topY;
    if (pull > 0 && event.cancelable) event.preventDefault();
    if (pull !== distance) onPull(pull);
    distance = pull;
  }

  function touchEnd() {
    const ready = distance >= REFRESH_DISTANCE && canRefresh();
    reset();
    if (ready) onRefresh();
  }

  node.addEventListener('touchstart', touchStart, { passive: true });
  node.addEventListener('touchmove', touchMove, { passive: false });
  node.addEventListener('touchend', touchEnd);
  node.addEventListener('touchcancel', reset);
  return () => {
    node.removeEventListener('touchstart', touchStart);
    node.removeEventListener('touchmove', touchMove);
    node.removeEventListener('touchend', touchEnd);
    node.removeEventListener('touchcancel', reset);
    node.style.overscrollBehaviorY = previousOverscroll;
    reset();
  };
}
