// The sprout: dormant's signature. One plant that grows as you study, drawn the same way everywhere
// (Home's streak, the timer, the week's windowsill, topics, the leaderboard's planter, plans' pots,
// the tab bar, loading). Plain SVG, so the browser can animate it with CSS (keyframes in
// public/index.html: leaves unfurl, the plant sways, z's drift, a seed cracks open).
//
// A plant is drawn in a 40 × 100 box: the ground is the bottom edge, the stem rises from the middle.
// PlantG draws it into a bigger drawing (pots, planters); <Plant> is a stand-alone one.
import { useColors } from '@/constants/theme';
import type { ReactNode } from 'react';

export type TopTip = 'none' | 'hook' | 'bud' | 'bloom';
export type LeafShape = 'round' | 'fern' | 'succulent' | 'dandelion';

export type PlantSpec = {
  stem: number; // 0 → 1: how tall (of the box)
  leaves: number; // leaves along the stem (alternating sides)
  top: TopTip; // the tip: an unfurling hook, a bud, a flower
  shape?: LeafShape; // a topic's own kind of plant (default 'round')
  seed?: boolean; // just a seed in the ground (day 1, an empty day)
  dormant?: boolean; // curled over, asleep (missed a few days)
};

// ---------- what to draw for... ----------

/** Your streak: seed (day 1) → sprout (3) → leaves (7) → bud (14) → bloom (30). 0 days: asleep, or a seed if you've never studied. */
export function streakPlant(days: number, everStudied = true): PlantSpec {
  if (days <= 0) return everStudied ? { stem: 0.2, leaves: 1, top: 'none', dormant: true } : { stem: 0, leaves: 0, top: 'none', seed: true };
  if (days < 2) return { stem: 0, leaves: 0, top: 'none', seed: true };
  if (days < 7) return { stem: 0.1 + (days - 2) * 0.06, leaves: days >= 4 ? 1 : 0, top: 'hook' };
  if (days < 14) return { stem: 0.5 + (days - 7) * 0.02, leaves: days >= 10 ? 3 : 2, top: 'hook' };
  if (days < 30) return { stem: 0.72 + (days - 14) * 0.008, leaves: 4, top: 'bud' };
  return { stem: 1, leaves: 5, top: 'bloom' };
}

/** During a session: the stem rises as you study, a new leaf every 25 minutes, a bud at 2 h, a flower at 3 h. */
export function sessionPlant(minutes: number): PlantSpec {
  return {
    stem: Math.min(0.18 + (minutes / 180) * 0.82, 1),
    leaves: Math.min(Math.floor(minutes / 25), 8),
    top: minutes >= 180 ? 'bloom' : minutes >= 120 ? 'bud' : 'hook',
  };
}

/** One day on the windowsill (or one person in a planter / pot): taller for more hours, a leaf per half hour, the most blooms. */
export function hoursPlant(hours: number, max: number, isTop: boolean): PlantSpec {
  if (hours <= 0) return { stem: 0, leaves: 0, top: 'none', seed: true };
  const share = max > 0 ? hours / max : 0;
  return { stem: 0.22 + share * 0.78, leaves: Math.min(Math.round(hours * 2), 6), top: isTop ? 'bloom' : 'hook' };
}

/** Each topic grows its own kind of plant: the same topic always gets the same one. */
export function topicShape(topicId: string): LeafShape {
  const shapes: LeafShape[] = ['fern', 'succulent', 'round', 'dandelion'];
  let h = 0;
  for (let i = 0; i < topicId.length; i++) h = (h * 31 + topicId.charCodeAt(i)) >>> 0;
  return shapes[h % shapes.length];
}

// ---------- colors ----------

/** onDark: drawn on a dark green card (the leaderboard, a plan recap, the tab bar's sprout): light lines. */
export function useSproutColors(onDark = false) {
  const colors = useColors();
  return {
    ink: onDark ? '#F3EFE5' : colors.forest, // stem and outlines
    leaf: onDark ? 'rgba(243,239,229,0.22)' : colors.dark ? 'rgba(157,187,128,0.28)' : 'rgba(160,188,154,0.45)', // leaf fill
    bud: colors.sageLight,
    bloom: colors.flame, // the app's red (no orange)
    heart: '#F6E7C4', // the flower's middle
    seed: colors.dark ? '#3A3226' : '#E8DCC4',
    pot: '#8A6A4F', // clay
    potDark: colors.dark ? '#E8EDE6' : '#183C30', // the highlighted pot (today / the day you tapped)
    soil: '#5E4632',
    z: colors.sage,
  };
}
type SproutColors = ReturnType<typeof useSproutColors>;

