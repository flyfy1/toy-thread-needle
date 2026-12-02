// Thread the Needle: Grandma's table (spec section 4), drawn once per resize onto the bottom canvas. Dark stained wood
// under a warm lamp from the upper left: matt, straight grain, two pale mug rings. A round printed biscuit tin at the
// lower left (cream, a red band, plain five-petal flowers; no brand, no lettering), its lid leaning against it, and
// inside it two spools, a card of buttons, a thimble and the end of a tape measure. The button (after round 1).
import { rng } from './model'

type G = CanvasRenderingContext2D

export const WOOD = '#4A3526'
export const TIN = { x: 58, y: 760, rx: 92, ry: 36 } as const
/** the lid leaning against the back of the tin, and on top of it (the taboo window) */
export const LID_LEAN = { x: 30, y: 668, rx: 88, ry: 76, a: -0.14 } as const
export const LID_ON = { x: 58, y: 754, rx: 95, ry: 37, a: 0 } as const
export const BUTTON = { x: 110, y: 560, r: 9 } as const

/** the table, in scene px from x0 to x1 (wider than 0..390 on a desktop) and from y0 (above 0 when zoomed) to y1 */
export function drawTable(g: G, x0: number, x1: number, y1: number, y0 = 0) {
  const R = rng(23)
  g.fillStyle = WOOD
  g.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4)
  // straight grain along the table, closer together toward the top (further away)
  for (let k = 0; k < 150; k++) {
    const u = R()
    const y = y0 + Math.pow(u, 1.25) * (y1 - y0 + 40) - 20
    const dark = R() < 0.6
    g.strokeStyle = dark ? `rgba(28,16,8,${0.1 + R() * 0.2})` : `rgba(140,100,66,${0.05 + R() * 0.08})`
    g.lineWidth = 0.6 + R() * (dark ? 2.2 : 1.2)
    g.beginPath()
    const amp = 1 + R() * 3
    const f = 0.004 + R() * 0.01
    const ph = R() * 6
    for (let x = x0 - 4; x <= x1 + 4; x += 12) {
      const yy = y + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1 + ph) * amp * 0.3
      if (x === x0 - 4) g.moveTo(x, yy)
      else g.lineTo(x, yy)
    }
    g.stroke()
  }
  // fine pores
  for (let k = 0; k < 900; k++) {
    const x = x0 + R() * (x1 - x0)
    const y = y0 + R() * (y1 - y0)
    g.fillStyle = `rgba(22,12,6,${0.12 + R() * 0.2})`
    g.fillRect(x, y, 2 + R() * 7, 0.6)
  }
  // two pale rings from a mug
  ring(g, 322, 138, 40, 15, R, 0.13)
  ring(g, 108, 455, 36, 13, R, 0.09)
  // the lamp: warm, from the upper left; matt, so no hot spot, just falloff
  const lamp = g.createRadialGradient(40, 90, 10, 120, 260, 720)
  lamp.addColorStop(0, 'rgba(255,196,120,0.20)')
  lamp.addColorStop(0.4, 'rgba(255,186,110,0.07)')
  lamp.addColorStop(0.75, 'rgba(0,0,0,0.10)')
  lamp.addColorStop(1, 'rgba(0,0,0,0.38)')
  g.fillStyle = lamp
  g.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4)
  // the far edge of the light pool on a desktop: darker beyond the scene's column
  if (x0 < -20 || x1 > 410) {
    for (const [a, b] of [[x0, -10], [400, x1]] as const) {
      if (b <= a) continue
      const side = g.createLinearGradient(a < 0 ? -10 : 400, 0, a < 0 ? x0 : x1, 0)
      side.addColorStop(0, 'rgba(0,0,0,0)')
      side.addColorStop(1, 'rgba(0,0,0,0.35)')
      g.fillStyle = side
      g.fillRect(a, y0 - 2, b - a, y1 - y0 + 4)
    }
  }
}

function ring(g: G, cx: number, cy: number, rx: number, ry: number, R: () => number, a: number) {
  for (let k = 0; k < 3; k++) {
    g.strokeStyle = `rgba(214,190,150,${a * (k === 1 ? 1 : 0.5)})`
    g.lineWidth = k === 1 ? 2.2 : 1
    const off = (k - 1) * 1.6
    // broken: the ring is not a perfect stamp
    let t = R() * Math.PI * 2
    const end = t + Math.PI * 2
    while (t < end) {
      const span = 0.6 + R() * 1.6
      g.beginPath()
      g.ellipse(cx, cy, rx + off, ry + off * 0.4, 0, t, Math.min(end, t + span))
      g.stroke()
      t += span + 0.08 + R() * 0.3
    }
  }
}

