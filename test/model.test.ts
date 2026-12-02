// node --test test/  (Node 23+ strips the types). Reproduces the spec's clearance table and tremor row (section 3,
// computed 2026-12-03 by /tmp/agent-tasks/toys-batch8/calc/calc.mjs) and the pass test's four outcomes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { E, ROUNDS, Speed, amp, crossing, halfClear, isDouble, isRed, isTaboo, isTap, passTest, roundOf, spring } from '../src/model.ts'

test('the clearance table, clean and frayed, all fifteen needles', () => {
  const clean = [
    [15.5, 11.5, 8.5, 6.5, 4.5],
    [15.5, 11.5, 8.5, 6.5, 4.5],
    [11.5, 8.5, 6.5, 4.5, 3.0],
  ]
  const frayed = [
    [12.5, 8.5, 5.5, 3.5, 1.5],
    [12.5, 8.5, 5.5, 3.5, 1.5],
    [8.5, 5.5, 3.5, 1.5, 0],
  ]
  ROUNDS.forEach((r, i) => {
    assert.deepEqual(r.H.map((H) => halfClear(H, r.d, false)), clean[i])
    assert.deepEqual(r.H.map((H) => halfClear(H, r.d, true)), frayed[i])
  })
  assert.deepEqual(ROUNDS.map((r) => r.d), [5, 9, 3])
  assert.deepEqual(ROUNDS.map((r) => r.omega), [14, 14, 10])
  // round 4 is round 1 again
  assert.equal(roundOf(4), ROUNDS[0])
})

test('the tremor row', () => {
  assert.deepEqual([0, 60, 100, 200, 400, 800].map((v) => Math.round(amp(v) * 100) / 100), [1, 1.72, 2.2, 3.4, 5.8, 9])
  assert.equal(amp(5000), 9)
})

test('the pass test: pass, rim, shaft, over', () => {
  // round 1 needle 1: H 36, d 5
  assert.equal(passTest(E.y, 36, 5, false), 'pass')
  assert.equal(passTest(E.y + 15.5, 36, 5, false), 'pass')
  assert.equal(passTest(E.y - 15.5, 36, 5, false), 'pass')
  assert.equal(passTest(E.y + 15.6, 36, 5, false), 'rim')
  // frayed: d + 6
  assert.equal(passTest(E.y + 12.5, 36, 5, true), 'pass')
  assert.equal(passTest(E.y + 12.6, 36, 5, true), 'rim')
  // the rim reaches H / 2 + 6 = 24 either way
  assert.equal(passTest(E.y + 24, 36, 5, false), 'rim')
  assert.equal(passTest(E.y - 24, 36, 5, false), 'rim')
  assert.equal(passTest(E.y + 24.1, 36, 5, false), 'shaft')
  assert.equal(passTest(E.y - 24.1, 36, 5, false), 'over')
  // the last silk needle cannot be threaded frayed at all, but dead centre passes clean
  assert.equal(passTest(E.y, 9, 3, true), 'pass') // half-clearance 0: only exactly centred
  assert.equal(passTest(E.y + 0.01, 9, 3, true), 'rim')
  assert.equal(passTest(E.y + 3, 9, 3, false), 'pass')
  assert.equal(passTest(E.y + 3.01, 9, 3, false), 'rim')
  // the margin: needle 5 of round 1 at 100 px/s leaves 2.3 px for aim
  assert.equal(Math.round((halfClear(14, 5, false) - amp(100)) * 10) / 10, 2.3)
})

test('the crossing is found once, from the left only, with the y interpolated', () => {
  assert.equal(crossing(230, 240, 240, 260), 252)
  assert.equal(crossing(236, 250, 240, 250), null)
  assert.equal(crossing(240, 250, 230, 250), null)
  assert.equal(crossing(235.9, 250, 236, 250), 250)
})

test('the spring overshoots and settles (14 rad/s, damping 0.35)', () => {
  const p = { x: 0, y: 0 }
  const v = { x: 0, y: 0 }
  let peak = 0
  for (let i = 0; i < 60; i++) {
    spring(p, v, { x: 10, y: 0 }, 14, 1 / 60)
    peak = Math.max(peak, p.x)
  }
  // overshoot for zeta 0.35: exp(-pi zeta / sqrt(1 - zeta^2)) = 31 %
  assert.ok(peak > 12.6 && peak < 13.6, `peak ${peak}`)
  for (let i = 0; i < 240; i++) spring(p, v, { x: 10, y: 0 }, 14, 1 / 60)
  assert.ok(Math.abs(p.x - 10) < 0.01)
})

test('speed over 120 ms; taps; the date windows', () => {
  const s = new Speed()
  for (let t = 0; t <= 200; t += 10) s.add(t, 1)
  assert.equal(Math.round(s.v(200)), 108) // 13 samples in [80, 200] of 1 px over 0.12 s
  assert.equal(s.v(1000), 0)
  assert.ok(isTap(200, 8) && !isTap(201, 1) && !isTap(10, 8.1))
  assert.ok(isDouble(300, 20) && !isDouble(301, 0))
  const d = (s: string) => new Date(`${s}T12:00:00`)
  assert.ok(!isTaboo(d('2027-02-05')) && isTaboo(d('2027-02-06')) && isTaboo(d('2027-02-10')) && !isTaboo(d('2027-02-11')))
  assert.ok(!isRed(d('2027-02-04')) && isRed(d('2027-02-05')) && isRed(d('2027-02-12')) && !isRed(d('2027-02-13')))
})