// ---------- the drawing ----------

const W = 40;
const H = 100;
const MID = 20;

// a leaf pointing right from its base at (0, 0)
const LEAF = 'M0 0 C3 -4.6 8 -5.4 11.5 -3.8 C8.4 0.4 3.4 1.6 0 0 Z';
const RIB = 'M1 -0.4 Q5.5 -2.6 9.2 -3.1';

function stemLength(spec: PlantSpec) {
  return 14 + spec.stem * 78;
}

// The stem's path: a gentle S-curve so it looks grown, not ruled
function stemPath(len: number) {
  return `M${MID} ${H} C${MID - 1.2} ${H - len * 0.35} ${MID + 1.6} ${H - len * 0.68} ${MID} ${H - len}`;
}

type GProps = {
  spec: PlantSpec;
  c: SproutColors;
  still?: boolean; // don't grow in (leaves unfurl and the stem rises the first time they're drawn)
  sway?: boolean; // a slow sway, like a plant by a window
  leafFill?: string; // a topic's color for the leaves
};

/** A plant drawn into a 40 × 100 box (use a <g transform> to place and size it). */
export function PlantG({ spec, c, still = false, sway = false, leafFill }: GProps) {
  const fill = leafFill ?? c.leaf;
  if (spec.seed) return <SeedG c={c} />;
  if (spec.dormant) return <DormantG c={c} />;

  const len = stemLength(spec);
  const top = H - len;
  const shape = spec.shape ?? 'round';
  let body: ReactNode;

  if (shape === 'succulent') {
    // a rosette of fat leaves from the ground, no tall stem
    const n = Math.max(3, Math.min(spec.leaves + 3, 7));
    const leafLen = 14 + spec.stem * 16;
    body = (
      <g>
        {Array.from({ length: n }, (_, i) => {
          const a = (i - (n - 1) / 2) * (120 / Math.max(n - 1, 1)); // fanned out from straight up: -60° … 60°
          const l = leafLen * (1 - Math.abs(a) / 300); // the middle ones a little longer
          return (
            <path
              key={i}
              d={`M0 0 C${l * 0.25} -${l * 0.32} ${l * 0.78} -${l * 0.3} ${l} 0 C${l * 0.78} ${l * 0.3} ${l * 0.25} ${l * 0.32} 0 0 Z`}
              transform={`translate(${MID} ${H - 1}) rotate(${-90 + a})`}
              fill={fill}
              stroke={c.ink}
              strokeWidth={1.6}
              strokeLinejoin="round"
            />
          );
        })}
      </g>
    );
  } else if (shape === 'dandelion') {
    // two thin stalks curving apart, each with a seed head
    const h1 = len;
    const h2 = len * 0.82;
    body = (
      <g fill="none" stroke={c.ink} strokeWidth={1.6} strokeLinecap="round">
        <path d={`M${MID} ${H} C${MID} ${H - h1 * 0.5} ${MID - 4} ${H - h1 * 0.85} ${MID - 7} ${H - h1 + 4}`} />
        <path d={`M${MID} ${H} C${MID + 0.5} ${H - h2 * 0.5} ${MID + 4} ${H - h2 * 0.85} ${MID + 8} ${H - h2 + 4}`} />
        <circle cx={MID - 7} cy={H - h1 + 1} r={3.4} fill={fill} />
        <circle cx={MID + 8} cy={H - h2 + 1} r={3} fill={fill} />
      </g>
    );
  } else {
    // a stem with leaves: round leaves alternating sides, or fern leaflets in pairs
    const leaves = spec.leaves;
    body = (
      <g>
        <path d={stemPath(len)} fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round" />
        {shape === 'fern'
          ? Array.from({ length: Math.max(leaves * 2, 3) }, (_, i) => {
              const pairs = Math.max(leaves * 2, 3);
              const t = 0.22 + (i / Math.max(pairs - 1, 1)) * 0.7;
              const y = H - len * t;
              const l = 9 - t * 5; // shorter toward the top
              return (
                <g key={i} stroke={c.ink} strokeWidth={1.5} strokeLinecap="round">
                  <path d={`M${MID} ${y} L${MID + l} ${y - l * 0.55}`} />
                  <path d={`M${MID} ${y} L${MID - l} ${y - l * 0.55}`} />
                </g>
              );
            })
          : Array.from({ length: leaves }, (_, i) => {
              const t = leaves === 1 ? 0.55 : 0.28 + (i / (leaves - 1)) * 0.56;
              const y = H - len * t;
              const right = i % 2 === 0;
              const size = 1.4 - t * 0.45; // smaller toward the top
              return (
                <g key={i} transform={`translate(${MID + (right ? 0.6 : -0.6)} ${y}) scale(${right ? size : -size} ${size}) rotate(-28)`}>
                  {/* each leaf unfurls when it first appears (a new one during a session, or all of
                      them, one after another, when the plant is first drawn) */}
                  <g className={still ? undefined : 'sp-unfurl'} style={still ? undefined : { animationDelay: `${120 + i * 90}ms` }}>
                    <path d={LEAF} fill={fill} stroke={c.ink} strokeWidth={1.5} strokeLinejoin="round" />
                    <path d={RIB} fill="none" stroke={c.ink} strokeWidth={0.8} strokeLinecap="round" opacity={0.55} />
                  </g>
                </g>
              );
            })}
        <TipG tip={spec.top} x={MID} y={top} c={c} />
      </g>
    );
  }

  return (
    <g className={sway ? 'sp-sway' : undefined}>
      <g className={still ? undefined : 'sp-rise'}>{body}</g>
    </g>
  );
}

