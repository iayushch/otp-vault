import './otp-vault.css'
import { useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import gsap from 'gsap'
import { StarloomMark } from './lib/StarloomLogo'
import { Vault } from './Vault'
import * as C from './choreography'
import { Swap } from './Swap'
import { LENGTH } from './layout'
import { SPRINGS, springDuration, springEase } from './spring'
import { MAX_ATTEMPTS, resendCode, resetCodeService, verifyCode, type VerifyResult } from './service'
import { play, preload, type SoundName } from './sound'

export interface OtpVaultHandle {
  focus(): void
  typeDigit(digit: string): void
  backspace(): void
  /** Paste a code (separators are ignored): the figures go in one after another. */
  paste(text: string): void
  submit(): void
  reset(): void
}

export interface OtpVaultProps {
  ref?: Ref<OtpVaultHandle>
  theme?: 'light' | 'dark'
  /** The colour of the ring while a code is entered and checked. */
  accent?: string
  /** Where the code was sent, shown under the title. */
  destination?: string
  /** Seconds before a new code can be requested. */
  resendAfter?: number
  /** Tries a code gets. */
  attempts?: number
  autoFocus?: boolean
  /** Fill the parent (a whole phone screen) instead of drawing a card. */
  fill?: boolean
  sound?: boolean
  verify?: (code: string) => Promise<VerifyResult>
  resend?: () => Promise<void>
  /** Fires the moment the server answers. */
  onResult?: (result: VerifyResult) => void
  /** Fires as the door starts to open ('success') or the wheel jams ('error'): play a haptic here. */
  onFeedback?: (kind: 'success' | 'error') => void
  /** Fires once the vault is open and the card is on screen: navigate from here, so the animation is never cut off. */
  onVerified?: (code: string) => void
  /** The Continue button. Without it, Continue starts over. */
  onContinue?: () => void
}

type Stage = 'entry' | 'checking' | 'verified' | 'locked'
type Notice =
  | { kind: 'none' }
  | { kind: 'checking' }
  | { kind: 'wrong'; code: string; left: number }
  | { kind: 'locked' }
  | { kind: 'offline' }
  | { kind: 'sending' }
  | { kind: 'sent' }
  | { kind: 'resendFailed' }

const OK = { light: '#12B76A', dark: '#2BE38B' }
const ERR = { light: '#E5374A', dark: '#FF4D5E' }

/** Any CSS colour → #rrggbb. Falls back to the default cyan. */
function toHex(color: string, fallback = '#22D3EE') {
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) return color
  if (typeof document === 'undefined') return fallback
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return fallback
  const probe = '#010203'
  ctx.fillStyle = probe
  ctx.fillStyle = color
  const v = String(ctx.fillStyle)
  if (v === probe) return fallback
  if (v.startsWith('#')) return v
  const n = v.match(/\d+(\.\d+)?/g)
  return n && n.length >= 3 ? '#' + n.slice(0, 3).map((c) => Math.round(Number(c)).toString(16).padStart(2, '0')).join('') : fallback
}

/** The code inside pasted text: "Your code is 482 916" → 482916; otherwise every digit, in order. */
function extractCode(text: string) {
  const grouped = text.match(/(?<!\d)(\d{3})[\s-]?(\d{3})(?!\d)/)
  return grouped ? grouped[1] + grouped[2] : text.replace(/\D/g, '')
}

function useReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)'
  const [reduce, setReduce] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches)
  useEffect(() => {
    const m = window.matchMedia?.(query)
    if (!m) return
    const on = () => setReduce(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return reduce
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const NOTES = ['note-1', 'note-2', 'note-3', 'note-4', 'note-5', 'note-6'] as const
const DROPS = ['drop-1', 'drop-2', 'drop-3', 'drop-4', 'drop-5', 'drop-6'] as const
const popEase = springEase(SPRINGS.pop)
const POP_T = springDuration(SPRINGS.pop)

export function OtpVault({
  ref,
  theme = 'dark',
  accent = '#22D3EE',
  destination = '+91 98••• ••821',
  resendAfter = 30,
  attempts = MAX_ATTEMPTS,
  autoFocus = false,
  fill = false,
  sound = true,
  verify = verifyCode,
  resend = resendCode,
  onResult,
  onFeedback,
  onVerified,
  onContinue,
}: OtpVaultProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const continueRef = useRef<HTMLButtonElement>(null)
  const rig = useRef<C.Rig | null>(null)
  const reduce = useReducedMotion()

  const [code, setCode] = useState('')
  /** What the boxes show: the code, or a rejected code while its figures drop out. */
  const [shown, setShown] = useState('')
  const [stage, setStage] = useState<Stage>('entry')
  const [notice, setNotice] = useState<Notice>({ kind: 'none' })
  const [left, setLeft] = useState(attempts)
  const [verified, setVerified] = useState(false)
  const [denied, setDenied] = useState(false)
  const [done, setDone] = useState(false)
  const [focused, setFocused] = useState(false)
  const [announce, setAnnounce] = useState('')
  const [secondsLeft, setSecondsLeft] = useState(resendAfter)

  const codeRef = useRef('')
  const stageRef = useRef<Stage>('entry')
  const leftRef = useRef(attempts)
  const focusedRef = useRef(false)
  /** Typed on a real keyboard: then focus follows the flow to Continue; taps and paste keep it calm. */
  const keyboardRef = useRef(false)
  const runRef = useRef(0)
  const busyUntil = useRef(0)
  const live = useRef<gsap.core.Animation[]>([])
  const deadline = useRef(0)
  const sendingRef = useRef(false)
  const [sending, setSending] = useState(false)
  /** Focus the input once React has re-enabled it (a disabled input cannot take focus). */
  const focusAfterCommit = useRef(false)
  const soundRef = useRef(sound)
  soundRef.current = sound

  const idle = useMemo(() => toHex(accent), [accent])
  const colors = useMemo(() => ({ idle, ok: OK[theme], err: ERR[theme] }), [idle, theme])
  if (rig.current) rig.current.colors = colors

  const now = () => gsap.globalTimeline.time()
  const track = <T extends gsap.core.Animation>(a: T) => {
    live.current.push(a)
    if (live.current.length > 120) live.current = live.current.filter((x) => x.isActive() || x.progress() < 1)
    return a
  }
  const at = (time: number, fn: () => void) => track(gsap.timeline().call(fn, [], Math.max(0, time - now())))
  const sfx = (name: SoundName, volume = 1) => {
    if (soundRef.current) play(name, volume)
  }
  const setStageNow = (s: Stage) => {
    stageRef.current = s
    setStage(s)
  }
  const setLeftNow = (n: number) => {
    leftRef.current = n
    setLeft(n)
  }
  const parts = (name: string) => Array.from(rootRef.current?.querySelectorAll<HTMLElement>(`[data-part="${name}"]`) ?? [])

  /** Everything outside the vault drawing back to its resting look. */
  function restHtml() {
    const html = ['box', 'figure', 'row', 'bracket', 'laser', 'scan', 'card', 'tile', 'bar', 'shield', 'continue', 'vault-glow', 'actions'].flatMap(parts)
    gsap.killTweensOf(html)
    gsap.set(html, { clearProps: 'all' })
    gsap.set(parts('tick'), { attr: { 'stroke-dashoffset': 1 } })
  }

  /* ------------------------------------------------------------------ mount */
  useLayoutEffect(() => {
    const r = new C.Rig(rootRef.current!, colors)
    rig.current = r
    r.rest()
    restHtml()
    // the mock keeps its attempts in module state: every fresh mount starts with all of them
    if (verify === verifyCode) resetCodeService()
    // the screen opens with the vault arming itself
    track(C.arm(r, (k) => sfx('click', 0.5 + k * 0.04), reduce))
    return () => {
      // a request still in flight must not call back into an unmounted screen
      runRef.current++
      live.current.forEach((a) => a.kill())
      live.current = []
      gsap.killTweensOf(r)
      rig.current = null
    }
  }, [])

  useLayoutEffect(() => {
    if (focusAfterCommit.current && stage === 'entry') {
      focusAfterCommit.current = false
      focusInput()
    }
  }, [stage])

  useEffect(() => {
    if (sound) preload()
  }, [sound])

  useEffect(() => {
    if (autoFocus) focusInput()
  }, [])

  /* -------------------------------------------------------------- countdown */
  const restartCountdown = () => {
    deadline.current = Date.now() + resendAfter * 1000
    setSecondsLeft(resendAfter)
  }
  useEffect(() => {
    restartCountdown()
    const id = window.setInterval(() => {
      const s = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000))
      setSecondsLeft((prev) => (prev === s ? prev : s))
    }, 200)
    return () => window.clearInterval(id)
  }, [resendAfter])

  /* ----------------------------------------------------------------- focus */
  function setFocus(on: boolean) {
    focusedRef.current = on
    setFocused(on)
  }

  function focusInput() {
    if (stageRef.current !== 'entry') return
    setFocus(true)
    inputRef.current?.focus({ preventScroll: true })
  }

  /** Paste and Resend belong to typing: they step back while the vault works. */
  function showActions(on: boolean) {
    gsap.to(parts('actions'), { opacity: on ? 1 : 0, duration: on ? 0.25 : 0.16, ease: 'power1.out', overwrite: 'auto' })
  }

  /* --------------------------------------------------------------- the code */
  function apply(raw: string, opts: { run?: boolean } = {}) {
    if (stageRef.current !== 'entry') return
    const r = rig.current
    if (!r) return
    const next = raw.replace(/\D/g, '').slice(0, LENGTH)
    const prev = codeRef.current
    if (next === prev) return

    let same = 0
    while (same < prev.length && same < next.length && prev[same] === next[same]) same++
    const run = opts.run ?? next.length - prev.length > 1

    // figures that are gone: their arcs go dark and the dial goes back, last one first
    for (let i = prev.length - 1; i >= Math.max(same, next.length); i--) {
      track(C.unfigure(r, i, i > 0 ? Number(next[i - 1] ?? prev[i - 1]) : 0, reduce))
    }
    if (next.length < prev.length) sfx(DROPS[next.length], 0.8)
    // new figures: at once for a key, one after another for a pasted code
    const figures = parts('figure')
    const boxes = parts('box')
    for (let i = same; i < next.length; i++) {
      const delay = run ? (i - same) * C.PASTE_GAP : 0
      track(C.figure(r, i, Number(next[i]), delay, reduce))
      if (!reduce) {
        track(gsap.fromTo(figures[i], { opacity: 0, y: 12, scale: 0.4 }, { opacity: 1, y: 0, scale: 1, duration: POP_T, ease: popEase, delay }))
        track(gsap.fromTo(boxes[i], { '--flash': 1 }, { '--flash': 0, duration: 0.6, ease: 'power2.out', delay }))
      }
      at(now() + delay, () => sfx(NOTES[i]))
    }
    busyUntil.current = now() + C.arrival(run)

    codeRef.current = next
    setCode(next)
    setShown(next)
    setNotice((n) => (n.kind === 'wrong' || n.kind === 'offline' || n.kind === 'sent' || n.kind === 'resendFailed' ? { kind: 'none' } : n))
    if (next.length === LENGTH) void submit()
  }

  async function submit() {
    const r = rig.current
    const current = codeRef.current
    if (!r || current.length < LENGTH || stageRef.current !== 'entry') return
    const run = ++runRef.current
    const hadFocus = focusedRef.current
    setStageNow('checking')
    setNotice({ kind: 'checking' })
    setAnnounce('Checking the code')
    showActions(false)
    // the field lets go while the vault works: on a phone the keyboard leaves and the vault takes the room
    at(now() + 0.12, () => run === runRef.current && inputRef.current?.blur())

    let answered = false
    let result: VerifyResult | null = null
    let tries = 0

    /** The answer is shown on the lap after it arrives, so every reading plays out whole. */
    const present = () => {
      if (!result) {
        // no answer (network): the vault lets go, the code stays, offer a retry
        track(C.release(r))
        setStageNow('entry')
        setNotice({ kind: 'offline' })
        setAnnounce('Couldn’t check the code. Try again.')
        showActions(true)
        if (hadFocus) focusInput()
        return
      }

      if (result.ok) {
        setStageNow('verified')
        setAnnounce('Code verified. Vault open.')
        track(
          C.success(
            r,
            {
              onVerdict: () => {
                sfx('click')
                setVerified(true)
                setNotice({ kind: 'none' })
              },
              onBolt: (k) => sfx('click', 0.55 + k * 0.05),
              onWheel: () => sfx('whoosh'),
              onShackle: () => sfx('land'),
              onOpen: () => {
                sfx('rumble')
                sfx('bloom', 0.8)
                feedback('success')
              },
              onCard: () => sfx('land', 0.6),
              onTick: () => sfx('note-home'),
              onActions: () => {
                sfx('pop')
                setDone(true)
                const row = parts('continue')
                gsap.fromTo(row, { opacity: 0 }, { opacity: 1, duration: 0.22, ease: 'power1.out' })
                if (!reduce) gsap.fromTo(row, { y: 18 }, { y: 0, duration: springDuration(SPRINGS.rise), ease: springEase(SPRINGS.rise) })
              },
              onDone: () => {
                if (keyboardRef.current) continueRef.current?.focus({ preventScroll: true })
                onVerified?.(current)
              },
            },
            reduce,
          ),
        )
        return
      }

      // wrong code: the value is gone and the try is spent now; the vault shows it
      const remaining = Math.max(0, result.attemptsLeft)
      codeRef.current = ''
      setCode('')
      setAnnounce(remaining > 0 ? `Incorrect code. ${remaining} ${remaining === 1 ? 'try' : 'tries'} left.` : 'Too many tries. Get a new code.')
      track(
        C.failure(
          r,
          remaining > 0,
          {
            onVerdict: () => {
              sfx('click')
              setDenied(true)
              setNotice(remaining > 0 ? { kind: 'wrong', code: current, left: remaining } : { kind: 'locked' })
            },
            onJam: () => {
              sfx('clunk')
              sfx('no')
              feedback('error')
            },
            onClear: () => sfx('whoosh', 0.6),
            onCleared: () => {
              setShown('')
              gsap.set(parts('figure'), { clearProps: 'all' })
              setLeftNow(remaining)
            },
            onReady: () => {
              setDenied(false)
              setStageNow(remaining > 0 ? 'entry' : 'locked')
              showActions(true)
              if (remaining > 0 && hadFocus) focusAfterCommit.current = true
            },
          },
          reduce,
        ),
      )
    }

    // waiting: once the code is in, a reading every lap until the answer is there
    const beat = () => {
      if (run !== runRef.current) return
      if (answered && tries > 0) {
        present()
        return
      }
      tries++
      track(C.reading(r, tries, reduce))
      if (!reduce) sfx('click', 0.35)
      at(now() + C.TRY, beat)
    }
    at(Math.max(now(), busyUntil.current), () => {
      if (run !== runRef.current) return
      track(C.grip(r, reduce))
      at(now() + C.GRIP, beat)
    })

    try {
      result = await verify(current)
    } catch {
      result = null
    }
    if (run !== runRef.current) return
    answered = true
    if (result) {
      try {
        onResult?.(result)
      } catch (err) {
        console.error(err)
      }
    }
  }

  function feedback(kind: 'success' | 'error') {
    try {
      onFeedback?.(kind)
    } catch (err) {
      console.error(err)
    }
  }

  /* ---------------------------------------------------------------- actions */
  async function pasteFromClipboard() {
    try {
      const text = await navigator.clipboard.readText()
      pasteText(text)
    } catch {
      focusInput()
    }
  }

  function pasteText(text: string) {
    const digits = extractCode(text)
    if (!focusedRef.current) focusInput()
    apply(digits.length >= LENGTH ? digits : codeRef.current + digits, { run: true })
  }

  async function doResend() {
    if (sendingRef.current || secondsLeft > 0 || stageRef.current === 'verified' || stageRef.current === 'checking') return
    sendingRef.current = true
    setSending(true)
    const run = runRef.current
    setNotice({ kind: 'sending' })
    let sent = true
    try {
      await resend()
    } catch {
      sent = false
    } finally {
      sendingRef.current = false
      setSending(false)
    }
    // a code submitted (or a reset) meanwhile owns the status line now
    if (run !== runRef.current) {
      if (sent) restartCountdown()
      return
    }
    if (!sent) {
      setNotice({ kind: 'resendFailed' })
      setAnnounce('Couldn’t send a new code. Try again.')
      return
    }
    restartCountdown()
    setNotice({ kind: 'sent' })
    setAnnounce('New code sent')
    // a new code comes with all its tries: the vault re-arms
    const r = rig.current
    if (r && leftRef.current !== attempts) {
      setLeftNow(attempts)
      r.rest()
      track(C.arm(r, (k) => sfx('click', 0.5 + k * 0.04), reduce))
    }
    if (stageRef.current === 'locked') {
      focusAfterCommit.current = true
      setStageNow('entry')
    }
  }

  function reset(opts: { refocus?: boolean } = {}) {
    runRef.current++
    live.current.forEach((a) => a.kill())
    live.current = []
    const r = rig.current
    r?.rest()
    restHtml()
    busyUntil.current = 0
    codeRef.current = ''
    setCode('')
    setShown('')
    setStageNow('entry')
    setNotice({ kind: 'none' })
    setLeftNow(attempts)
    setVerified(false)
    setDenied(false)
    setDone(false)
    setAnnounce('')
    if (verify === verifyCode) resetCodeService()
    restartCountdown()
    if (r) track(C.arm(r, (k) => sfx('click', 0.5 + k * 0.04), reduce))
    // the caret only shows for an input that really has focus (or gets it back once React re-enables it)
    setFocus(document.activeElement === inputRef.current)
    if (opts.refocus) focusAfterCommit.current = true
  }

  useImperativeHandle(ref, () => ({
    focus: focusInput,
    typeDigit: (d) => {
      if (!focusedRef.current) focusInput()
      apply(codeRef.current + d)
    },
    backspace: () => apply(codeRef.current.slice(0, -1)),
    paste: pasteText,
    submit: () => void submit(),
    reset: () => reset(),
  }))

  /* ------------------------------------------------------------------- copy */
  const tries = (n: number) => `${n} ${n === 1 ? 'try' : 'tries'} left`
  let noticeKey: string = notice.kind
  let noticeNode: ReactNode = (
    <>
      Sent to <span className="vlt__dest">{destination}</span>
    </>
  )
  switch (notice.kind) {
    case 'checking':
      noticeNode = 'Authenticating…'
      break
    case 'wrong':
      noticeKey = `wrong-${notice.left}`
      noticeNode = (
        <>
          <span className="vlt__struck">
            {notice.code.slice(0, 3)} {notice.code.slice(3)}
          </span>{' '}
          <span className="vlt__err">didn’t match · {tries(notice.left)}</span>
        </>
      )
      break
    case 'locked':
      noticeNode = <span className="vlt__err">Vault locked · Get a new code</span>
      break
    case 'offline':
      noticeNode = (
        <>
          Couldn’t check the code ·{' '}
          <button type="button" className="vlt__inline" onClick={() => void submit()}>
            Try again
          </button>
        </>
      )
      break
    case 'sending':
      noticeNode = 'Sending a new code…'
      break
    case 'sent':
      noticeNode = 'New code sent'
      break
    case 'resendFailed':
      noticeNode = (
        <>
          Couldn’t send a new code ·{' '}
          <button type="button" className="vlt__inline" onClick={() => void doResend()}>
            Try again
          </button>
        </>
      )
      break
  }
  if (verified) {
    noticeKey = 'verified'
    noticeNode = 'This device is now trusted.'
  }

  const titleKey = verified ? 'open' : denied ? 'denied' : 'enter'
  const title = verified ? 'Vault unlocked' : denied ? 'Access denied' : 'Enter 6-digit code'
  const countdown = clock(secondsLeft)
  const caret = focused && stage === 'entry' ? code.length : -1

  const card = (
    <div
      ref={rootRef}
      className="vlt"
      data-theme={theme}
      data-fill={fill ? '' : undefined}
      data-stage={stage}
      style={{ '--vlt-idle': idle, '--vlt-ok': colors.ok, '--vlt-err': colors.err } as CSSProperties}
      role="group"
      aria-labelledby={`${uid}-title`}
    >
      <div className="vlt__bg" aria-hidden />

      <div className="vlt__head">
        <div className="vlt__brand">
          <StarloomMark height={18} title="Starloom" />
        </div>
        <h2 className="vlt__title" id={`${uid}-title`}>
          <Swap id={titleKey} delay={0.04} reduce={reduce}>
            {denied ? <span className="vlt__err">{title}</span> : title}
          </Swap>
        </h2>
        <p className="vlt__sub" id={`${uid}-status`}>
          <Swap id={noticeKey} delay={0.04} reduce={reduce}>
            {noticeNode}
          </Swap>
        </p>
      </div>

      {/* ---------- the code: six boxes over one real input ---------- */}
      <div className="vlt__code">
        <div className="vlt__row" data-part="row">
          {Array.from({ length: LENGTH }, (_, i) => (
            <div key={i} className="vlt__box" data-part="box" data-filled={i < shown.length ? '' : undefined} data-caret={i === caret ? '' : undefined}>
              <span className="vlt__figure" data-part="figure">
                {shown[i] ?? ''}
              </span>
              <span className="vlt__caret" />
            </div>
          ))}
        </div>
        <div className="vlt__bracket" data-part="bracket" aria-hidden>
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="vlt__scan" data-part="scan" aria-hidden />
        <div className="vlt__laser" data-part="laser" aria-hidden />
        <input
          ref={inputRef}
          className="vlt__input"
          value={code}
          inputMode="numeric"
          autoComplete="one-time-code"
          name="one-time-code"
          pattern="[0-9]*"
          enterKeyHint="done"
          spellCheck={false}
          aria-label="Verification code"
          aria-describedby={`${uid}-status`}
          aria-invalid={notice.kind === 'wrong'}
          aria-busy={stage === 'checking'}
          readOnly={stage !== 'entry'}
          disabled={stage === 'verified' || stage === 'locked'}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onChange={(e) => apply(e.target.value)}
          onPaste={(e) => {
            e.preventDefault()
            pasteText(e.clipboardData.getData('text'))
          }}
          onKeyDown={(e) => {
            keyboardRef.current = true
            if (e.key === 'Enter') void submit()
          }}
          onSelect={(e) => {
            const el = e.currentTarget
            const end = el.value.length
            if (el.selectionStart !== end || el.selectionEnd !== end) el.setSelectionRange(end, end)
          }}
        />
      </div>

      <div className="vlt__actions" data-part="actions">
        <button type="button" className="vlt__link" disabled={stage !== 'entry'} onClick={() => void pasteFromClipboard()}>
          <PasteIcon />
          Paste code
        </button>
        <span className="vlt__dot" aria-hidden />
        <button type="button" className="vlt__link" disabled={sending || secondsLeft > 0 || stage === 'checking' || stage === 'verified'} onClick={() => void doResend()}>
          {secondsLeft > 0 ? (
            <>
              {'Resend in '}
              <span className="vlt__count">
                {countdown.split('').map((ch, i) => (
                  <Swap key={i} id={`${i}-${ch}`} reduce={reduce}>
                    {ch}
                  </Swap>
                ))}
              </span>
            </>
          ) : (
            'Resend code'
          )}
        </button>
      </div>

      {/* ---------- the vault: it takes whatever room the keyboard leaves ---------- */}
      <div className="vlt__stage">
        <div className="vlt__vault" data-part="vault">
          <div className="vlt__glow" data-part="vault-glow" />
          <div className="vlt__floor" />
          <Vault id={uid} />
        </div>
        <div className="vlt__card-wrap">
          <div className="vlt__card" data-part="card" aria-hidden={!verified}>
            <div className="vlt__card-bar">
              <i />
              <i />
              <i />
            </div>
            <svg className="vlt__shield" data-part="shield" viewBox="0 0 48 52" aria-hidden>
              <path d="M24 2.5 L43.5 9.5 V24 C43.5 37 34.5 45.5 24 49.5 C13.5 45.5 4.5 37 4.5 24 V9.5 Z" className="vlt__shield-body" />
              <path data-part="tick" d="M14.5 26 L21.5 33 L34 19.5" pathLength={1} strokeDasharray="1 1" strokeDashoffset="1" className="vlt__shield-tick" />
            </svg>
            <div className="vlt__card-title">Access Granted</div>
            <div className="vlt__card-sub">Protected dashboard</div>
            <div className="vlt__tiles">
              <div className="vlt__tile" data-part="tile">
                <svg viewBox="0 0 40 28" aria-hidden>
                  {[9, 15, 12, 22].map((h, k) => (
                    <rect key={k} data-part="bar" x={4 + k * 9} y={26 - h} width="6" height={h} rx="1.5" />
                  ))}
                </svg>
              </div>
              <div className="vlt__tile" data-part="tile">
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M12 2.8 L19.5 5.6 V11.5 C19.5 16.4 16.2 19.6 12 21.2 C7.8 19.6 4.5 16.4 4.5 11.5 V5.6 Z" />
                  <path d="M9.2 12 L11.2 14 L15 10" />
                </svg>
              </div>
              <div className="vlt__tile" data-part="tile">
                <svg viewBox="0 0 24 24" aria-hidden>
                  <circle cx="12" cy="8.5" r="3.8" />
                  <path d="M4.8 20 C5.6 16.2 8.4 14.4 12 14.4 C15.6 14.4 18.4 16.2 19.2 20" />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="vlt__done" data-part="continue">
        <button
          ref={continueRef}
          type="button"
          className="vlt__continue"
          tabIndex={done ? 0 : -1}
          disabled={!done}
          onClick={() => (onContinue ? onContinue() : reset({ refocus: keyboardRef.current }))}
        >
          Continue
          <ArrowIcon />
        </button>
      </div>

      <span className="vlt__sr" role="status" aria-live="polite">
        {announce}
      </span>
      {left < attempts && stage !== 'verified' && <span className="vlt__sr">{tries(left)}</span>}
    </div>
  )
  return fill ? card : <FitWidth>{card}</FitWidth>
}

const CARD_W = 390
const CARD_H = 700

/** Keeps the card whole on narrow screens: scales it down to the width it is given, never up. */
function FitWidth({ children }: { children: ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const parent = boxRef.current?.parentElement
    if (!parent || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      const cs = getComputedStyle(parent)
      const room = parent.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
      setScale(room > 0 ? Math.min(1, room / CARD_W) : 1)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(parent)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={boxRef} className="vlt-fit" style={{ width: CARD_W * scale, height: CARD_H * scale }}>
      <div className="vlt-fit__inner" style={scale < 1 ? { transform: `scale(${scale})` } : undefined}>
        {children}
      </div>
    </div>
  )
}

function PasteIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="8" y="2" width="8" height="4" rx="1.2" />
      <path d="M16 4h1.5A2.5 2.5 0 0 1 20 6.5v13a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 19.5v-13A2.5 2.5 0 0 1 6.5 4H8" />
    </svg>
  )
}

function ArrowIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  )
}
