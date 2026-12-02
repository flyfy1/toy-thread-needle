// Thread the Needle: the drawn things that move or get redrawn (spec section 4). The needle and the pincushion are
// baked into sprites at device resolution; the thread is stroked live along a polyline (it is short and cheap).
import { CUSHION_Y, E, HEAD_PAD, HEAD_W, SHAFT_W, SHAFT_W_LOW, SLOT_W, type ThreadKind, rng } from './model'

type G = CanvasRenderingContext2D
export interface Spr {
  c: HTMLCanvasElement
  /** scene px */
  w: number
  h: number
  /** the sprite's origin (scene px from its top left) */
  ox: number
  oy: number
}

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(w))
  c.height = Math.max(1, Math.ceil(h))
  return c
}

/** a sprite of size w x h scene px, origin (ox, oy), drawn at S device px per scene px */
function sprite(S: number, w: number, h: number, ox: number, oy: number, draw: (g: G) => void): Spr {
  const c = canvas(w * S, h * S)
  const g = c.getContext('2d')!
  g.setTransform(S, 0, 0, S, ox * S, oy * S)
  draw(g)
  return { c, w, h, ox, oy }
}

export const put = (g: G, s: Spr, x: number, y: number) => g.drawImage(s.c, x - s.ox, y - s.oy, s.w, s.h)

// ------------------------------------------------------------------------------------------------ the needle

/** the needle's length from the eye's centre to the cushion */
export const NEEDLE_LEN = CUSHION_Y - E.y

/** half the needle's width at y (eye-centred, px) for an eye of height H */
export function halfWidth(y: number, H: number) {
  const top = -H / 2 - HEAD_PAD
  const headBot = H / 2 + HEAD_PAD
  if (y < top) return 0
  // the top is an arch 5 px deep
  if (y < top + 5) {
    const u = (top + 5 - y) / 5
    return (HEAD_W / 2) * Math.sqrt(Math.max(0, 1 - u * u))
  }
  if (y <= headBot) return HEAD_W / 2
  // the flattened head narrows into the shaft over 12 px
  if (y < headBot + 12) {
    const u = (y - headBot) / 12
    const s = u * u * (3 - 2 * u)
    return HEAD_W / 2 + (SHAFT_W / 2 - HEAD_W / 2) * s
  }
  // the shaft tapers from 9 to 5 at the cushion
  const u = Math.min(1, (y - headBot - 12) / (NEEDLE_LEN - headBot - 12))
  return SHAFT_W / 2 + (SHAFT_W_LOW / 2 - SHAFT_W / 2) * u
}

function needleOutline(g: G, H: number, bottom = NEEDLE_LEN + 2) {
  const top = -H / 2 - HEAD_PAD
  g.beginPath()
  const step = 0.5
  g.moveTo(0, top)
  for (let y = top; y <= bottom; y += step) g.lineTo(halfWidth(y, H) || 0.01, y)
  g.lineTo(halfWidth(bottom, H), bottom)
  g.lineTo(-halfWidth(bottom, H), bottom)
  for (let y = bottom; y >= top; y -= step) g.lineTo(-(halfWidth(y, H) || 0.01), y)
  g.closePath()
}

/** the eye: a tall slot, 7 wide, H tall, round ends */
export function slotPath(g: G, H: number, inset = 0) {
  const w = SLOT_W / 2 - inset
  const h = H / 2 - inset
  g.beginPath()
  g.moveTo(-w, -h + w)
  g.arc(0, -h + w, w, Math.PI, 0)
  g.lineTo(w, h - w)
  g.arc(0, h - w, w, 0, Math.PI)
  g.closePath()
}

/** the steel's colour across its width (0 left edge .. 1 right edge); the lamp is upper left */
const SHAFT_STOPS: [number, string][] = [
  [0, '#5A6068'],
  [0.1, '#757B83'],
  [0.22, '#B4BAC2'],
  [0.3, '#D2D7DD'],
  [0.4, '#C4CAD1'],
  [0.55, '#B8BEC6'],
  [0.75, '#A2A8B0'],
  [0.9, '#858B93'],
  [1, '#6E747C'],
]
/** the flattened head: broader, softer light */
const HEAD_STOPS: [number, string][] = [
  [0, '#5A6068'],
  [0.07, '#7C828A'],
  [0.2, '#BCC2C9'],
  [0.34, '#DCE0E5'],
  [0.5, '#C2C8CF'],
  [0.7, '#AAB0B8'],
  [0.88, '#878D95'],
  [1, '#6E747C'],
]