// the tip: a little unfurling hook, a closed bud, or a five-petal flower
function TipG({ tip, x, y, c }: { tip: TopTip; x: number; y: number; c: SproutColors }) {
  if (tip === 'hook') {
    return (
      <g fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round">
        <path d={`M${x} ${y} C${x} ${y - 3.2} ${x + 3.8} ${y - 4.6} ${x + 4.8} ${y - 1.8}`} />
      </g>
    );
  }
  if (tip === 'bud') {
    return (
      <g>
        <path d={`M${x - 3} ${y + 1} Q${x} ${y - 1.5} ${x + 3} ${y + 1}`} fill="none" stroke={c.ink} strokeWidth={1.4} strokeLinecap="round" />
        <ellipse cx={x} cy={y - 4.2} rx={3.2} ry={4.6} fill={c.bud} stroke={c.ink} strokeWidth={1.5} />
      </g>
    );
  }
  if (tip === 'bloom') {
    const cy = y - 5;
    return (
      <g>
        {Array.from({ length: 5 }, (_, i) => {
          const a = (i * 72 - 90) * (Math.PI / 180);
          return <circle key={i} cx={x + Math.cos(a) * 3.7} cy={cy + Math.sin(a) * 3.7} r={3.3} fill={c.bloom} />;
        })}
        <circle cx={x} cy={cy} r={2.1} fill={c.heart} />
      </g>
    );
  }
  return null;
}

