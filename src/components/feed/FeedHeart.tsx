// The heart a double tap on a post's timelapse pops up (PostCard.tsx). FeedHeart.native.tsx is the iOS app's.
// Double tap, like Instagram: a red heart pops up right where you tapped, tilted a little, springs
// past full size and settles, then floats up, shrinks and fades away. Several taps, several hearts.
export type HeartAt = { id: number; x: number; y: number; tilt: number };
const HEART = 104;

// Runs in the browser's compositor (a CSS animation), not in JavaScript, so it stays smooth while
// the reaction saves and the post redraws: pops up past full size and settles (220 ms), holds,
// then floats up, shrinks and fades (about 0.8 s in all).
const HEART_CSS = `
@keyframes dormant-heart {
  0%   { opacity: 0; transform: rotate(var(--tilt)) scale(.2); }
  14%  { opacity: 1; transform: rotate(var(--tilt)) scale(1.18); }
  26%  { transform: rotate(var(--tilt)) scale(.94); }
  34%  { transform: rotate(var(--tilt)) scale(1); }
  62%  { opacity: 1; transform: translateY(0) rotate(var(--tilt)) scale(1); }
  100% { opacity: 0; transform: translateY(-140px) rotate(var(--tilt)) scale(.6); }
}`;

export function Heart({ at, onDone }: { at: HeartAt; onDone: () => void }) {
  return (
    <div
      aria-hidden
      onAnimationEnd={onDone}
      style={{
        position: 'absolute',
        left: at.x - HEART / 2,
        top: at.y - HEART / 2,
        width: HEART,
        height: HEART,
        pointerEvents: 'none',
        ...({ '--tilt': `${at.tilt}deg` } as object), // the CSS animation's tilt (not a React style)
        animation: 'dormant-heart 820ms cubic-bezier(.2,.8,.3,1) both',
        willChange: 'transform, opacity',
      }}
    >
      <style>{HEART_CSS}</style>
      <svg viewBox="0 0 24 24" width={HEART} height={HEART} style={{ overflow: 'visible', filter: 'drop-shadow(0 6px 16px rgba(0,0,0,0.3))' }}>
        <defs>
          <linearGradient id={`heart-${at.id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FF2E74" />
            <stop offset="100%" stopColor="#FF3B30" />
          </linearGradient>
        </defs>
        <path
          fill={`url(#heart-${at.id})`}
          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
        />
      </svg>
    </div>
  );
}