/**
 * The needle at device scale S, origin at the eye's centre. `bottom` cuts it (the cushion hides the rest).
 * Through the eye you see the table, slightly darker; the slot has a 1 px dark bevel upper left and a bright one lower
 * right; one hard white highlight runs a third of the way in from the left, softer across the head.
 */
export function bakeNeedle(S: number, H: number): Spr {
  const top = -H / 2 - HEAD_PAD - 1
  const w = HEAD_W + 4
  const h = NEEDLE_LEN + 4 - top
  return sprite(S, w, h, w / 2, -top, (g) => {
    g.save()
    needleOutline(g, H)
    g.clip()
    // rows across the width, each with its own gradient (the width changes along the needle)
    const headBot = H / 2 + HEAD_PAD
    const step = 1 / S
    for (let y = top; y < NEEDLE_LEN + 2; y += step) {
      const hw = halfWidth(Math.max(y, top + 0.6), H) + 0.6
      const head = y < headBot + 6
      const gr = g.createLinearGradient(-hw, 0, hw, 0)
      for (const [f, c] of head ? HEAD_STOPS : SHAFT_STOPS) gr.addColorStop(f, c)
      g.fillStyle = gr
      g.fillRect(-hw, y, hw * 2, step * 1.6)
    }
    // the lamp falls off down the needle, and a little warmth from the wood below
    const vg = g.createLinearGradient(0, top, 0, NEEDLE_LEN)
    vg.addColorStop(0, 'rgba(255,248,235,0.10)')
    vg.addColorStop(0.35, 'rgba(255,248,235,0)')
    vg.addColorStop(0.8, 'rgba(40,24,12,0.10)')
    vg.addColorStop(1, 'rgba(90,40,30,0.22)')
    g.fillStyle = vg
    g.fillRect(-HEAD_W, top, HEAD_W * 2, h)
    // the hard highlight line on the shaft: 1.5 px, a third of the way from the left
    g.strokeStyle = '#FFFFFF'
    g.lineWidth = 1.5
    g.lineCap = 'butt'
    g.beginPath()
    const y0 = headBot + 10
    for (let y = y0; y <= NEEDLE_LEN + 2; y += 2) {
      const hw = halfWidth(y, H)
      const x = -hw + (2 * hw) / 3
      if (y === y0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.stroke()
    // it fades in over the shoulder: softer and wider across the head
    g.strokeStyle = 'rgba(255,255,255,0.55)'
    g.lineWidth = 2.4
    g.beginPath()
    const hx = -HEAD_W / 2 + HEAD_W / 3
    g.moveTo(hx, -H / 2 - HEAD_PAD + 3)
    g.lineTo(hx, headBot + 2)
    g.quadraticCurveTo(hx, headBot + 7, -halfWidth(headBot + 10, H) + (2 * halfWidth(headBot + 10, H)) / 3, headBot + 10)
    g.stroke()
    // the flattened face: a soft edge line just inside each side of the head
    g.strokeStyle = 'rgba(60,66,74,0.35)'
    g.lineWidth = 0.8
    for (const sx of [-1, 1]) {
      g.beginPath()
      g.moveTo(sx * (HEAD_W / 2 - 1.8), -H / 2 - 2)
      g.lineTo(sx * (HEAD_W / 2 - 1.8), H / 2 + 3)
      g.stroke()
    }
    g.restore()
    // the eye: cut through, then the table shows, slightly darker
    g.save()
    g.globalCompositeOperation = 'destination-out'
    slotPath(g, H)
    g.fill()
    g.restore()
    // the inner rim's bevels, painted only on steel
    g.save()
    g.globalCompositeOperation = 'source-atop'
    const sw = SLOT_W / 2
    const sh = H / 2
    // upper left: dark
    g.save()
    g.beginPath()
    g.moveTo(3 * sw, -3 * sh)
    g.lineTo(0, -6 * sh)
    g.lineTo(-6 * sw, 0)
    g.lineTo(-3 * sw, 3 * sh)
    g.closePath()
    g.clip()
    g.strokeStyle = '#2C3036'
    g.lineWidth = 2
    slotPath(g, H)
    g.stroke()
    g.restore()
    // lower right: bright
    g.save()
    g.beginPath()
    g.moveTo(3 * sw, -3 * sh)
    g.lineTo(6 * sw, 0)
    g.lineTo(0, 6 * sh)
    g.lineTo(-3 * sw, 3 * sh)
    g.closePath()
    g.clip()
    g.strokeStyle = '#F6F9FC'
    g.lineWidth = 2
    slotPath(g, H)
    g.stroke()
    g.restore()
    g.restore()
    // the table through the hole, a little darker
    g.fillStyle = 'rgba(10,5,2,0.22)'
    slotPath(g, H)
    g.fill()
  })
}

/** the needle's shadow on the table: its silhouette, soft, 30 % black (drawn 10 px to the right) */
export function bakeNeedleShadow(S: number, H: number): Spr {
  const top = -H / 2 - HEAD_PAD - 8
  const w = HEAD_W + 20
  const h = NEEDLE_LEN + 12 - top
  return sprite(S, w, h, w / 2, -top, (g) => {
    g.shadowColor = 'rgba(0,0,0,0.3)'
    g.shadowBlur = 4 * S
    g.shadowOffsetX = 1000 * S
    g.translate(-1000, 0)
    g.fillStyle = '#000'
    needleOutline(g, H)
    g.fill()
  })
}

// ------------------------------------------------------------------------------------------------ the thread

export interface Look {
  /** the thread's body */
  body: string
  /** its darker lower edge */
  edge: string
  /** the lit upper edge */
  lit: string
  /** the hatching across it (the twist) */
  hatch: string
  /** hairs: one about every this many px (0: none) */
  hairEvery: number
  hair: string
  /** a soft halo (wool) */
  halo: string | null
  /** silk: one continuous light line */
  sheen: string | null
  /** the clean end: a point, slightly darker */
  tip: string
}

export function threadLook(kind: ThreadKind, red: boolean): Look {
  if (kind === 'wool')
    return { body: '#C4473A', edge: '#9A3328', lit: 'rgba(236,140,120,0.4)', hatch: 'rgba(90,24,18,0.22)', hairEvery: 2.6, hair: 'rgba(226,128,110,0.75)', halo: 'rgba(214,100,86,0.32)', sheen: null, tip: '#A53A2F' }
  if (kind === 'silk') return { body: '#D9B23C', edge: '#8C6A16', lit: 'rgba(255,240,180,0.6)', hatch: 'rgba(110,80,10,0.22)', hairEvery: 0, hair: '', halo: null, sheen: 'rgba(255,248,214,0.95)', tip: '#B8922A' }
  if (red) return { body: '#B5281C', edge: '#6E140C', lit: 'rgba(240,120,100,0.5)', hatch: 'rgba(60,10,6,0.4)', hairEvery: 12, hair: 'rgba(222,100,84,0.8)', halo: null, sheen: null, tip: '#8E1E14' }
  return { body: '#F1ECE0', edge: '#A99E86', lit: 'rgba(255,255,250,0.85)', hatch: 'rgba(120,105,80,0.35)', hairEvery: 11, hair: 'rgba(242,236,222,0.85)', halo: null, sheen: null, tip: '#D2C8B2' }
}

export type Pt = { x: number; y: number }

/** a quadratic as points every ~2 px (excluding the first) */
export function quadPts(out: Pt[], a: Pt, c: Pt, b: Pt) {
  const len = Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y)
  const n = Math.max(2, Math.ceil(len / 2))
  for (let i = 1; i <= n; i++) {
    const u = i / n
    const v = 1 - u
    out.push({ x: v * v * a.x + 2 * v * u * c.x + u * u * b.x, y: v * v * a.y + 2 * v * u * c.y + u * u * b.y })
  }
}

/** a polyline offset by `off` along its normal (positive: below a left-to-right line) */
function offsetLine(g: G, pts: Pt[], off: number, from = 0, to = pts.length) {
  g.beginPath()
  for (let i = from; i < to; i++) {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const l = Math.hypot(dx, dy) || 1
    const x = pts[i].x - (dy / l) * off
    const y = pts[i].y + (dx / l) * off
    if (i === from) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
}

/**
 * The thread along `pts` (from the spool end to the loose end). Its marks are measured from the loose end, so they
 * travel with it. `d` is its width; `frayed` splays the last 10 px into five hairs; `endFree` false draws no end
 * (a thread that runs off somewhere).
 */
export function drawThread(g: G, pts: Pt[], d: number, L: Look, frayed: boolean, seed: number, endFree = true, twist = 0) {
  if (pts.length < 2) return
  const n = pts.length
  // arc length from the loose end
  const s = new Float32Array(n)
  for (let i = n - 2; i >= 0; i--) s[i] = s[i + 1] + Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y)
  // where the body stops: a clean end tapers over its last 7 px; a frayed one splays over its last 10
  const endLen = endFree ? (frayed ? 10 : 7) : 0
  let cut = n
  if (endLen) while (cut > 1 && s[cut - 1] < endLen) cut--
  g.save()
  g.lineCap = 'round'
  g.lineJoin = 'round'
  if (L.halo) {
    // wool: a soft fuzzy halo, two widths
    g.strokeStyle = L.halo
    g.lineWidth = d + 3.4
    offsetLine(g, pts, 0, 0, cut)
    g.stroke()
    g.lineWidth = d + 1.6
    offsetLine(g, pts, 0, 0, cut)
    g.stroke()
  }
  // the darker lower edge, the body a little above it, the lit upper edge
  g.strokeStyle = L.edge
  g.lineWidth = d
  offsetLine(g, pts, 0, 0, cut)
  g.stroke()
  g.strokeStyle = L.body
  g.lineWidth = d - Math.min(1.6, d * 0.3)
  offsetLine(g, pts, -Math.min(0.7, d * 0.12), 0, cut)
  g.stroke()
  if (L.sheen) {
    g.strokeStyle = L.sheen
    g.lineWidth = 0.9
    offsetLine(g, pts, -d * 0.18, 0, cut)
    g.stroke()
  } else {
    g.strokeStyle = L.lit
    g.lineWidth = Math.max(0.7, d * 0.16)
    offsetLine(g, pts, -d * 0.3, 0, cut)
    g.stroke()
  }
  // the twist: diagonal marks every 4 px (slightly curved, like plies), spinning while it is twisted
  g.strokeStyle = L.hatch
  g.lineWidth = d > 6 ? 1.3 : 1
  g.lineCap = 'butt'
  g.beginPath()
  const pitch = 4
  const phase = (twist * pitch) % pitch
  let i = n - 1
  for (let at = endLen + 1 + phase; ; at += pitch) {
    while (i > 0 && s[i] < at) i--
    if (i <= 0 || s[i] < at) break
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(n - 1, i + 1)]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const l = Math.hypot(dx, dy) || 1
    const tx = dx / l
    const ty = dy / l
    const nx = -ty
    const ny = tx
    const h = d / 2 - 0.3
    const k = d * 0.42
    const c = pts[i]
    g.moveTo(c.x - nx * h - tx * k, c.y - ny * h - ty * k)
    g.quadraticCurveTo(c.x + tx * k * 0.1, c.y + ty * k * 0.1, c.x + nx * h + tx * k, c.y + ny * h + ty * k)
  }
  g.stroke()
  // stray hairs: about one every `hairEvery` px, 3 to 6 px long, from either edge, fixed to the thread
  if (L.hairEvery) {
    g.strokeStyle = L.hair
    g.lineWidth = 0.6
    g.lineCap = 'round'
    g.beginPath()
    const R = rng(seed)
    let at = endLen + 3 + R() * L.hairEvery
    i = n - 1
    while (true) {
      while (i > 0 && s[i] < at) i--
      if (i <= 0 || s[i] < at) break
      const a = pts[Math.max(0, i - 1)]
      const b = pts[Math.min(n - 1, i + 1)]
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const tx = (b.x - a.x) / l
      const ty = (b.y - a.y) / l
      const side = R() < 0.5 ? -1 : 1
      const nx = -ty * side
      const ny = tx * side
      // a hair leaves the twist at a shallow angle and curls away: mostly along the thread, a little out
      const fuzz = !!L.halo
      const len = fuzz ? 2 + R() * 3 : 3 + R() * 3
      const along = (R() < 0.5 ? -1 : 1) * (fuzz ? 0.2 + R() * 0.6 : 0.7 + R() * 0.4)
      const out = fuzz ? 0.6 + R() * 0.5 : 0.35 + R() * 0.35
      const curl = (R() - 0.5) * 0.8
      const x0 = pts[i].x + nx * (d / 2 - 0.8)
      const y0 = pts[i].y + ny * (d / 2 - 0.8)
      const ex = x0 + (tx * along + nx * out) * len
      const ey = y0 + (ty * along + ny * out) * len
      g.moveTo(x0, y0)
      g.quadraticCurveTo(x0 + tx * along * len * 0.6 + nx * (out * len * 0.2 + curl), y0 + ty * along * len * 0.6 + ny * (out * len * 0.2 + curl), ex, ey)
      at += L.hairEvery * (0.6 + R() * 0.8)
    }
    g.stroke()
  }
  // the end
  if (endFree) drawEnd(g, pts, s, cut, d, L, frayed, seed)
  g.restore()
}

