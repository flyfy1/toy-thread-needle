// Thread the Needle / 你眼神好 (thread.integ.life): a needle in a pincushion on Grandma's table. Bring the thread's end
// to the eye; the faster you move, the more it shakes. Grandma is a tag, never drawn.
import { useEffect, useRef, useState } from 'react'
import { MoreMenu } from './components/MoreMenu'
import { applyMeta, t, type Key } from './i18n'
import { type GameApi, sceneToScreen, startGame, today } from './game'
import { isRed, isTaboo } from './model'
import { landing, live, offer, peakEvery, sharePeak, trackLanding } from './share'
import { act, startAnalytics, track } from './analytics'
import { sound } from './sound'

let booted = false

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const OG = SHOT === 'og'
/** shots that show the interface */
const UI = !SHOT || ['eye', 'through', 'fray', 'small', 'yarn', 'row', 'tags', 'taboo', 'button'].includes(SHOT)
const DATE = today()
const TABOO = isTaboo(DATE) && SHOT !== 'eye'
const RED = isRed(DATE)
/** the sender's needles threaded (?q=), for a recipient only: cards.ts threadRival, copied so the main bundle does not
 *  pull in cards.ts. Anything not ^\d{1,3}$ is ignored. Never sent to GA. */
const RIVAL: number | null = (() => {
  if (!landing.recipient && SHOT !== 'rival') return null
  const m = /^\d{1,3}$/.exec(Q.get('q') || '')
  return m ? Number(m[0]) : null
})()

const num = (k: string) => {
  try {
    return Number(localStorage.getItem(k)) || 0
  } catch {
    return 0
  }
}

type Line = { text: string; id: number; ms: number }
/** a tag: Grandma's (her name in her red) or plain */
type TagLine = Line & { gma: boolean }

/** Grandma's paper tag: cream, dark ink, 14 px, upright; her name in red */
function GTag({ tag }: { tag: TagLine }) {
  const [on, setOn] = useState(true)
  useEffect(() => {
    const tm = window.setTimeout(() => setOn(false), tag.ms - 700)
    return () => window.clearTimeout(tm)
  }, [tag])
  return (
    <div className={`w-fit max-w-[min(366px,calc(100vw-24px))] text-balance rounded-md bg-[#FFF8EA] px-2.5 py-[6px] text-[14px] leading-snug text-[#3A2A1C] shadow-[0_6px_16px_rgba(0,0,0,.4)] transition-opacity duration-700 ${on ? 'opacity-100' : 'opacity-0'}`}>
      {tag.gma && <span className="font-semibold text-[#A3221B]">{t('thread_gma')}</span>}
      {tag.text}
    </div>
  )
}

/** the first-load hint, in the empty table left of the needle (scene x 40..218, y 372): a centred hint would cross the
 *  needle's shaft, which runs the height of the screen. Placed through the scene's own layout (game.ts). */
function SceneHint({ text, hidden }: { text: string; hidden: boolean }) {
  const [left, top] = sceneToScreen(40, 372)
  const [right] = sceneToScreen(218, 372)
  return (
    <div
      style={{ left: Math.max(12, left), top, width: right - Math.max(12, left) }}
      className={`pointer-events-none fixed z-10 transition-opacity duration-700 select-none ${hidden ? 'opacity-0' : 'animate-pulse opacity-100'}`}
    >
      <p className="text-[15px] leading-snug tracking-[0.06em] text-white/70 [word-break:auto-phrase]" style={{ textShadow: '0 1px 6px rgba(0,0,0,.6)' }}>
        {text.split(' · ').map((part, i) => (
          <span key={i} className="block">
            {part}
          </span>
        ))}
      </p>
    </div>
  )
}

const DARK_PILL = 'inline-flex min-h-[40px] items-center gap-2 rounded-full border border-white/20 bg-black/25 px-[14px] text-sm font-medium leading-none text-white/85 backdrop-blur-md'