// ------------------------------------------------------------------------------------------------ the tin

const CREAM = '#EFE4C8'
const RED = '#B3302A'
const RED_DARK = '#7E1C18'
const GOLD = '#D2A43A'

/** a plain five-petal flower */
function flower(g: G, x: number, y: number, r: number, petal: string, a = 0, sx = 1, sy = 1) {
  g.save()
  g.translate(x, y)
  g.scale(sx, sy)
  g.rotate(a)
  g.fillStyle = petal
  for (let k = 0; k < 5; k++) {
    const t = (k / 5) * Math.PI * 2
    g.beginPath()
    g.ellipse(Math.cos(t) * r * 0.55, Math.sin(t) * r * 0.55, r * 0.5, r * 0.34, t, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = petal === RED ? GOLD : RED
  g.beginPath()
  g.arc(0, 0, r * 0.26, 0, Math.PI * 2)
  g.fill()
  g.restore()
}

/** a lid's printed face as an ellipse (a disc seen at an angle): cream, a red band at the rim, flowers */
export function drawLid(g: G, cx: number, cy: number, rx: number, ry: number, a: number, onTop: boolean) {
  g.save()
  g.translate(cx, cy)
  g.rotate(a)
  // its shadow
  g.fillStyle = 'rgba(8,4,2,0.45)'
  g.beginPath()
  g.ellipse(onTop ? 4 : 10, onTop ? 10 : 8, rx + 2, ry + 2, 0, 0, Math.PI * 2)
  g.fill()
  // the lid's side band (its depth), toward the viewer
  const depth = onTop ? 9 : 7
  g.fillStyle = RED_DARK
  g.beginPath()
  g.ellipse(0, depth, rx, ry, 0, 0, Math.PI)
  g.lineTo(-rx, 0)
  g.ellipse(0, 0, rx, ry, 0, Math.PI, 0, true)
  g.closePath()
  g.fill()
  g.fillStyle = RED
  g.beginPath()
  g.ellipse(0, depth - 1.5, rx - 0.5, ry - 0.3, 0, 0.15, Math.PI - 0.15)
  g.lineTo(-rx + 1, 0)
  g.ellipse(0, 0, rx - 1, ry - 0.5, 0, Math.PI, 0, true)
  g.closePath()
  g.fill()
  // the face
  g.fillStyle = RED
  g.beginPath()
  g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = CREAM
  g.beginPath()
  g.ellipse(0, 0, rx * 0.86, ry * 0.86, 0, 0, Math.PI * 2)
  g.fill()
  // a thin gold line inside the band
  g.strokeStyle = GOLD
  g.lineWidth = 1.4
  g.beginPath()
  g.ellipse(0, 0, rx * 0.81, ry * 0.81, 0, 0, Math.PI * 2)
  g.stroke()
  // flowers: a ring of eight, alternating red and gold, and one in the middle
  const sy = ry / rx
  for (let k = 0; k < 8; k++) {
    const t = (k / 8) * Math.PI * 2 + 0.2
    flower(g, Math.cos(t) * rx * 0.6, Math.sin(t) * ry * 0.6, 9.5, k % 2 ? GOLD : RED, t, 1, sy)
  }
  flower(g, 0, 0, 15, RED, 0.3, 1, sy)
  // little gold dots between
  g.fillStyle = GOLD
  for (let k = 0; k < 8; k++) {
    const t = (k / 8) * Math.PI * 2 + 0.2 + Math.PI / 8
    g.beginPath()
    g.ellipse(Math.cos(t) * rx * 0.62, Math.sin(t) * ry * 0.62, 1.8, 1.8 * sy, 0, 0, Math.PI * 2)
    g.fill()
  }
  // printed tin: a faint sheen from the lamp, and wear on the rim
  const sh = g.createLinearGradient(-rx, -ry, rx, ry)
  sh.addColorStop(0, 'rgba(255,240,210,0.18)')
  sh.addColorStop(0.5, 'rgba(255,240,210,0)')
  sh.addColorStop(1, 'rgba(20,10,4,0.22)')
  g.fillStyle = sh
  g.beginPath()
  g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = 'rgba(200,190,170,0.6)'
  g.lineWidth = 1
  g.setLineDash([3, 9, 1, 14, 5, 11])
  g.beginPath()
  g.ellipse(0, 0, rx - 0.5, ry - 0.5, 0, 0, Math.PI * 2)
  g.stroke()
  g.setLineDash([])
  g.restore()
}

/** the tin: its wall, its opening and what is inside, and (unless `lidOn`) the lid leaning behind it */
export function drawTin(g: G, lid: 'lean' | 'on' | 'none') {
  const { x, y, rx, ry } = TIN
  if (lid === 'lean') drawLid(g, LID_LEAN.x, LID_LEAN.y, LID_LEAN.rx, LID_LEAN.ry, LID_LEAN.a, false)
  // the wall, down off the screen: cream, a red band under the rolled rim, flowers along it
  g.save()
  g.fillStyle = 'rgba(8,4,2,0.5)'
  g.beginPath()
  g.ellipse(x + 10, y + 12, rx + 6, ry + 6, 0, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.moveTo(x - rx, y)
  g.lineTo(x - rx, 900)
  g.lineTo(x + rx, 900)
  g.lineTo(x + rx, y)
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI)
  g.closePath()
  g.clip()
  g.fillStyle = CREAM
  g.fillRect(x - rx, y - ry, rx * 2, 200)
  // the band
  g.fillStyle = RED
  g.beginPath()
  g.ellipse(x, y + 4, rx, ry, 0, 0, Math.PI)
  g.lineTo(x - rx, y + 16)
  g.ellipse(x, y + 16, rx, ry, 0, Math.PI, 0, true)
  g.closePath()
  g.fill()
  g.strokeStyle = GOLD
  g.lineWidth = 1.2
  g.beginPath()
  g.ellipse(x, y + 19, rx, ry, 0, 0.05, Math.PI - 0.05)
  g.stroke()
  // flowers round the wall, squeezed toward the sides
  for (let k = 0; k < 9; k++) {
    const t = 0.18 + (k / 8) * (Math.PI - 0.36)
    const fx = x + Math.cos(t) * rx
    const fy = y + 40 + Math.sin(t) * ry
    flower(g, fx, fy, 11, k % 2 ? GOLD : RED, k, Math.max(0.25, Math.sin(t)), 1)
  }
  // the roundness: dark at both sides, a soft lamp highlight left of centre
  const wg = g.createLinearGradient(x - rx, 0, x + rx, 0)
  wg.addColorStop(0, 'rgba(20,10,4,0.55)')
  wg.addColorStop(0.25, 'rgba(255,240,210,0.10)')
  wg.addColorStop(0.38, 'rgba(255,246,226,0.22)')
  wg.addColorStop(0.55, 'rgba(0,0,0,0)')
  wg.addColorStop(1, 'rgba(20,10,4,0.6)')
  g.fillStyle = wg
  g.fillRect(x - rx, y - ry, rx * 2, 200)
  g.restore()
  if (lid === 'on') {
    drawLid(g, LID_ON.x, LID_ON.y, LID_ON.rx, LID_ON.ry, LID_ON.a, true)
    return
  }
  // the opening: the rolled rim, the lacquered inside, the things in it
  g.fillStyle = '#C9C2AE'
  g.beginPath()
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  g.fill()
  g.save()
  g.beginPath()
  g.ellipse(x, y, rx - 3, ry - 2, 0, 0, Math.PI * 2)
  g.clip()
  const ig = g.createLinearGradient(0, y - ry, 0, y + ry)
  ig.addColorStop(0, '#5C5444')
  ig.addColorStop(0.5, '#3A342A')
  ig.addColorStop(1, '#2A251E')
  g.fillStyle = ig
  g.fillRect(x - rx, y - ry, rx * 2, ry * 2)
  // the far inside wall, lit
  g.fillStyle = 'rgba(200,186,150,0.25)'
  g.beginPath()
  g.ellipse(x, y - 6, rx - 4, ry - 6, 0, Math.PI, 0)
  g.ellipse(x, y + 4, rx - 4, ry - 10, 0, 0, Math.PI, true)
  g.fill()
  contents(g)
  g.restore()
  // the rim's highlight (toward the lamp) and its shade
  g.strokeStyle = 'rgba(255,250,236,0.7)'
  g.lineWidth = 1.2
  g.beginPath()
  g.ellipse(x, y, rx - 1, ry - 0.8, 0, Math.PI * 0.95, Math.PI * 1.75)
  g.stroke()
  g.strokeStyle = 'rgba(60,50,40,0.6)'
  g.beginPath()
  g.ellipse(x, y, rx - 2.5, ry - 1.8, 0, Math.PI * 0.05, Math.PI * 0.8)
  g.stroke()
}

/** inside the tin: two spools, a card of buttons, a thimble, the end of a tape measure */
function contents(g: G) {
  // a card of buttons, tilted
  g.save()
  g.translate(32, 754)
  g.rotate(-0.18)
  g.fillStyle = 'rgba(0,0,0,0.35)'
  g.fillRect(-21, -9, 44, 22)
  g.fillStyle = '#E6DCC4'
  g.fillRect(-23, -12, 44, 22)
  for (let k = 0; k < 4; k++) {
    const bx = -15 + k * 10
    g.fillStyle = k % 2 ? '#3F5E7A' : '#8A5A3A'
    g.beginPath()
    g.ellipse(bx, -1, 3.8, 3.2, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = 'rgba(0,0,0,0.5)'
    g.fillRect(bx - 1.2, -2.2, 0.9, 0.9)
    g.fillRect(bx + 0.4, -2.2, 0.9, 0.9)
    g.fillRect(bx - 1.2, -0.4, 0.9, 0.9)
    g.fillRect(bx + 0.4, -0.4, 0.9, 0.9)
  }
  g.restore()
  // two spools lying down: green thread and white
  spoolLying(g, 86, 744, '#3E7A4E', 0.25)
  spoolLying(g, 112, 764, '#E9E2D2', -0.4)
  // a thimble: dimpled brass, standing
  const tx = 2
  const ty = 774
  const tg = g.createLinearGradient(tx - 8, 0, tx + 8, 0)
  tg.addColorStop(0, '#6A5428')
  tg.addColorStop(0.35, '#E3C27A')
  tg.addColorStop(1, '#5A4620')
  g.fillStyle = tg
  g.beginPath()
  g.moveTo(tx - 8, ty + 6)
  g.lineTo(tx - 6.5, ty - 8)
  g.quadraticCurveTo(tx, ty - 13, tx + 6.5, ty - 8)
  g.lineTo(tx + 8, ty + 6)
  g.closePath()
  g.fill()
  g.fillStyle = 'rgba(60,40,10,0.55)'
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) g.fillRect(tx - 5 + c * 3 + (r % 2) * 1.2, ty - 8 + r * 3.2, 1, 1)
  // the tape measure's end, over the rim toward the front: yellow, ticks without numbers, a metal tip
  g.save()
  g.translate(64, 784)
  g.rotate(0.12)
  g.fillStyle = '#E0C23E'
  g.fillRect(-30, -4, 60, 8)
  g.fillStyle = '#3A2E12'
  for (let k = 0; k < 30; k++) g.fillRect(-29 + k * 2, -4, 0.6, k % 5 === 0 ? 4 : 2)
  g.fillStyle = '#A9A9A4'
  g.fillRect(26, -4.5, 6, 9)
  g.restore()
}

function spoolLying(g: G, x: number, y: number, col: string, a: number) {
  g.save()
  g.translate(x, y)
  g.rotate(a)
  g.fillStyle = 'rgba(0,0,0,0.35)'
  g.fillRect(-12, -3, 26, 12)
  g.fillStyle = col
  g.fillRect(-10, -6, 20, 12)
  g.strokeStyle = 'rgba(0,0,0,0.18)'
  g.lineWidth = 0.6
  for (let k = -9; k < 10; k += 2) {
    g.beginPath()
    g.moveTo(k, -6)
    g.lineTo(k + 1, 6)
    g.stroke()
  }
  for (const ex of [-12, 12]) {
    g.fillStyle = '#A57B4E'
    g.beginPath()
    g.ellipse(ex, 0, 2.5, 8, 0, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = 'rgba(255,255,255,0.18)'
  g.fillRect(-10, -5, 20, 2.5)
  g.restore()
}

/** the button nobody sews on: four holes, horn grey-blue */
export function drawButton(g: G) {
  const { x, y, r } = BUTTON
  g.fillStyle = 'rgba(8,4,2,0.5)'
  g.beginPath()
  g.ellipse(x + 2.5, y + 2.5, r + 1, r * 0.7 + 1, 0, 0, Math.PI * 2)
  g.fill()
  const bg = g.createRadialGradient(x - 3, y - 3, 1, x, y, r)
  bg.addColorStop(0, '#8FA3B6')
  bg.addColorStop(0.6, '#5B7186')
  bg.addColorStop(1, '#3A4B5C')
  g.fillStyle = bg
  g.beginPath()
  g.ellipse(x, y, r, r * 0.72, 0, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = 'rgba(30,40,52,0.6)'
  g.lineWidth = 0.8
  g.beginPath()
  g.ellipse(x, y, r - 2.5, (r - 2.5) * 0.72, 0, 0, Math.PI * 2)
  g.stroke()
  g.fillStyle = '#1E1610'
  for (const [dx, dy] of [[-2, -1.5], [2, -1.5], [-2, 1.5], [2, 1.5]]) {
    g.beginPath()
    g.ellipse(x + dx, y + dy, 1, 0.75, 0, 0, Math.PI * 2)
    g.fill()
  }
}
