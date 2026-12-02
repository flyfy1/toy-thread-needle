// Thread the Needle / 你眼神好: the numbers (spec section 3). Pure: no DOM, no location, so `node --test` loads it.
// All lengths are scene px at 390 x 844. The pass test and the clearance table are exact; the spring and the tremor
// constants are starting values to tune by hand.

/** the eye's centre; the thread crosses the needle at the plane x = E.x, moving right */
export const E = { x: 236, y: 250 } as const
/** the needle goes into the pincushion here */
export const CUSHION_Y = 628
/** the pinch point at the start of each needle */
export const START = { x: 120, y: 300 } as const
/** the loose end: 44 px long; its rest is P + (44, 6) */
export const END_LEN = 44
export const REST = { x: 44, y: 6 } as const
/** the eye slot is 7 wide; the flattened head is H + 12 tall and 17 wide; the shaft 9 wide, 5 at the cushion */
export const SLOT_W = 7
export const HEAD_W = 17
export const HEAD_PAD = 6
export const SHAFT_W = 9
export const SHAFT_W_LOW = 5
/** a frayed end counts this much wider */
export const FRAY_EXTRA = 6

export type ThreadKind = 'cotton' | 'wool' | 'silk'
export interface Round {
  kind: ThreadKind
  /** the thread's width, px */
  d: number
  /** the eye heights for needles 1 to 5 */
  H: readonly number[]
  /** the spring's natural frequency, rad/s (silk is slippery) */
  omega: number
}
export const ROUNDS: readonly Round[] = [
  { kind: 'cotton', d: 5, H: [36, 28, 22, 18, 14], omega: 14 },
  { kind: 'wool', d: 9, H: [40, 32, 26, 22, 18], omega: 14 },
  { kind: 'silk', d: 3, H: [26, 20, 16, 12, 9], omega: 10 },
]
export const DAMPING = 0.35
/** round 4 is round 1 again, every A times this, once */
export const SHAKIER = 1.15
/** "do not shake": A times this for 3 s */
export const NERVES = 1.2

/** round 1..4 (4 is round 1 again, shakier) to its table row */
export const roundOf = (round: number): Round => ROUNDS[(Math.max(1, round) - 1) % 3]

/** the tremor's amplitude (px) at pinch speed v (px/s, averaged over 120 ms) */
export const amp = (v: number) => Math.min(9, Math.max(1, 1 + 0.012 * v))

/** the tremor on the tip's y (px) at time t (s) */
export const tremor = (t: number, A: number, p1: number, p2: number) =>
  A * (0.6 * Math.sin(2 * Math.PI * 7 * t + p1) + 0.4 * Math.sin(2 * Math.PI * 11 * t + p2))

/** half the room left for aim: (H - d_eff) / 2, never below 0 */
export const halfClear = (H: number, d: number, frayed: boolean) => Math.max(0, (H - (d + (frayed ? FRAY_EXTRA : 0))) / 2)

export type Hit = 'pass' | 'rim' | 'shaft' | 'over'
/** the pass test, once, at the frame the tip's x crosses E.x from the left; ty is the tip's y there */
export function passTest(ty: number, H: number, d: number, frayed: boolean): Hit {
  const dy = Math.abs(ty - E.y)
  const dEff = d + (frayed ? FRAY_EXTRA : 0)
  if (dy <= (H - dEff) / 2) return 'pass'
  if (dy <= H / 2 + HEAD_PAD) return 'rim'
  return ty > E.y ? 'shaft' : 'over'
}

/** the tip's y where the segment a -> b crosses x = E.x from the left, or null if it does not */
export function crossing(ax: number, ay: number, bx: number, by: number): number | null {
  if (!(ax < E.x && bx >= E.x)) return null
  const u = (E.x - ax) / (bx - ax)
  return ay + (by - ay) * u
}

/** one damped spring step for the tip (semi-implicit Euler, substepped): pos and vel are mutated */
export function spring(pos: { x: number; y: number }, vel: { x: number; y: number }, rest: { x: number; y: number }, omega: number, dt: number, zeta = DAMPING) {
  const n = Math.max(1, Math.ceil(dt / 0.004))
  const h = dt / n
  for (let i = 0; i < n; i++) {
    vel.x += (omega * omega * (rest.x - pos.x) - 2 * zeta * omega * vel.x) * h
    vel.y += (omega * omega * (rest.y - pos.y) - 2 * zeta * omega * vel.y) * h
    pos.x += vel.x * h
    pos.y += vel.y * h
  }
}

/** the pinch's speed (px/s), averaged over the last 120 ms of movement */
export class Speed {
  private s: { t: number; d: number }[] = []
  reset() {
    this.s.length = 0
  }
  /** a move of d px at time t (ms) */
  add(t: number, d: number) {
    this.s.push({ t, d })
    this.trim(t)
  }
  private trim(t: number) {
    while (this.s.length && this.s[0].t < t - 120) this.s.shift()
  }
  v(t: number) {
    this.trim(t)
    let d = 0
    for (const x of this.s) d += x.d
    return d / 0.12
  }
}

/** a press and release within 200 ms and 8 px is a tap */
export const TAP_MS = 200
export const TAP_PX = 8
export const isTap = (ms: number, px: number) => ms <= TAP_MS && px <= TAP_PX
/** two taps within 300 ms and 20 px are a double tap (the twist) */
export const isDouble = (ms: number, px: number) => ms <= 300 && px <= 20

/** pull-through: a tick every 14 px, and after 140 px the rest runs by itself */
export const TICK_PX = 14
export const PULL_PX = 140
export const AUTO_S = 0.45
export const RISE_S = 0.35
export const SWEEP_S = 0.5
export const TWIST_S = 0.3
/** the threaded needle keeps this much tail */
export const TAIL = 60

/** the date windows (device date; ?date= overrides): 正月不动针线 6 to 10 Feb 2027; the red thread 5 to 12 Feb */
const ymd = (d: Date) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
export const isTaboo = (d: Date) => ymd(d) >= 20270206 && ymd(d) <= 20270210
export const isRed = (d: Date) => ymd(d) >= 20270205 && ymd(d) <= 20270212

/** a small seeded PRNG (mulberry32) */
export function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** the tremor phases from a seed */
export function phases(seed: number): [number, number] {
  const r = rng(seed * 7919 + 13)
  return [r() * Math.PI * 2, r() * Math.PI * 2]
}
