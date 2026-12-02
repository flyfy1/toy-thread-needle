// Thread the Needle / 你眼神好: a needle stands in a pincushion on Grandma's table. Pinch the thread and bring its
// loose end to the eye; the end shakes more the faster you move. Through: it is caught and runs after with a zip.
// Against the steel: the end frays (twist it). Fifteen needles in three rounds, each smaller. The numbers are model.ts;
// the table and the tin scene.ts; the needle, the thread, the cushion and the spool art.ts.
//
// Two canvases: the table (drawn once per resize, and when the tin's lid or the button changes) and the live layer,
// redrawn only while something moves. A `?shot=` still is the real state at a scripted moment.
import {
  AUTO_S, CUSHION_Y, E, END_LEN, HEAD_PAD, HEAD_W, NERVES, SLOT_W, PULL_PX, REST, RISE_S, SHAKIER, START, SWEEP_S, Speed, TAIL, TICK_PX, TWIST_S,
  type Hit, amp, crossing, isDouble, isRed, isTaboo, isTap, passTest, phases, roundOf, spring, tremor,
} from './model'
import { CROWN_Y, CUSHION, NEEDLE_LEN, PINS, type Pt, SPOOL_OUT, type Spr, bakeCushion, bakeNeedle, bakeNeedleShadow, cushionTop, drawPin, drawSpool, drawThread, put, quadPts, slotPath, threadLook } from './art'
import { sound } from './sound'
import { BUTTON, LID_LEAN, LID_ON, TIN, drawButton, drawLid, drawTable, drawTin } from './scene'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const SEED = Number.isFinite(Number(Q.get('seed'))) && Q.get('seed') !== null ? Number(Q.get('seed')) : Math.floor(Math.random() * 1e6)
const qint = (k: string, lo: number, hi: number) => {
  const v = Number(Q.get(k))
  return Number.isInteger(v) && v >= lo && v <= hi ? v : null
}
export const today = () => {
  const q = Q.get('date')
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return new Date(`${q}T12:00:00`)
  return new Date()
}
/** back-row slots for the threaded needles (x), and their scale (further away) */
const SLOTS = [188, 207, 265, 284, 246]
const BACK = 0.62
/** the tremor runs this long after the last move (ms), fading over its last 500 */
const IDLE_MS = 2000
/** the 「捻一捻」 pill (scene px) */
const PILL_W = 62
const PILL_H = 28

export interface PassInfo {
  round: number
  needle: number
  tries: number
  ms: number
  frayed: boolean
  /** within 2 s of the needle rising, first try */
  quick: boolean
}
export interface GameHooks {
  onReady(): void
  /** the first touch of the visit */
  onFirst?(): void
  /** any press (for the idle line) */
  onTouch?(): void
  onPass?(p: PassInfo): void
  /** the thread hit the rim: how many rims on this needle */
  onRim?(round: number, needle: number, rimsHere: number): void
  onShaft?(): void
  /** it went over the top: how many times this visit */
  onOver?(n: number): void
  onTick?(): void
  /** the rest ran through by itself */
  onZip?(): void
  onTwist?(how: 0 | 1): void
  /** the needle hopped to the back row and the next one is rising */
  onNext?(round: number, needle: number): void
  /** a round is done (all five threaded) */
  onRoundDone?(round: number, ms: number, rims: number): void
  /** 8 s near the eye without crossing */
  onNerves?(): void
  onTap?(what: 'tin' | 'cushion' | 'button' | 'lid'): void
  /** the lid came off in the taboo window */
  onOpened?(): void
}
export interface GameApi {
  snapshot(): HTMLCanvasElement
  /** the button Grandma wants sewn on, on the table from line 7 */
  showButton(): void
  /** portal anchors, CSS px */
  tinAt(): readonly [number, number]
  cushionAt(): readonly [number, number]
  dispose(): void
}

interface Layout {
  W: number
  H: number
  k: number
  dpr: number
  /** scene px from the screen's left / top edge to the scene's x = 0 / y = 0 */
  ox: number
  oy: number
  RW: number
  RH: number
}
/** on a phone the scene is drawn 10 % larger about the cushion's foot (the lead's gate: the eye and the thread end
 *  read bigger at 1x), so the cushion and the Share / More pills stay where they were */
export const ZOOM = 1.1
const ANCHOR = { x: 195, y: 742 }
export function layoutFor(W: number, H: number): Layout {
  const dpr = Math.min(window.devicePixelRatio || 1, SHOT ? 8 : 2)
  // scaled by height (capped at 1.6) and centred; never so wide that the spool or the cushion leave a phone
  const k0 = Math.min(H / 844, 1.6, W / 372)
  const ox0 = (W / k0 - 390) / 2 + (SHOT === 'og' ? (W / k0) * 0.18 : 0)
  const z = W / k0 > 520 ? 1 : ZOOM
  const k = k0 * z
  // the anchor keeps its screen position
  const ax = (ANCHOR.x + ox0) * k0
  const ay = ANCHOR.y * k0
  const ox = ax / k - ANCHOR.x
  const oy = ay / k - ANCHOR.y
  return { W, H, k, dpr, ox, oy, RW: W / k, RH: H / k }
}
/** a scene point on screen (CSS px), for the interface laid over the scene */
export function sceneToScreen(x: number, y: number): [number, number] {
  const L = layoutFor(innerWidth, innerHeight)
  return [(x + L.ox) * L.k, (y + L.oy) * L.k]
}