// a seed resting in the ground (crack: split open, a shoot peeking out: the loading animation uses this)
export function SeedG({ c, crack = false }: { c: SproutColors; crack?: boolean }) {
  return (
    <g>
      <ellipse cx={MID} cy={H - 4} rx={6} ry={3.8} fill={c.seed} stroke={c.ink} strokeWidth={1.6} />
      {crack && <path d={`M${MID - 1.5} ${H - 7.5} L${MID + 0.5} ${H - 4.5} L${MID - 0.8} ${H - 2}`} fill="none" stroke={c.ink} strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" />}
    </g>
  );
}

// asleep: a short stem that rose a little, arched over and hangs its leaf toward the ground, with
// two z's drifting up (the sprout never dies: it sleeps until you study again)
function DormantG({ c }: { c: SproutColors }) {
  return (
    <g>
      <path d={`M${MID - 9} ${H - 0.8} Q${MID + 2} ${H - 2.6} ${MID + 13} ${H - 0.8}`} fill="none" stroke={c.ink} strokeWidth={1.4} strokeLinecap="round" opacity={0.35} />
      <path d={`M${MID} ${H - 1} C${MID - 0.5} ${H - 9} ${MID + 1} ${H - 15} ${MID + 6} ${H - 15.5} C${MID + 10.5} ${H - 16} ${MID + 12} ${H - 12} ${MID + 11} ${H - 8.5}`} fill="none" stroke={c.ink} strokeWidth={2.2} strokeLinecap="round" />
      <g transform={`translate(${MID + 11} ${H - 8.5}) rotate(115) scale(1.05)`}>
        <path d={LEAF} fill={c.leaf} stroke={c.ink} strokeWidth={1.5} strokeLinejoin="round" />
        <path d={RIB} fill="none" stroke={c.ink} strokeWidth={0.8} strokeLinecap="round" opacity={0.55} />
      </g>
      <g fill={c.z} fontFamily="Figtree_700Bold, sans-serif">
        <text className="sp-z" x={MID + 13} y={H - 22} fontSize={8}>z</text>
        <text className="sp-z sp-z2" x={MID + 18} y={H - 31} fontSize={10.5}>z</text>
      </g>
    </g>
  );
}

/** A clay pot (top-left corner at x, y; `w` wide). dark: highlighted; dashed: a day still to come. */
export function PotG({ x, y, w, c, dark = false, dashed = false }: { x: number; y: number; w: number; c: SproutColors; dark?: boolean; dashed?: boolean }) {
  const rim = w * 0.2;
  const body = w * 0.62;
  const inset = w * 0.12;
  if (dashed) {
    return (
      <g fill="none" stroke={c.ink} strokeOpacity={0.28} strokeWidth={1.2} strokeDasharray="3 2.5">
        <rect x={x} y={y} width={w} height={rim + body} rx={3} />
      </g>
    );
  }
  const color = dark ? c.potDark : c.pot;
  return (
    <g>
      <path d={`M${x + inset * 0.3} ${y + rim} L${x + w - inset * 0.3} ${y + rim} L${x + w - inset} ${y + rim + body} Q${x + w - inset} ${y + rim + body + 2} ${x + w - inset - 2} ${y + rim + body + 2} L${x + inset + 2} ${y + rim + body + 2} Q${x + inset} ${y + rim + body + 2} ${x + inset} ${y + rim + body} Z`} fill={color} />
      <rect x={x} y={y} width={w} height={rim} rx={2.2} fill={color} />
      <rect x={x} y={y + rim - 1.2} width={w} height={1.2} fill="#000" opacity={0.12} />
    </g>
  );
}

/**
 * A plant growing out of a clay pot: the stem's base disappears behind the rim (the plant is drawn
 * first, the pot over it). x, y: the pot's top-left; w: its width; scale: the plant's size.
 */
export function PottedG({ spec, x, y, w, scale, c, dark, dashed, still }: { spec: PlantSpec | null; x: number; y: number; w: number; scale: number; c: SproutColors; dark?: boolean; dashed?: boolean; still?: boolean }) {
  const sink = spec?.seed ? 3.5 : 5; // how far the plant goes down into the pot
  return (
    <g>
      {spec && !dashed && (
        <g transform={`translate(${x + w / 2 - MID * scale} ${y + sink - H * scale}) scale(${scale})`}>
          <PlantG spec={spec} c={c} still={still} />
        </g>
      )}
      <PotG x={x} y={y} w={w} c={c} dark={dark} dashed={dashed} />
    </g>
  );
}

// ---------- stand-alone plant ----------

type PlantProps = {
  spec: PlantSpec;
  height: number; // on screen (the width follows: 40 × 100)
  sway?: boolean;
  still?: boolean;
  leafFill?: string;
  onDark?: boolean; // on a dark green card: light lines
  label?: string; // for screen readers
};

/** One plant on its own, `height` tall. */
export function Plant({ spec, height, sway, still, leafFill, onDark, label }: PlantProps) {
  const c = useSproutColors(onDark);
  return (
    <svg width={(height * W) / H} height={height} viewBox={`0 0 ${W} ${H}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} style={{ overflow: 'visible', display: 'block' }}>
      <PlantG spec={spec} c={c} sway={sway} still={still} leafFill={leafFill} />
    </svg>
  );
}
