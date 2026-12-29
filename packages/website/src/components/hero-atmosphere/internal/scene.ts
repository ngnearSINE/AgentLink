// The Understory scene: botanical sprays framing the hero edges in three depths. Generated from a
// fixed seed, so every visit draws the same picture.
import { type Spray, type SprayOptions, spray } from "./foliage";
import { fmt, seededRandom, vec } from "./geometry";

import { type Anchor, type Layer, SPRAYS } from "./arrangement";

export type { Layer } from "./arrangement";

/** Where the cursor can push a spray: sample points along its leaves and their reach. */
export interface SprayHit {
  /** Sprays in a nearer layer win when several are under the cursor. */
  rank: number;
  /** Largest swing, in degrees, the spring settles back from. */
  maxSwing: number;
  /** How much of the cursor's turning rate the spray takes up. */
  gain: number;
  radius: number;
  /** Flat [x0, y0, x1, y1, ...] in spray coordinates. */
  points: number[];
}

/** Idle sway: amplitude in degrees, cycle and offset in seconds. */
export interface IdleSway {
  degrees: number;
  duration: number;
  delay: number;
  driftDuration: number;
}

export interface SceneSpray {
  layer: Layer;
  /** CSS `left` of the stem base within the hero. */
  left: string;
  top: number;
  sway: IdleSway;
  svg: string;
  /** Absent for the out-of-focus foreground, which never reacts. */
  hit: SprayHit | null;
}

export interface Scene {
  sprays: SceneSpray[];
}

/**
 * The clearing the foliage fades out around the headline: an ellipse centred across the hero,
 * `centerY` from its top. The view draws it as the foliage mask.
 */
export const CLEARING = { centerY: 325, radiusX: 560, radiusY: 350 } as const;

const SEED = 20260114;
const LIGHT = vec(-0.5, 0.85);

type LayerBase = Omit<SprayOptions, "angle" | "length">;
const BASE: Record<Layer, LayerBase> = {
  far: {
    curl: 0.3,
    leaves: 7,
    leafLength: 58,
    leafWidth: 0.24,
    shape: "ovate",
    gap: 3.6,
    light: LIGHT,
    detail: 0,
    silhouette: true,
    ground: false,
    branches: 0,
  },
  mid: {
    curl: 0.4,
    leaves: 8,
    leafLength: 92,
    leafWidth: 0.25,
    shape: "ovate",
    gap: 3.3,
    light: LIGHT,
    detail: 1,
    silhouette: false,
    ground: true,
    branches: 1,
  },
  near: {
    curl: 0.3,
    leaves: 5,
    leafLength: 250,
    leafWidth: 0.27,
    shape: "ovate",
    gap: 9,
    light: LIGHT,
    detail: 0,
    silhouette: true,
    ground: false,
    branches: 0,
  },
};

/** How strongly each layer answers the cursor. The out-of-focus foreground never does. */
const HIT: Record<Layer, Omit<SprayHit, "radius" | "points"> | null> = {
  far: { rank: 0, maxSwing: 1.6, gain: 0.18 },
  mid: { rank: 1, maxSwing: 2.6, gain: 0.25 },
  near: null,
};

/** The resting picture is quiet: a fraction of each spray's sway, slowed down. */
const IDLE = { sway: 0.3, slow: 1.4 } as const;

function cssLeft(anchor: Anchor, x: number): string {
  if (anchor === "left") {
    return `${x}px`;
  }
  if (anchor === "right") {
    return `calc(100% - ${x}px)`;
  }
  return `calc(50% + ${x}px)`;
}

function hitFor(layer: Layer, grown: Spray, options: SprayOptions): SprayHit | null {
  const base = HIT[layer];
  if (!base) {
    return null;
  }
  const points: number[] = [];
  for (const leaf of grown.leaves) {
    for (const k of [-0.55, 0, 0.55]) {
      points.push(
        Math.round(leaf.mid.x + (leaf.tip.x - leaf.mid.x) * k),
        Math.round(leaf.mid.y + (leaf.tip.y - leaf.mid.y) * k),
      );
    }
  }
  return { ...base, radius: Math.round(options.leafLength * options.leafWidth + 12), points };
}

export function understoryScene(): Scene {
  const random = seededRandom(SEED);
  const sprays = SPRAYS.map((spec): SceneSpray => {
    const options: SprayOptions = { ...BASE[spec.layer], ...spec.shape };
    const grown = spray(vec(0, 0), options, random);
    const duration = random.range(7.5, 12.5) * IDLE.slow;
    const delay = -random.range(0, 12);
    return {
      layer: spec.layer,
      left: cssLeft(spec.anchor, spec.x),
      top: spec.y,
      sway: {
        degrees: Number((spec.sway * IDLE.sway).toFixed(3)),
        duration: Number(fmt(duration)),
        delay: Number(fmt(delay)),
        driftDuration: Number(fmt(duration * 1.37)),
      },
      svg: grown.svg,
      hit: hitFor(spec.layer, grown, options),
    };
  });
  return { sprays };
}