type Mode = 'aim' | 'caught' | 'auto' | 'taboo'
interface Parked {
  H: number
  slot: number
  kind: ReturnType<typeof roundOf>['kind']
  /** hopping in: start time (ms), or -1 when settled */
  at: number
}

const ease = (t: number) => t * t * (3 - 2 * t)
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

/** `twistLabel` is the 「捻一捻」 pill's text in the visitor's language */
export function startGame(host: HTMLElement, hooks: GameHooks, twistLabel = '捻一捻'): GameApi {
  const mkCanvas = (alpha = true) => {
    const c = document.createElement('canvas')
    c.style.position = 'fixed'
    c.style.left = '0'
    c.style.top = '0'
    host.appendChild(c)
    return { c, g: c.getContext('2d', { alpha })! }
  }
  const base = mkCanvas(false)
  const live = mkCanvas()
  live.c.style.touchAction = 'none'
  let L = layoutFor(innerWidth, innerHeight)

  const date = today()
  const red = isRed(date)
  const [ph1, ph2] = phases(SEED)
  // ---------------------------------------------------------------- state
  let round = qint('round', 1, 3) ?? 1
  let needle = (qint('needle', 1, 5) ?? 1) - 1
  let shakier = false
  let shookOnce = false
  /** the round for GA and the lines: 1 to 3, and 4 for the shakier round 1 */
  const gaRound = () => (shakier ? 4 : round)
  let frayed = false
  let mode: Mode = isTaboo(date) && SHOT !== 'eye' ? 'taboo' : 'aim'
  const P: Pt = { x: START.x, y: START.y }
  const tip = { x: P.x + REST.x, y: P.y + REST.y }
  const vel = { x: 0, y: 0 }
  /** the drawn tip (spring plus tremor) last frame */
  let shown = { x: tip.x, y: tip.y }
  let tremY = 0
  const speed = new Speed()
  let now = performance.now()
  let lastMove = -1e9
  let blocked = false
  let tries = 0
  let rimsHere = 0
  let rimsRound = 0
  let overs = 0
  let nearMs = 0
  let nervesDone = false
  let nervesUntil = 0
  let lean: number | null = null
  let twistAt: number | null = null
  let riseAt: number | null = null
  let risenAt = 0
  let roundAt = 0
  let pull = 0
  let pullX0 = 0
  let ticks = 0
  let caughtAt = 0
  let autoAt: number | null = null
  let autoFrom = 0
  let spoolTurn = 0
  let glide: { from: Pt; at: number } | null = null
  let sweepAt: number | null = null
  let lidAt: number | null = null
  let parked: Parked[] = []
  let sweeping: Parked[] = []
  let pill: Pt | null = null
  let pinBob: number | null = null
  let buttonShown = false
  let held = false
  let homeOnLift = false
  let pointerType = ''
  let downAt = 0
  let downX = 0
  let downY = 0
  let lastX = 0
  let lastY = 0
  let moved = 0
  let P0 = { x: P.x, y: P.y }
  let lastTap: { at: number; x: number; y: number } | null = null
  let first = true
  let snapNext = 0
  let lastSnap: HTMLCanvasElement | null = null
  let freeze = !!SHOT
  const frameMs: number[] = []

  const R = () => roundOf(round)
  const Hnow = () => R().H[needle]
  const look = () => threadLook(R().kind, red && R().kind === 'cotton')

  // ---------------------------------------------------------------- sprites
  let S = 1
  const needleCache = new Map<number, Spr>()
  const shadowCache = new Map<number, Spr>()
  let cushion: Spr
  const needleSpr = (H: number) => {
    let s = needleCache.get(H)
    if (!s) needleCache.set(H, (s = bakeNeedle(S, H)))
    return s
  }
  const shadowSpr = (H: number) => {
    let s = shadowCache.get(H)
    if (!s) shadowCache.set(H, (s = bakeNeedleShadow(S, H)))
    return s
  }
  function bake() {
    S = L.dpr * L.k
    needleCache.clear()
    shadowCache.clear()
    cushion = bakeCushion(S)
  }
  function setT(g: CanvasRenderingContext2D) {
    const s = L.dpr * L.k
    g.setTransform(s, 0, 0, s, L.ox * s, L.oy * s)
  }
  function drawBase() {
    const g = base.g
    setT(g)
    drawTable(g, -L.ox, L.RW - L.ox, L.RH - L.oy, -L.oy)
    if (buttonShown) drawButton(g)
    drawTin(g, lidAt !== null ? 'none' : mode === 'taboo' ? 'on' : 'lean')
  }
  function resize() {
    L = layoutFor(innerWidth, innerHeight)
    for (const c of [base.c, live.c]) {
      c.width = Math.round(L.W * L.dpr)
      c.height = Math.round(L.H * L.dpr)
      c.style.width = `${L.W}px`
      c.style.height = `${L.H}px`
    }
    bake()
    drawBase()
    draw()
  }

  // ---------------------------------------------------------------- the thread's shape
  /** the slack from the spool to a point, sagging up to 30 px */
  function slack(pts: Pt[], to: Pt) {
    const a = SPOOL_OUT
    const chord = Math.hypot(to.x - a.x, to.y - a.y)
    const sag = Math.min(30, chord * 0.3)
    pts.push({ x: a.x, y: a.y })
    quadPts(pts, a, { x: (a.x + to.x) / 2, y: (a.y + to.y) / 2 + sag * 2 }, to)
  }
  /** the whole thread while aiming: spool, pinch, loose end */
  function aimPath(): Pt[] {
    const pts: Pt[] = []
    slack(pts, P)
    const T = shown
    const dx = T.x - P.x
    const dy = T.y - P.y
    const len = Math.hypot(dx, dy) || 1
    // squeezed shorter than 44 (pressed on the steel): it bows up
    const squeeze = Math.max(0, END_LEN - len)
    const bow = Math.min(18, squeeze * 0.9)
    // the end leaves the pinch between the slack's direction and straight right (the fingers turn it)
    const a = pts[pts.length - 2]
    const sl = Math.hypot(P.x - a.x, P.y - a.y) || 1
    let ux = (P.x - a.x) / sl + 1.6
    let uy = (P.y - a.y) / sl + 0.1
    const ul = Math.hypot(ux, uy) || 1
    ux /= ul
    uy /= ul
    const c = { x: P.x + ux * 22 + (dy / len) * bow, y: P.y + uy * 22 - (dx / len) * bow }
    quadPts(pts, P, c, T)
    return pts
  }
  /** through the eye: the spool side into the slot, the end out the other side, `l` px of it */
  function throughPath(l: number): Pt[] {
    const pts: Pt[] = []
    const into = { x: E.x - 24, y: E.y + 4 }
    slack(pts, into)
    quadPts(pts, into, { x: E.x - 10, y: E.y }, { x: E.x, y: E.y })
    // out of the eye: straight on, then drooping as it gets longer
    const droop = Math.min(0.9, l / 160)
    quadPts(pts, E, { x: E.x + l * 0.55, y: E.y + 1 }, { x: E.x + l * (1 - droop * 0.35), y: E.y + l * droop * 0.55 })
    return pts
  }

  // ---------------------------------------------------------------- drawing
  function drawNeedleAt(g: CanvasRenderingContext2D, H: number, x: number, baseY: number, scale: number, rot: number, withShadow: boolean) {
    const spr = needleSpr(H)
    g.save()
    g.translate(x, baseY)
    g.rotate(rot)
    g.scale(scale, scale)
    if (withShadow) put(g, shadowSpr(H), 10, -NEEDLE_LEN)
    put(g, spr, 0, -NEEDLE_LEN)
    g.restore()
  }
  /** a parked needle's tail: through the eye, a short end on the left, 60 px hanging on the right */
  function drawTail(g: CanvasRenderingContext2D, kind: Parked['kind'], x: number, eyeY: number, scale: number) {
    const lk = threadLook(kind, red && kind === 'cotton')
    const d = roundOf(kind === 'cotton' ? 1 : kind === 'wool' ? 2 : 3).d
    g.save()
    g.translate(x, eyeY)
    g.scale(scale, scale)
    const pts: Pt[] = [{ x: -16, y: 14 }]
    quadPts(pts, { x: -16, y: 14 }, { x: -8, y: 0 }, { x: 0, y: 0 })
    quadPts(pts, { x: 0, y: 0 }, { x: 14, y: 0 }, { x: 18, y: 22 })
    quadPts(pts, { x: 18, y: 22 }, { x: 21, y: 38 }, { x: 15, y: TAIL - 6 })
    drawThread(g, pts, d, lk, false, 3 + slotSeed(x), true)
    g.restore()
  }
  const slotSeed = (x: number) => Math.round(x)

  function drawParked(g: CanvasRenderingContext2D, p: Parked, u: number, sweepU: number) {
    const sx = SLOTS[p.slot]
    const by = cushionTop(sx) + 16
    // the hop: from the stand to the slot, shrinking into the back row, in an arc
    const v = REDUCED ? (u < 1 ? 0 : 1) : ease(u)
    let x = CUSHION.x + (sx - CUSHION.x) * v
    let y = CUSHION_Y + (by - CUSHION_Y) * v - (REDUCED ? 0 : Math.sin(Math.PI * u) * 46)
    let sc = 1 + (BACK - 1) * v
    let a = 1
    if (sweepU > 0) {
      const w = ease(sweepU)
      x += (TIN.x + 20 - x) * w
      y += (TIN.y + 40 - y) * w
      sc *= 1 - 0.4 * w
      a = 1 - Math.max(0, sweepU - 0.6) / 0.4
    }
    g.save()
    g.globalAlpha = a
    drawNeedleAt(g, p.H, x, y, sc, 0, false)
    drawTail(g, p.kind, x, y - NEEDLE_LEN * sc, sc)
    g.restore()
  }

  function draw() {
    const g = live.g
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, live.c.width, live.c.height)
    setT(g)
    const H = Hnow()
    const standing = mode !== 'taboo'
    // the risen needle's height: rising from the cushion, or settled
    const riseU = riseAt === null ? 1 : clamp((now - riseAt) / 1000 / RISE_S, 0, 1)
    const rot = lean === null ? 0 : (2 * Math.PI) / 180 * Math.sin(Math.PI * clamp((now - lean) / 200, 0, 1))
    // the back row, behind the cushion
    const sw = sweepAt === null ? 0 : clamp((now - sweepAt) / 1000 / SWEEP_S, 0, 1)
    for (const p of sweeping) drawParked(g, p, 1, sw)
    for (const p of parked) if (p.at < 0) drawParked(g, p, 1, 0)
    // the standing needle's shadow falls on the table to the right
    if (standing && riseU >= 1) {
      g.save()
      g.translate(E.x, CUSHION_Y)
      g.rotate(rot)
      put(g, shadowSpr(H), 10, -NEEDLE_LEN)
      g.restore()
    }
    put(g, cushion, CUSHION.x, CUSHION.y)
    const bob = pinBob === null ? 0 : Math.sin(((now - pinBob) / 1000) * 30) * 0.12 * Math.max(0, 1 - (now - pinBob) / 500)
    PINS.forEach((p, i) => drawPin(g, p, bob * (i === 1 ? -1 : 1)))
    // the standing needle, rising out of the cushion
    if (standing) {
      g.save()
      if (riseU < 1) {
        g.beginPath()
        g.rect(-L.ox, -L.oy - 10, L.RW, CROWN_Y + 4 + 10 + L.oy)
        g.clip()
      }
      const drop = REDUCED ? 0 : (1 - ease(riseU)) * NEEDLE_LEN
      g.globalAlpha = REDUCED ? riseU : 1
      drawNeedleAt(g, H, E.x, CUSHION_Y + drop, 1, rot, false)
      g.restore()
    }
    // a needle hopping to the back row (in front of the cushion while it flies)
    for (const p of parked) if (p.at >= 0) drawParked(g, p, clamp((now - p.at) / 1000 / RISE_S, 0, 1), 0)
    // the spool and the thread
    const lk = look()
    drawSpool(g, lk, spoolTurn)
    const d = R().d
    const seed = SEED * 13 + round * 7 + needle
    if (mode === 'caught' || mode === 'auto') {
      let l = 9 + pull
      if (mode === 'auto' && autoAt !== null) l = 9 + autoFrom + (PULL_PX + 70 - autoFrom) * ease(clamp((now - autoAt) / 1000 / AUTO_S, 0, 1))
      const pts = throughPath(l)
      drawThread(g, pts, d, lk, frayed, seed, true, spoolTurn * 3)
      // inside the eye the thread is in the steel's shade, darkest against the far (right) wall
      g.save()
      g.translate(E.x, E.y)
      slotPath(g, H)
      g.clip()
      const sg = g.createLinearGradient(-SLOT_W / 2, 0, SLOT_W / 2, 0)
      sg.addColorStop(0, 'rgba(20,14,8,0.08)')
      sg.addColorStop(1, 'rgba(20,14,8,0.45)')
      g.fillStyle = sg
      g.fillRect(-SLOT_W / 2, -d, SLOT_W, d * 2)
      g.restore()
      // over the left rim, under the right: the head's right half again, over the thread, for its first 9 px
      g.save()
      g.beginPath()
      g.rect(E.x, E.y - H / 2 - HEAD_PAD - 2, HEAD_W / 2 + 1, H + HEAD_PAD * 2 + 4)
      g.clip()
      drawNeedleAt(g, H, E.x, CUSHION_Y, 1, rot, false)
      g.restore()
      // and where it comes out from behind the head, the head's shadow on it
      const ex = E.x + HEAD_W / 2
      const og = g.createLinearGradient(ex, 0, ex + 6, 0)
      og.addColorStop(0, 'rgba(20,14,8,0.5)')
      og.addColorStop(1, 'rgba(20,14,8,0)')
      g.fillStyle = og
      g.fillRect(ex, E.y - d / 2 - 1, 6, d + 3)
    } else {
      const pts = aimPath()
      const tw = twistAt === null ? 0 : clamp((now - twistAt) / 1000 / TWIST_S, 0, 1)
      // while it spins the marks run along it; the frayed hairs close up at the end of the spin
      drawThread(g, pts, d, lk, frayed && tw < 0.7, seed, true, tw * 4)
    }
    // the pill beside a frayed end
    if (pill && frayed && mode === 'aim') drawPill(g, pill)
    // the lid sliding off (the taboo window, once)
    if (lidAt !== null) {
      const u = ease(clamp((now - lidAt) / 300, 0, 1))
      const m = (a: number, b: number) => a + (b - a) * u
      drawLid(g, m(LID_ON.x, LID_LEAN.x), m(LID_ON.y, LID_LEAN.y), m(LID_ON.rx, LID_LEAN.rx), m(LID_ON.ry, LID_LEAN.ry), m(LID_ON.a, LID_LEAN.a), u < 0.5)
    }
  }

  const pillText = twistLabel
  function drawPill(g: CanvasRenderingContext2D, at: Pt) {
    const x = at.x - PILL_W / 2
    const y = at.y - PILL_H / 2
    g.save()
    g.shadowColor = 'rgba(0,0,0,0.4)'
    g.shadowBlur = 8 * S
    g.shadowOffsetY = 2 * S
    g.fillStyle = '#FFF8EA'
    g.beginPath()
    g.roundRect(x, y, PILL_W, PILL_H, PILL_H / 2)
    g.fill()
    g.restore()
    g.fillStyle = '#3A2A1C'
    g.font = '600 14px ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Noto Sans SC", sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(pillText, at.x, at.y + 0.5, PILL_W - 10)
  }
  /** the pill goes 24 px above the tip, kept left of the needle's head so it never covers the eye */
  function placePill() {
    const H = Hnow()
    let x = shown.x
    let y = shown.y - 24 - PILL_H / 2
    const headTop = E.y - H / 2 - HEAD_PAD
    if (x + PILL_W / 2 > E.x - HEAD_W / 2 - 6 && y + PILL_H / 2 > headTop - 6) x = E.x - HEAD_W / 2 - 6 - PILL_W / 2
    x = clamp(x, -L.ox + PILL_W / 2 + 6, L.RW - L.ox - PILL_W / 2 - 6)
    y = clamp(y, PILL_H / 2 + 60 - L.oy, 760)
    pill = { x, y }
  }

  // ---------------------------------------------------------------- the loop: only while something moves
  let raf = 0
  let prevT = 0
  const animating = () =>
    lean !== null || twistAt !== null || riseAt !== null || autoAt !== null || glide !== null || sweepAt !== null || lidAt !== null || pinBob !== null || parked.some((p) => p.at >= 0)
  const settled = () => Math.abs(vel.x) + Math.abs(vel.y) < 0.4 && Math.abs(tip.x - (P.x + REST.x)) + Math.abs(tip.y - (P.y + REST.y)) < 0.3
  const busy = () => held || now - lastMove < IDLE_MS || !settled() || animating() || mode === 'caught'
  const tick = (t: number) => {
    raf = 0
    const dt = clamp((t - (prevT || t)) / 1000, 0, 0.05)
    prevT = t
    now = t
    const t0 = performance.now()
    step(dt)
    draw()
    if (snapNext && now >= snapNext) {
      snapNext = 0
      lastSnap = crop()
    }
    frameMs.push(performance.now() - t0)
    if (frameMs.length > 600) frameMs.shift()
    if (busy() && !freeze) raf = requestAnimationFrame(tick)
    else prevT = 0
  }
  const wake = () => {
    if (!raf && !freeze) raf = requestAnimationFrame(tick)
  }

  function step(dt: number) {
    // timers
    if (lean !== null && now - lean > 200) lean = null
    if (twistAt !== null && now - twistAt > TWIST_S * 1000) {
      twistAt = null
      frayed = false
      pill = null
    }
    if (pinBob !== null && now - pinBob > 500) pinBob = null
    if (lidAt !== null && now - lidAt > 300) {
      lidAt = null
      rise()
      drawBase()
      hooks.onOpened?.()
    }
    for (const p of parked)
      if (p.at >= 0 && now - p.at > RISE_S * 1000) {
        p.at = -1
        sound.thud()
      }
    if (riseAt !== null && now - riseAt > RISE_S * 1000) {
      riseAt = null
      risenAt = now
    }
    if (sweepAt !== null && now - sweepAt > SWEEP_S * 1000) {
      sweepAt = null
      sweeping = []
    }
    if (glide) {
      const u = clamp((now - glide.at) / 1000 / RISE_S, 0, 1)
      if (held) glide = null
      else {
        P.x = glide.from.x + (START.x - glide.from.x) * ease(u)
        P.y = glide.from.y + (START.y - glide.from.y) * ease(u)
        if (u >= 1) glide = null
      }
    }
    // the pull-through
    if (mode === 'caught') {
      if (held) {
        const p = clamp(P.x - pullX0, 0, PULL_PX)
        if (p > pull) {
          while (ticks < Math.floor(p / TICK_PX)) {
            ticks++
            sound.tick()
            hooks.onTick?.()
          }
          pull = p
        }
        if (pull >= PULL_PX) startAuto()
      } else if (now - caughtAt > 120) startAuto()
    }
    if (mode === 'auto' && autoAt !== null) {
      spoolTurn += dt * 3.2
      if (now - autoAt > AUTO_S * 1000) {
        autoAt = null
        next()
      }
    }
    if (mode !== 'aim' && mode !== 'taboo') return
    // the tip follows its rest through the spring; the tremor rides on its y
    const omega = R().omega
    const rest = { x: P.x + REST.x, y: P.y + REST.y }
    spring(tip, vel, rest, omega, dt)
    const H = Hnow()
    // pressed against the steel after a rim: it cannot cross while it is level with the head
    if (blocked) {
      if (tip.x < E.x - 12 || Math.abs(shown.y - E.y) > H / 2 + HEAD_PAD + 2) blocked = false
      else if (tip.x > E.x - 1) {
        tip.x = E.x - 1
        vel.x = Math.min(0, vel.x)
      }
    }
    const idle = now - lastMove
    const fade = held ? 1 : clamp((IDLE_MS - idle) / 500, 0, 1)
    const A = amp(speed.v(now)) * (shakier ? SHAKIER : 1) * (now < nervesUntil ? NERVES : 1)
    // the tremor is the mechanic: unchanged under reduced motion
    tremY = tremor(now / 1000, A, ph1, ph2) * fade
    const to = { x: tip.x, y: tip.y + tremY }
    // the pass test, once, as the tip crosses the plane from the left
    const canTest = mode === 'aim' && riseAt === null && !blocked
    const cy = canTest ? crossing(shown.x, shown.y, to.x, to.y) : null
    if (cy !== null) {
      tries++
      nearMs = 0
      const hit = passTest(cy, H, R().d, frayed)
      onHit(hit)
      if (hit === 'rim') {
        to.x = tip.x
        to.y = tip.y + tremY
      }
    }
    shown = to
    // "do not shake": 8 s within 40 px of the eye without crossing
    if (mode === 'aim' && !nervesDone && Math.hypot(shown.x - E.x, shown.y - E.y) < 40) {
      nearMs += dt * 1000
      if (nearMs > 8000) {
        nervesDone = true
        nervesUntil = now + 3000
        hooks.onNerves?.()
      }
    }
    if (frayed && mode === 'aim' && (!pill || Math.hypot(pill.x - shown.x, pill.y - shown.y) > 90)) placePill()
  }

  function onHit(hit: Hit) {
    if (hit === 'pass') {
      mode = 'caught'
      caughtAt = now
      pull = 0
      ticks = 0
      pullX0 = P.x
      pill = null
      const quick = tries === 1 && now - risenAt < 2000
      hooks.onPass?.({ round: gaRound(), needle: needle + 1, tries, ms: Math.round(now - risenAt), frayed, quick })
      snapNext = now + 200
      sound.pass()
      return
    }
    if (hit === 'rim') {
      // the tip stops at x 235 and buckles back 10 px; the needle rings and leans
      rimsHere++
      rimsRound++
      tip.x = E.x - 11
      vel.x = -40
      blocked = true
      lean = now
      frayed = true
      placePill()
      sound.rim()
      hooks.onRim?.(gaRound(), needle + 1, rimsHere)
      return
    }
    if (hit === 'shaft') {
      sound.shaft()
      hooks.onShaft?.()
    }
    else hooks.onOver?.(++overs)
  }

  function startAuto() {
    if (mode !== 'caught') return
    mode = 'auto'
    autoAt = now
    autoFrom = pull
    sound.zip()
    hooks.onZip?.()
  }

  /** the threaded needle hops to the back row; the next one rises */
  function next() {
    const H = Hnow()
    const slot = parked.length
    parked.push({ H, slot, kind: R().kind, at: now })
    needle++
    frayed = false
    pill = null
    tries = 0
    rimsHere = 0
    nearMs = 0
    nervesDone = false
    if (needle >= 5) {
      hooks.onRoundDone?.(gaRound(), Math.round(now - roundAt), rimsRound)
      rimsRound = 0
      roundAt = now
      // swept into the tin, and the next round
      window.setTimeout(() => {
        sweeping = parked
        parked = []
        sweepAt = performance.now()
        wake()
      }, RISE_S * 1000 + 150)
      // after round 3, round 1 again with every A times 1.15 (round 4), once; then on as normal
      if (round === 3) {
        round = 1
        shakier = !shookOnce
        shookOnce = true
      } else {
        shakier = false
        round++
      }
      needle = 0
    }
    mode = 'aim'
    rise()
    hooks.onNext?.(gaRound(), needle + 1)
  }
  function rise() {
    mode = 'aim'
    riseAt = now
    if (!held) glide = { from: { x: P.x, y: P.y }, at: now }
    // still held (the pull-through ran out under the finger): the pinch goes home when it lifts, if it is past the eye
    homeOnLift = held
    // a new end from the spool, at rest
    const to = held ? P : START
    tip.x = to.x + REST.x
    tip.y = to.y + REST.y
    vel.x = vel.y = 0
    shown = { x: tip.x, y: tip.y }
    blocked = false
    wake()
  }

  // ---------------------------------------------------------------- input
  const toScene = (e: PointerEvent) => [e.clientX / L.k - L.ox, e.clientY / L.k - L.oy] as const
  const toScreen = (x: number, y: number) => [(x + L.ox) * L.k, (y + L.oy) * L.k] as const
  const clampP = () => {
    P.x = clamp(P.x, -L.ox + 4, L.RW - L.ox - 4)
    P.y = clamp(P.y, -L.oy + 4, L.RH - L.oy - 4)
  }
  const moveTo = (x: number, y: number) => {
    const d = Math.hypot(x - P.x, y - P.y)
    P.x = x
    P.y = y
    clampP()
    if (d > 0) {
      speed.add(now, d)
      lastMove = now
    }
  }
  const onDown = (e: PointerEvent) => {
    if (e.button > 0) return
    now = performance.now()
    if (first) {
      first = false
      hooks.onFirst?.()
    }
    sound.unlock()
    hooks.onTouch?.()
    live.c.setPointerCapture?.(e.pointerId)
    held = true
    pointerType = e.pointerType
    const [x, y] = toScene(e)
    downAt = now
    downX = lastX = x
    downY = lastY = y
    moved = 0
    speed.reset()
    glide = null
    P0 = { x: P.x, y: P.y }
    // a mouse is absolute: the pinch is the cursor
    if (pointerType === 'mouse') moveTo(x, y)
    lastMove = now
    wake()
  }
  const onMove = (e: PointerEvent) => {
    now = performance.now()
    const [x, y] = toScene(e)
    if (e.pointerType === 'mouse') {
      if (held) moved = Math.max(moved, Math.hypot(x - downX, y - downY))
      if (!glide || held) moveTo(x, y)
      wake()
      return
    }
    if (!held) return
    // touch is relative, like a trackpad: the finger can rest anywhere and never covers the eye
    moved = Math.max(moved, Math.hypot(x - downX, y - downY))
    const dx = x - lastX
    const dy = y - lastY
    lastX = x
    lastY = y
    moveTo(P.x + dx, P.y + dy)
    wake()
  }
  const onUp = (e: PointerEvent) => {
    if (!held) return
    now = performance.now()
    held = false
    const [x, y] = toScene(e)
    if (isTap(now - downAt, moved)) {
      // a tap never moves the pinch
      if (pointerType !== 'mouse') {
        P.x = P0.x
        P.y = P0.y
      }
      tap(x, y)
    }
    if (homeOnLift) {
      homeOnLift = false
      if (mode === 'aim' && P.x + REST.x > E.x && pointerType !== 'mouse') glide = { from: { x: P.x, y: P.y }, at: now }
    }
    wake()
  }
  function propAt(x: number, y: number): 'pill' | 'tin' | 'cushion' | 'button' | 'lid' | null {
    if (pill && frayed && mode === 'aim' && Math.abs(x - pill.x) < PILL_W / 2 + 8 && Math.abs(y - pill.y) < PILL_H / 2 + 8) return 'pill'
    if (mode === 'taboo' && lidAt === null && ((x - LID_ON.x) / LID_ON.rx) ** 2 + ((y - LID_ON.y) / LID_ON.ry) ** 2 < 1.2) return 'lid'
    if (buttonShown && Math.hypot(x - BUTTON.x, y - BUTTON.y) < BUTTON.r + 10) return 'button'
    if (((x - TIN.x) / TIN.rx) ** 2 + ((y - TIN.y - 20) / (TIN.ry + 30)) ** 2 < 1 || ((x - LID_LEAN.x) / LID_LEAN.rx) ** 2 + ((y - LID_LEAN.y) / LID_LEAN.ry) ** 2 < 1) return 'tin'
    // the cushion's body, at least 30 px from the needle
    if (Math.hypot(x - CUSHION.x, y - CUSHION.y) < CUSHION.r && Math.abs(x - E.x) >= 30) return 'cushion'
    return null
  }
  function tap(x: number, y: number) {
    const what = propAt(x, y)
    if (what === 'pill') {
      twist(1)
      return
    }
    if (what === 'lid') {
      lidAt = now
      drawBase()
      sound.lid()
      hooks.onTap?.('lid')
      wake()
      return
    }
    if (what) {
      if (what === 'cushion') pinBob = now
      hooks.onTap?.(what)
      lastTap = null
      wake()
      return
    }
    // a double tap anywhere else twists the end
    if (lastTap && isDouble(now - lastTap.at, Math.hypot(x - lastTap.x, y - lastTap.y))) {
      lastTap = null
      if (frayed && mode === 'aim') twist(0)
      return
    }
    lastTap = { at: now, x, y }
  }
  function twist(how: 0 | 1) {
    if (twistAt !== null) return
    twistAt = now
    pill = null
    sound.twist()
    hooks.onTwist?.(how)
    wake()
  }
  live.c.addEventListener('pointerdown', onDown)
  live.c.addEventListener('pointermove', onMove)
  live.c.addEventListener('pointerup', onUp)
  live.c.addEventListener('pointercancel', onUp)
  const onResize = () => resize()
  addEventListener('resize', onResize)

  // ---------------------------------------------------------------- stills
  /** set the pinch and put the tip exactly at its rest (no wobble, no tremor) */
  function hold(px: number, py: number) {
    P.x = px
    P.y = py
    tip.x = px + REST.x
    tip.y = py + REST.y
    vel.x = vel.y = 0
    shown = { x: tip.x, y: tip.y }
  }
  function runShot() {
    switch (SHOT) {
      case 'eye':
      case 'small':
      case 'yarn':
      case 'tags':
        if (SHOT === 'small' && Q.get('round') === null) {
          round = 3
          needle = 4
        }
        if (SHOT === 'yarn' && Q.get('round') === null) {
          round = 2
          needle = 0
        }
        mode = 'aim'
        // the clean end 20 px left of the eye
        hold(E.x - 20 - REST.x, E.y - REST.y)
        break
      case 'through':
      case 'card':
        mode = 'caught'
        pull = SHOT === 'card' ? 46 : 70
        hold(E.x - 20 - REST.x, E.y - REST.y)
        break
      case 'fray': {
        // a frayed end pressed on the upper rim: the pinch pushes on, the end bows
        mode = 'aim'
        frayed = true
        blocked = true
        P.x = E.x - REST.x + 6
        P.y = E.y - 16 - REST.y
        tip.x = E.x - 11
        tip.y = E.y - 16
        shown = { x: tip.x, y: tip.y }
        placePill()
        break
      }
      case 'row':
        mode = 'aim'
        needle = 4
        parked = [0, 1, 2, 3].map((i) => ({ H: R().H[i], slot: i, kind: R().kind, at: -1 }))
        hold(START.x, START.y)
        break
      case 'button':
        buttonShown = true
        hold(START.x, START.y)
        break
      case 'og':
        mode = 'caught'
        pull = 60
        break
      default:
        hold(START.x, START.y)
    }
    drawBase()
    draw()
  }

  resize()
  if (SHOT) runShot()
  if (SHOT === 'taboo') freeze = false
  roundAt = risenAt = performance.now()

  /** a 170 scene px square round the eye, from both layers (the card's picture) */
  function crop(): HTMLCanvasElement {
    const size = 170
    const cx = E.x - 16
    const cy = E.y + 22
    const s = L.dpr * L.k
    const c = document.createElement('canvas')
    c.width = c.height = Math.round(size * s)
    const g = c.getContext('2d')!
    const sx = (cx - size / 2 + L.ox) * s
    const sy = (cy - size / 2 + L.oy) * s
    for (const l of [base, live]) g.drawImage(l.c, sx, sy, size * s, size * s, 0, 0, c.width, c.height)
    return c
  }
  // hooks for the perf script and the stills (no user data)
  ;(window as unknown as { __thread: unknown }).__thread = {
    frameMs,
    state: () => ({ mode, round, needle, frayed, tries, P: { ...P }, tip: { ...shown }, v: speed.v(performance.now()) }),
  }
  hooks.onReady()

  return {
    snapshot: () => lastSnap ?? crop(),
    showButton() {
      if (buttonShown) return
      buttonShown = true
      drawBase()
    },
    tinAt: () => toScreen(TIN.x + 40, TIN.y - TIN.ry - 6),
    cushionAt: () => toScreen(CUSHION.x - 30, CUSHION.y - CUSHION.r),
    dispose() {
      cancelAnimationFrame(raf)
      removeEventListener('resize', onResize)
      live.c.removeEventListener('pointerdown', onDown)
      live.c.removeEventListener('pointermove', onMove)
      live.c.removeEventListener('pointerup', onUp)
      live.c.removeEventListener('pointercancel', onUp)
      host.replaceChildren()
    },
  }
}