function drawEnd(g: G, pts: Pt[], s: Float32Array, cut: number, d: number, L: Look, frayed: boolean, seed: number) {
  const n = pts.length
  const tip = pts[n - 1]
  const base = pts[Math.max(0, cut - 1)]
  const l = Math.hypot(tip.x - base.x, tip.y - base.y) || 1
  const tx = (tip.x - base.x) / l
  const ty = (tip.y - base.y) / l
  const nx = -ty
  const ny = tx
  void s
  if (frayed) {
    // five hairs from the body's end, fanning over 11 px at the tip
    const R = rng(seed * 31 + 5)
    g.lineCap = 'round'
    for (let k = 0; k < 5; k++) {
      const f = (k - 2) / 2
      const w0 = f * (d / 2 - 0.5)
      const w1 = f * 5.5 + (R() - 0.5) * 1.2
      const len = 10 + (R() - 0.5) * 2.5
      const x0 = base.x + nx * w0
      const y0 = base.y + ny * w0
      const x1 = base.x + tx * len + nx * w1
      const y1 = base.y + ty * len + ny * w1
      const cx = base.x + tx * len * 0.5 + nx * (w0 + (w1 - w0) * 0.35) + nx * (R() - 0.5) * 1.5
      const cy = base.y + ty * len * 0.5 + ny * (w0 + (w1 - w0) * 0.35) + ny * (R() - 0.5) * 1.5
      g.strokeStyle = L.edge
      g.lineWidth = Math.max(1, d / 4)
      g.beginPath()
      g.moveTo(x0, y0)
      g.quadraticCurveTo(cx, cy, x1, y1)
      g.stroke()
      g.strokeStyle = L.body
      g.lineWidth = Math.max(0.7, d / 4 - 0.5)
      g.beginPath()
      g.moveTo(x0, y0)
      g.quadraticCurveTo(cx, cy, x1, y1)
      g.stroke()
    }
    return
  }
  // a clean end: twisted to a point, slightly darker, as if damp
  g.fillStyle = L.edge
  g.beginPath()
  g.moveTo(base.x + nx * (d / 2), base.y + ny * (d / 2))
  g.quadraticCurveTo(base.x + tx * l * 0.6 + nx * (d / 3), base.y + ty * l * 0.6 + ny * (d / 3), tip.x + tx * 0.8, tip.y + ty * 0.8)
  g.quadraticCurveTo(base.x + tx * l * 0.6 - nx * (d / 3), base.y + ty * l * 0.6 - ny * (d / 3), base.x - nx * (d / 2), base.y - ny * (d / 2))
  g.closePath()
  g.fill()
  g.fillStyle = L.tip
  g.beginPath()
  g.moveTo(base.x + nx * (d / 2 - 0.6) - tx * 0.6, base.y + ny * (d / 2 - 0.6) - ty * 0.6)
  g.quadraticCurveTo(base.x + tx * l * 0.55 + nx * (d / 3 - 0.5), base.y + ty * l * 0.55 + ny * (d / 3 - 0.5), tip.x, tip.y)
  g.quadraticCurveTo(base.x + tx * l * 0.55 - nx * (d / 3 - 0.2), base.y + ty * l * 0.55 - ny * (d / 3 - 0.2), base.x - nx * (d / 2 - 0.9) - tx * 0.6, base.y - ny * (d / 2 - 0.9) - ty * 0.6)
  g.closePath()
  g.fill()
  // the twist runs into the point: two marks
  g.strokeStyle = L.hatch
  g.lineWidth = 0.9
  g.beginPath()
  for (const f of [0.25, 0.6]) {
    const cx = base.x + tx * l * f
    const cy = base.y + ty * l * f
    const h = (d / 2) * (1 - f * 0.8)
    g.moveTo(cx - nx * h - tx * 1.2, cy - ny * h - ty * 1.2)
    g.lineTo(cx + nx * h + tx * 1.2, cy + ny * h + ty * 1.2)
  }
  g.stroke()
}

