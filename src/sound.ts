// Thread the Needle's sound (spec section 6), synthesised with the shared AudioEngine. Starting recipes: the rim's
// 叮, the steel's whisper, the pass tick and the 80 ms of silence after it, the pull-through ticks closing up into a
// zip, the twist, the needle into the cushion, the tin lid. Haptics on Android: pass 6 ms, rim 12, each tick 2.
import { audio } from './engine/AudioEngine'
import { haptic } from './engine/juice'

/** silent while hidden, and in the scripted stills */
const STILL = new URLSearchParams(location.search).has('shot')
const quiet = () => STILL || document.hidden

export const sound = {
  unlock() {
    audio.unlock()
  },
  prewarm() {
    if (STILL) return
    audio.prewarm()
  },
  /** 叮: sines at 3.1 and 4.7 kHz, 180 ms */
  rim() {
    if (quiet()) return
    audio.tone({ freq: 3100, type: 'sine', dur: 0.18, gain: 0.06, attack: 0.001 })
    audio.tone({ freq: 4700, type: 'sine', dur: 0.14, gain: 0.04, attack: 0.001 })
    haptic(12)
  },
  /** sliding off the steel: 30 ms of noise at 5 kHz */
  shaft() {
    if (quiet()) return
    audio.noise({ dur: 0.03, gain: 0.02, filter: 'bandpass', freq: 5000, q: 3, attack: 0.002 })
  },
  /** through: a soft 40 ms tick at 1.2 kHz, then nothing for 80 ms (nothing else is scheduled in it) */
  pass() {
    if (quiet()) return
    audio.tone({ freq: 1200, type: 'triangle', dur: 0.04, gain: 0.07, attack: 0.002 })
    haptic(6)
  },
  /** a pull-through tick: 6 ms of noise at 2.8 kHz */
  tick() {
    if (quiet()) return
    audio.noise({ dur: 0.006, gain: 0.09, filter: 'bandpass', freq: 2800, q: 4, attack: 0.0005 })
    haptic(2)
  },
  /** the rest runs through by itself: ticks closing up into a 0.45 s zip rising from 2 to 4 kHz */
  zip() {
    if (quiet()) return
    let t = 0.08
    let gap = 0.05
    while (t < 0.45) {
      const f = 2000 + (t / 0.45) * 2000
      audio.noise({ dur: 0.006, gain: 0.08, filter: 'bandpass', freq: f, q: 4, attack: 0.0005, delay: t })
      t += gap
      gap = Math.max(0.012, gap * 0.82)
    }
    audio.noise({ dur: 0.3, gain: 0.025, filter: 'bandpass', freq: 3200, freqEnd: 4000, q: 1.5, attack: 0.1, delay: 0.15 })
  },
  /** the twist: three 10 ms ticks, 40 ms apart, at 900 Hz */
  twist() {
    if (quiet()) return
    for (let k = 0; k < 3; k++) audio.tone({ freq: 900, type: 'triangle', dur: 0.01, gain: 0.06, attack: 0.001, delay: k * 0.04 })
  },
  /** the needle into the cushion: a 50 ms thud, noise low-passed at 300 Hz */
  thud() {
    if (quiet()) return
    audio.noise({ dur: 0.05, gain: 0.2, filter: 'lowpass', freq: 300, q: 0.7, attack: 0.003 })
  },
  /** the tin lid: 120 ms of metal, 620 and 1480 Hz with a scrape */
  lid() {
    if (quiet()) return
    audio.tone({ freq: 620, type: 'sine', dur: 0.12, gain: 0.05, attack: 0.002 })
    audio.tone({ freq: 1480, type: 'sine', dur: 0.1, gain: 0.03, attack: 0.002 })
    audio.noise({ dur: 0.12, gain: 0.03, filter: 'bandpass', freq: 2400, q: 1.2, attack: 0.01 })
  },
}