export default function App() {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<GameApi | null>(null)
  const [touched, setTouched] = useState(false)
  const [line, setLine] = useState<Line | null>(null)
  const [tags, setTags] = useState<TagLine[]>([])
  const [card, setCard] = useState('')
  const st = useRef({ n: SHOT ? 7 : num('thread.n'), f: SHOT ? 0 : num('thread.f'), o: SHOT ? 0 : num('thread.o') })
  const [n, setN] = useState(st.current.n)

  useEffect(() => {
    applyMeta('thread')
    const s = st.current
    const queue: Line[] = []
    let busyUntil = 0
    let timer = 0
    const show = (text: string, ms = 3200) => {
      if (SHOT) return setLine({ text, id: performance.now() + Math.random(), ms: 60000 })
      queue.push({ text, id: performance.now() + Math.random(), ms })
      pump()
    }
    const pump = () => {
      const now = performance.now()
      if (now < busyUntil || !queue.length) return
      const l = queue.shift()!
      busyUntil = now + l.ms
      setLine(l)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        setLine(null)
        busyUntil = 0
        pump()
      }, l.ms)
    }
    /** Grandma's tags (at most two at once, the newest last) */
    const say = (text: string, gma = true, ms = 4600) => {
      const tag = { text, gma, id: performance.now() + Math.random(), ms: SHOT ? 600000 : ms }
      setTags((x) => [...x.filter((y) => y.text !== text).slice(-1), tag])
      if (!SHOT) window.setTimeout(() => setTags((x) => x.filter((y) => y.id !== tag.id)), tag.ms)
    }
    const once = new Set<string>()
    const oneLine = (key: Key, asTag = false, gma = true) => {
      if (once.has(key)) return false
      once.add(key)
      if (asTag) say(t(key), gma)
      else show(t(key))
      return true
    }
    const save = (k: string, v: number) => {
      if (SHOT) return
      try {
        localStorage.setItem(k, String(v))
      } catch {
        /* private mode */
      }
    }
    const visit = { passes: 0, rims: 0, twists: 0, firstTryPeak: false }
    /** the card's numbers: needles threaded, frayed ends, first-try passes (all on this device) */
    const data = () => ({ n: s.n, f: s.f, o: s.o })
    const peak = (first: boolean, k = 0) => {
      if (SHOT || !api.current) return
      const p = { snap: api.current.snapshot(), data: data() }
      if (first) sharePeak('thread', p)
      else peakEvery('thread', k, p)
    }
    // once per page (StrictMode runs this effect twice in development)
    if (!SHOT && !booted) {
      booted = true
      startAnalytics('thread')
      // the ?q= number is the sender's and stays out of GA
      trackLanding({})
      if (TABOO) track('taboo', { opened: 0 })
    }
    let idle = 0
    const armIdle = () => {
      window.clearTimeout(idle)
      if (!SHOT) idle = window.setTimeout(() => oneLine('thread_g13'), 20000)
    }

    const g = startGame(
      host.current!,
      {
        onReady: () => {
          if (SHOT === 'card') {
            void import('./card').then(async (m) => {
              const cd = await m.makeCard('thread', { snap: g.snapshot(), data: { n: 12, f: 4, o: 3 } })
              setCard(cd.url)
              document.body.dataset.ready = '1'
            })
            return
          }
          if (SHOT === 'tags') {
            say(t('thread_g1'))
            say(t('thread_g4'))
          } else if (SHOT === 'taboo') say(t('thread_taboo'))
          else if (SHOT === 'fray') show(t('thread_g3'))
          else if (SHOT === 'yarn') show(t('thread_g12'))
          else if (SHOT === 'eye' || SHOT === 'row') say(t(RED ? 'thread_g1red' : 'thread_g1'))
          document.body.dataset.ready = '1'
        },
        onFirst() {
          setTouched(true)
        },
        onTouch() {
          armIdle()
        },
        onPass(p) {
          s.n++
          visit.passes++
          save('thread.n', s.n)
          if (p.tries === 1) {
            s.o++
            save('thread.o', s.o)
          }
          setN(s.n)
          if (!oneLine('thread_g2', true) && p.quick) oneLine('thread_g6')
          if (!SHOT) {
            act('thread')
            track('thread_pass', { round: p.round, needle: p.needle, tries: p.tries, ms: Math.min(600000, p.ms), frayed: p.frayed ? 1 : 0 })
          }
          // the card's picture is taken 0.2 s after the pass: the peak waits for it. Peaks: the first first-try pass
          // at needle 4 or 5; the end of a round (onRoundDone); otherwise every so often
          const firstTry = p.tries === 1 && p.needle >= 4 && !visit.firstTryPeak
          if (firstTry) visit.firstTryPeak = true
          const k = visit.passes
          // the fifth needle ends the round, which is its own peak (onRoundDone)
          if (p.needle === 5) return
          window.setTimeout(() => (firstTry ? peak(true) : peak(false, k)), 260)
        },
        onRim(r, nd, here) {
          s.f++
          visit.rims++
          save('thread.f', s.f)
          oneLine('thread_g3')
          if (here === 3 && oneLine('thread_g4', true)) window.setTimeout(() => show(t('thread_g4b')), 2000)
          if (!SHOT) {
            act('fray')
            track('rim', { round: r, needle: nd })
          }
        },
        onTwist(how) {
          visit.twists++
          if (!SHOT) {
            act('twist')
            track('twist', { how })
          }
        },
        onOver(k) {
          if (k === 3) oneLine('thread_g11')
        },
        onNerves() {
          oneLine('thread_g5')
        },
        onNext(round, needle) {
          if (round === 2 && needle === 1) oneLine('thread_g12')
        },
        onRoundDone(round, ms, rims) {
          if (round === 1 || round === 4) {
            // after line 7 the button lies on the table
            if (oneLine('thread_g7', true)) window.setTimeout(() => api.current?.showButton(), 600)
          }
          if (round === 2) oneLine('thread_g8', true)
          if (round === 3) oneLine('thread_g9', true)
          if (!SHOT) track('round_done', { round, ms: Math.min(3600000, ms), rims })
          // the round's end is a peak (the picture is the last pass, taken 0.2 s after it)
          peak(true)
        },
        onTap(what) {
          // the portals: portals.ts counts the taps (the second tap on the tin offers crunch; on the cushion, squish)
          if (what === 'tin') {
            if (oneLine('thread_g10') && !SHOT) track('tin')
            if (!SHOT) offer('thread', 'tin', () => api.current?.tinAt() ?? null, 300)
          }
          if (what === 'cushion' && !SHOT) offer('thread', 'cushion', () => api.current?.cushionAt() ?? null, 300)
          if (what === 'button') show(t('thread_button'))
        },
        onOpened() {
          show(t('thread_opened'))
          if (!SHOT) track('taboo', { opened: 1 })
        },
      },
      t('thread_twist'),
    )
    api.current = g
    // a recipient: how many the sender threaded (not Grandma's own line, so no red name)
    if (RIVAL !== null) window.setTimeout(() => say(t('thread_rival', { q: RIVAL }), false, 6500), SHOT ? 0 : 400)
    if (!SHOT) {
      if (TABOO) window.setTimeout(() => say(t('thread_taboo')), 500)
      else window.setTimeout(() => oneLine(RED ? 'thread_g1red' : 'thread_g1', true), 500)
      armIdle()
      live.data = data
      live.snap = () => api.current?.snapshot() ?? null
      // the audio context costs ~100 ms to create: do it while idle, not on the first touch
      const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: object) => number }).requestIdleCallback
      if (ric) ric(() => sound.prewarm(), { timeout: 1500 })
      else window.setTimeout(() => sound.prewarm(), 600)
    }
    // the session, on leaving: once per new count
    let sent = ''
    const onVis = () => {
      if (SHOT || document.visibilityState !== 'hidden' || !(visit.passes || visit.rims || visit.twists)) return
      const key = `${visit.passes}|${visit.rims}|${visit.twists}`
      if (key === sent) return
      sent = key
      track('session_thread', { passes: visit.passes, rims: visit.rims, twists: visit.twists })
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(idle)
      document.removeEventListener('visibilitychange', onVis)
      g.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      <div ref={host} />
      {UI && (
        <div className="pointer-events-none fixed left-3 top-3 z-10 select-none">
          <span className={`${DARK_PILL} tabular-nums`}>{t('thread_count', { n })}</span>
        </div>
      )}
      {!OG && (tags.length > 0 || line) && (
        <div className="pointer-events-none fixed left-3 top-[64px] z-10 flex flex-col items-start gap-1.5 select-none">
          {tags.map((tg) => (
            <GTag key={tg.id} tag={tg} />
          ))}
          {line && (
            <div key={line.id} style={SHOT ? { animation: 'none' } : { animationDuration: `${line.ms}ms` }} className="thread-line">
              <span className="block max-w-[212px] rounded-2xl bg-[#1E140D]/82 px-3.5 py-1.5 text-[15px] font-medium leading-snug tracking-wide text-[#FBF3E4] shadow-[0_4px_14px_rgba(0,0,0,.3)] backdrop-blur-sm">{line.text}</span>
            </div>
          )}
        </div>
      )}
      {(!SHOT || Q.has('hint')) && <SceneHint text={t('hint_thread')} hidden={touched} />}
      {OG && (
        <div className="pointer-events-none fixed left-[7%] top-1/2 flex w-[38%] -translate-y-1/2 flex-col justify-center gap-3 rounded-3xl bg-[#FFF8EA]/95 px-[3%] py-9 text-[#3A2A1C] shadow-[0_10px_30px_rgba(0,0,0,.4)]">
          <div className="text-[66px] font-extrabold leading-none tracking-tight">{t('name_thread')}</div>
          <div className="max-w-[18ch] text-[26px] leading-snug text-[#3A2A1C]/85">
            <span className="font-semibold text-[#A3221B]">{t('thread_gma')}</span>
            {t('thread_g1')}
          </div>
          <div className="mt-2 font-mono text-[18px] text-[#A3221B]">thread.integ.life</div>
        </div>
      )}
      {card && <img src={card} alt="" className="fixed inset-0 z-30 m-auto max-h-full max-w-full bg-[#2E2018] object-contain" />}
      {UI && <MoreMenu current="thread" />}
    </>
  )
}