// ------------------------------------------------------------------------------------------------ the pincushion

export const CUSHION = { x: 236, y: 684, r: 58 } as const
/** the cushion's top edge at x (scene px), for where needles go in */
export const cushionTop = (x: number) => CUSHION.y - Math.sqrt(Math.max(0, CUSHION.r * CUSHION.r - (x - CUSHION.x) ** 2)) * 0.98

/** the velvet tomato: dark red, matt, a soft lit crown, six stitched segment lines, and pile leaning one way */
export function bakeCushion(S: number): Spr {
  const { r } = CUSHION
  const pad = 14
  return sprite(S, r * 2 + pad * 2, r * 2 + pad * 2, r + pad, r + pad, (g) => {
    // contact shadow on the table
    const sh = g.createRadialGradient(6, r - 4, 4, 6, r - 4, r + 6)
    sh.addColorStop(0, 'rgba(10,5,2,0.55)')
    sh.addColorStop(1, 'rgba(10,5,2,0)')
    g.fillStyle = sh
    g.save()
    g.scale(1, 0.32)
    g.beginPath()
    g.arc(6 / 1, (r - 4) / 0.32, r + 10, 0, Math.PI * 2)
    g.fill()
    g.restore()
    const body = () => {
      g.beginPath()
      // a tomato: a circle a little squashed at the top, with a small dip at the crown
      for (let a = 0; a <= Math.PI * 2 + 0.001; a += Math.PI / 90) {
        const x = Math.cos(a) * r * 1.0
        let y = Math.sin(a) * r
        if (y < 0) y *= 0.94 + 0.06 * Math.abs(Math.cos(a))
        if (a === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.closePath()
    }
    g.save()
    body()
    g.clip()
    g.fillStyle = '#7E1F24'
    g.fillRect(-r - 2, -r - 2, r * 2 + 4, r * 2 + 4)
    // shading: lit from the upper left, the crown soft and bright, the lower right in shadow
    const lit = g.createRadialGradient(-r * 0.35, -r * 0.55, 2, -r * 0.2, -r * 0.3, r * 1.25)
    lit.addColorStop(0, 'rgba(214,98,98,0.55)')
    lit.addColorStop(0.35, 'rgba(170,52,56,0.28)')
    lit.addColorStop(0.7, 'rgba(60,8,12,0.10)')
    lit.addColorStop(1, 'rgba(30,2,6,0.55)')
    g.fillStyle = lit
    g.fillRect(-r - 2, -r - 2, r * 2 + 4, r * 2 + 4)
    // velvet's sheen at grazing angles: a faint light rim on the lit side
    g.strokeStyle = 'rgba(228,140,140,0.22)'
    g.lineWidth = 5
    g.beginPath()
    g.arc(0, 0, r - 2, Math.PI * 0.95, Math.PI * 1.6)
    g.stroke()
    // six stitched segments: meridians seen from the front and a little above, each sunk in a groove
    const meridian = (phi: number) => {
      const pts: Pt[] = []
      for (let k = 0; k <= 40; k++) {
        const th = -Math.PI / 2 + 0.5 + (k / 40) * (Math.PI - 0.62)
        // a sphere seen from 25 degrees above: x = sin(phi) cos(th), y projected
        const x = Math.sin(phi) * Math.cos(th) * r * 0.98
        const y = (Math.sin(th) * Math.cos(0.42) - Math.cos(phi) * Math.cos(th) * Math.sin(0.42)) * r * 0.98
        pts.push({ x, y })
      }
      return pts
    }
    const crown = { x: 0, y: -Math.cos(0.42) * r * 0.98 }
    for (const phi of [-1.25, -0.75, -0.25, 0.25, 0.75, 1.25]) {
      const pts = meridian(phi)
      pts.unshift(crown)
      // the groove: a soft wide shade (the segments puff out either side), a dark seam, a lit lip toward the lamp
      g.lineCap = 'round'
      const line = (dx: number, dy: number) => {
        g.beginPath()
        pts.forEach((p, i) => (i ? g.lineTo(p.x + dx, p.y + dy) : g.moveTo(p.x + dx, p.y + dy)))
        g.stroke()
      }
      g.strokeStyle = 'rgba(30,2,6,0.12)'
      g.lineWidth = 8
      line(0.8, 0)
      g.strokeStyle = 'rgba(26,0,4,0.38)'
      g.lineWidth = 1.1
      line(0, 0)
      g.strokeStyle = 'rgba(206,104,104,0.12)'
      g.lineWidth = 2.4
      line(-2.4, -0.6)
      // the stitches: tiny, sunk in the seam
      g.strokeStyle = 'rgba(200,150,130,0.16)'
      g.lineWidth = 0.6
      g.beginPath()
      for (let k = 3; k < pts.length - 1; k += 3) {
        const a = pts[k]
        const b = pts[k + 1]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const l = Math.hypot(dx, dy) || 1
        g.moveTo(a.x - (dy / l) * 0.9, a.y + (dx / l) * 0.9)
        g.lineTo(a.x + (dy / l) * 0.9, a.y - (dx / l) * 0.9)
      }
      g.stroke()
    }
    // the pile: short 1 px strokes all leaning one way (down and to the right), lighter where lit
    const R = rng(41)
    // crushed velvet: soft patches where the nap lies the other way and catches the lamp
    for (let k = 0; k < 14; k++) {
      const px = (R() - 0.5) * r * 1.6
      const py = (R() - 0.6) * r * 1.5
      const pr = 8 + R() * 16
      const pg = g.createRadialGradient(px, py, 0, px, py, pr)
      const lit2 = R() < 0.6
      pg.addColorStop(0, lit2 ? 'rgba(220,110,112,0.16)' : 'rgba(30,0,6,0.18)')
      pg.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = pg
      g.fillRect(px - pr, py - pr, pr * 2, pr * 2)
    }
    for (let k = 0; k < 5200; k++) {
      const a = R() * Math.PI * 2
      const rr = Math.sqrt(R()) * r
      const x = Math.cos(a) * rr
      const y = Math.sin(a) * rr
      const light = Math.max(0, 1 - Math.hypot(x + r * 0.35, y + r * 0.5) / (r * 1.4))
      const up = R() < 0.5
      g.strokeStyle = up ? `rgba(${210 + light * 40 | 0},${90 + light * 60 | 0},${96 + light * 50 | 0},${0.08 + light * 0.2})` : `rgba(28,0,6,${0.12 + (1 - light) * 0.1})`
      g.lineWidth = 0.6
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + 0.8, y + 1.4)
      g.stroke()
    }
    // velvet's dark core and bright grazing edge: the lit side glows at the silhouette
    const rim = g.createRadialGradient(0, 0, r * 0.62, 0, 0, r)
    rim.addColorStop(0, 'rgba(0,0,0,0)')
    rim.addColorStop(1, 'rgba(236,140,140,0.16)')
    g.fillStyle = rim
    g.beginPath()
    g.arc(0, 0, r, Math.PI * 0.75, Math.PI * 1.75)
    g.lineTo(0, 0)
    g.fill()
    g.restore()
    // the crown's pucker where the segments meet
    g.fillStyle = 'rgba(40,4,8,0.6)'
    g.beginPath()
    g.ellipse(crown.x, crown.y + 1, 4, 2, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = 'rgba(190,96,90,0.35)'
    g.beginPath()
    g.ellipse(crown.x - 1.5, crown.y - 0.5, 2.5, 1, 0, 0, Math.PI * 2)
    g.fill()
    // a felt calyx at the crown, five pointed leaves lying on the velvet (seen from a little above)
    for (let k = 0; k < 5; k++) {
      const t = (k / 5) * Math.PI * 2 + 0.4
      const lx = Math.cos(t) * 13
      const ly = Math.sin(t) * 4.2
      g.fillStyle = 'rgba(20,0,4,0.4)'
      g.beginPath()
      g.moveTo(crown.x - 3 + 1, crown.y + 1.5)
      g.quadraticCurveTo(crown.x + lx * 0.5 - ly * 0.4 + 1, crown.y + ly * 0.5 + 2.5, crown.x + lx + 1, crown.y + ly + 2)
      g.quadraticCurveTo(crown.x + lx * 0.5 + ly * 0.4 + 1, crown.y + ly * 0.5 + 0.5, crown.x + 3 + 1, crown.y + 1.5)
      g.fill()
      g.fillStyle = k % 2 ? '#3F5C2F' : '#4C6B37'
      g.beginPath()
      g.moveTo(crown.x - 2.5, crown.y)
      g.quadraticCurveTo(crown.x + lx * 0.5 - 2, crown.y + ly * 0.5 - 1.6, crown.x + lx, crown.y + ly)
      g.quadraticCurveTo(crown.x + lx * 0.5 + 2, crown.y + ly * 0.5 + 1.6, crown.x + 2.5, crown.y)
      g.fill()
    }
    g.fillStyle = '#35502A'
    g.beginPath()
    g.ellipse(crown.x, crown.y, 3.4, 1.8, 0, 0, Math.PI * 2)
    g.fill()
  })
}

/** where the cushion's crown sits (scene px) */
export const CROWN_Y = CUSHION.y - Math.cos(0.42) * CUSHION.r * 0.98

// ------------------------------------------------------------------------------------------------ the pins

/** three round-headed pins: where they go in, their lean (radians from straight up), how much shows, the head */
export const PINS = [
  { x: 200, y: 662, a: -0.62, len: 30, head: '#E8E2D0' },
  { x: 274, y: 660, a: 0.5, len: 32, head: '#2F5D8A' },
  { x: 262, y: 712, a: 1.05, len: 26, head: '#D9B23C' },
] as const

/** a pin; `bob` tips it a little (radians) */
export function drawPin(g: G, p: (typeof PINS)[number], bob: number) {
  const a = p.a + bob
  const hx = p.x + Math.sin(a) * p.len
  const hy = p.y - Math.cos(a) * p.len
  // its shadow on the velvet
  g.strokeStyle = 'rgba(20,0,4,0.35)'
  g.lineWidth = 1.6
  g.beginPath()
  g.moveTo(p.x + 1, p.y + 1)
  g.lineTo(hx + 3, hy + 3)
  g.stroke()
  // the shank: steel, a lit line
  g.strokeStyle = '#8A9098'
  g.lineWidth = 1.3
  g.beginPath()
  g.moveTo(p.x, p.y)
  g.lineTo(hx, hy)
  g.stroke()
  g.strokeStyle = 'rgba(255,255,255,0.75)'
  g.lineWidth = 0.5
  g.beginPath()
  g.moveTo(p.x - 0.3, p.y)
  g.lineTo(hx - 0.3, hy)
  g.stroke()
  // the round head, lit from the upper left
  const r = 4.2
  const hg = g.createRadialGradient(hx - 1.5, hy - 1.6, 0.4, hx, hy, r)
  hg.addColorStop(0, '#FFFFFF')
  hg.addColorStop(0.25, p.head)
  hg.addColorStop(1, shade(p.head))
  g.fillStyle = 'rgba(20,0,4,0.35)'
  g.beginPath()
  g.arc(hx + 1.6, hy + 1.8, r, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = hg
  g.beginPath()
  g.arc(hx, hy, r, 0, Math.PI * 2)
  g.fill()
}

const shade = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  const f = (v: number) => Math.round(v * 0.45)
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`
}

// ------------------------------------------------------------------------------------------------ the spool

/** at the left edge: scene x 44 is screen x 29 on a phone, where the scene is zoomed 10 % (game.ts ZOOM) */
export const SPOOL = { x: 44, y: 300, w: 40, h: 58 } as const
/** where the thread leaves the spool */
export const SPOOL_OUT = { x: SPOOL.x + SPOOL.w / 2 - 2, y: SPOOL.y + 4 } as const

/** the wooden spool at the left edge with the current thread wound on it; `turn` scrolls the winding */
export function drawSpool(g: G, L: Look, turn: number) {
  const { x, y, w, h } = SPOOL
  const fw = w / 2 + 5
  const top = y - h / 2
  const bot = y + h / 2
  // shadow on the table
  g.fillStyle = 'rgba(10,5,2,0.45)'
  g.beginPath()
  g.ellipse(x + 8, bot + 3, fw + 4, 7, 0, 0, Math.PI * 2)
  g.fill()
  const wood = (yy: number) => {
    // a flange: a disc seen a little from above, wood with a turned edge
    const gr = g.createLinearGradient(x - fw, 0, x + fw, 0)
    gr.addColorStop(0, '#6E4A2A')
    gr.addColorStop(0.35, '#B88A58')
    gr.addColorStop(0.7, '#9A6E42')
    gr.addColorStop(1, '#5C3C20')
    g.fillStyle = gr
    g.beginPath()
    g.ellipse(x, yy + 2.5, fw, 6, 0, 0, Math.PI * 2)
    g.fill()
    g.fillRect(x - fw, yy - 2.5, fw * 2, 5)
    g.fillStyle = '#C69A66'
    g.beginPath()
    g.ellipse(x, yy - 2.5, fw, 6, 0, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = 'rgba(90,58,30,0.5)'
    g.lineWidth = 0.7
    g.beginPath()
    g.ellipse(x, yy - 2.5, fw - 4, 4.2, 0, 0, Math.PI * 2)
    g.stroke()
  }
  wood(bot)
  // the wound thread
  g.save()
  g.beginPath()
  g.rect(x - w / 2, top, w, h)
  g.clip()
  g.fillStyle = L.edge
  g.fillRect(x - w / 2, top, w, h)
  const turns = 22
  for (let k = -1; k <= turns; k++) {
    const yy = top + ((k + (turn % 1)) * h) / turns
    g.strokeStyle = k % 2 ? L.body : mixBody(L)
    g.lineWidth = h / turns + 0.3
    g.beginPath()
    g.moveTo(x - w / 2, yy - 1)
    g.quadraticCurveTo(x, yy + 2.2, x + w / 2, yy - 1)
    g.stroke()
  }
  // the roundness of the winding
  const rg = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0)
  rg.addColorStop(0, 'rgba(30,16,6,0.55)')
  rg.addColorStop(0.3, 'rgba(255,250,235,0.12)')
  rg.addColorStop(0.55, 'rgba(0,0,0,0)')
  rg.addColorStop(1, 'rgba(30,16,6,0.6)')
  g.fillStyle = rg
  g.fillRect(x - w / 2, top, w, h)
  g.restore()
  wood(top)
  // the hole in the top
  g.fillStyle = '#2A1A0C'
  g.beginPath()
  g.ellipse(x, top - 2.5, 4, 1.8, 0, 0, Math.PI * 2)
  g.fill()
}
const mixBody = (L: Look) => L.lit
