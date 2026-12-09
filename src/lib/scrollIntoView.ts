// "Scroll down to this" in the iOS app, where there's no element.scrollIntoView: where the target
// sits inside the scroll view's content, then scroll there (block start: its top a little below the
// top; center: in the middle). The website keeps using scrollIntoView.
import type { ComponentRef } from 'react';
import type { ScrollView, View } from 'react-native';

type Scroll = ComponentRef<typeof ScrollView>;

export function scrollToChild(scroll: Scroll | null, target: ComponentRef<typeof View> | null, block: 'start' | 'center' = 'start', margin = 16) {
  const inner = scroll?.getInnerViewRef?.();
  if (!scroll || !target || !inner) return;
  target.measureLayout(inner as never, (_x, y, _w, height) => {
    if (block === 'start') return scroll.scrollTo({ y: Math.max(0, y - margin), animated: true });
    const native = scroll.getNativeScrollRef?.();
    if (!native) return scroll.scrollTo({ y: Math.max(0, y - margin), animated: true });
    native.measure((_a, _b, _c, viewport) => scroll.scrollTo({ y: Math.max(0, y - (viewport - height) / 2), animated: true }));
  }, () => {});
}
