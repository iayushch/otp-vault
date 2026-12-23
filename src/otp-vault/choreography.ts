/**
 * Every movement of the vault, as GSAP timelines. Each one answers an event: the screen opening, a figure, a
 * reading, the server's answer. Nothing loops on its own.
 *
 * Seconds from the server's answer (V), which is shown on the next lap of the reading light:
 *
 *   right   V      the laser runs through the code, boxes and ring turn green one by one
 *           +0.40  the eight bolts pull back, one after another
 *           +0.95  the wheel turns a third of a turn
 *           +1.25  the padlock's shackle springs open
 *           +1.45  light in the seam (haptic)
 *           +1.60  the two leaves swing open on their hinges, light pours out
 *           +2.30  the card rises out of the open vault · +2.55 its tick draws · +3.20 Continue
 *
 *   wrong   V      everything turns red, the laser runs through the code and the row shakes
 *           +0.12  the wheel tries to turn and jams: bolts slam, the vault shudders (haptic)
 *           +0.40  the padlock shakes
 *           +0.75  the figures drop out, the dial spins home, the ring drains backwards
 *           +1.30  back to the waiting colour · +1.50 ready for the next try
 *   The door never moves on a wrong code.
 */
import gsap from 'gsap'
import { BOLT_REACH, DIAL_STEP, LENGTH, SWING } from './layout'

/** How far each leaf drifts outward while it swings, in % of the vault's width. */
const OUTWARD = 7
import { SPRINGS, springDuration, springEase } from './spring'

export interface Colors {
  /** Waiting / entering: the accent. */
  idle: string
  ok: string
  err: string
}

/** Time between figures of a pasted code. */
export const PASTE_GAP = 0.11
/** From the sixth figure to the grip: the last figure lands first. */
export const arrival = (run: boolean) => (run ? (LENGTH - 1) * PASTE_GAP + 0.3 : 0.3)
/** The grip before the first reading. */
export const GRIP = 0.2
/** One reading: a lap of light round the ring. */
export const TRY = 0.5

const dialEase = springEase(SPRINGS.dial)
const DIAL_T = springDuration(SPRINGS.dial)
const popEase = springEase(SPRINGS.pop)
const POP_T = springDuration(SPRINGS.pop)
const jamEase = springEase(SPRINGS.jam)
const JAM_T = springDuration(SPRINGS.jam)
const riseEase = springEase(SPRINGS.rise)
const RISE_T = springDuration(SPRINGS.rise)

/**
 * The live vault: the root element (every part is looked up inside it) and the few numbers that are not a single
 * tween target, such as how far the door has swung.
 */
export class Rig {
  /** Dial angle in degrees (figure d sits under the pointer at −36·d, any whole turn). */
  dial = 0
  /** 0 closed → 1 open: drives both leaves, their cut edges and their shading. */
  swing = 0

  constructor(
    readonly root: HTMLElement,
    public colors: Colors,
  ) {}

  parts(name: string) {
    return Array.from(this.root.querySelectorAll<Element>(`[data-part="${name}"]`))
  }

  /** Every copy of a door part (there is one per leaf). */
  door(name: string) {
    return this.parts(name)
  }

  /**
   * Both leaves from `swing`: each turns toward the viewer about the hinge at its outer edge (CSS 3D, the
   * stylesheet puts the origin there), drifting out a little as it goes; its cut edge (the door's thickness)
   * comes into view by itself, and its face darkens as it turns away from the light.
   */
  draw() {
    const deg = this.swing * SWING
    const s = Math.sin((deg * Math.PI) / 180)
    const shift = (OUTWARD * this.swing).toFixed(3)
    const [leafL] = this.parts('leaf-l') as HTMLElement[]
    const [leafR] = this.parts('leaf-r') as HTMLElement[]
    if (leafL) leafL.style.transform = this.swing ? `translateX(-${shift}%) rotateY(${(-deg).toFixed(3)}deg)` : ''
    if (leafR) leafR.style.transform = this.swing ? `translateX(${shift}%) rotateY(${deg.toFixed(3)}deg)` : ''
    for (const el of this.parts('leaf-shade')) (el as SVGElement).style.opacity = (s * 0.36).toFixed(3)
    for (const el of this.parts('door-shadow')) (el as SVGElement).style.opacity = (1 - this.swing).toFixed(3)
  }

  /** Locked, dark and closed: no animation. */
  rest() {
    const all = [
      ...this.parts('bolt'),
      ...this.parts('bolt-tip'),
      ...this.parts('dial'),
      ...this.parts('wheel'),
      ...this.parts('shackle'),
      ...this.parts('lock'),
      ...this.parts('seam'),
      ...this.parts('comet'),
      ...this.parts('inside'),
      ...this.parts('groove'),
      ...this.parts('pointer'),
      ...this.parts('hub-ring'),
      ...this.parts('vault'),
      ...Array.from({ length: LENGTH }, (_, i) => this.parts(`arc-${i}`)).flat(),
    ]
    gsap.killTweensOf(all)
    gsap.killTweensOf(this)
    gsap.set(all, { clearProps: 'all' })
    for (let i = 0; i < LENGTH; i++) gsap.set(this.parts(`arc-${i}`), { attr: { 'stroke-dashoffset': 1 } })
    gsap.set(this.parts('seam'), { attr: { opacity: 0 } })
    gsap.set(this.parts('comet'), { attr: { opacity: 0 } })
    this.dial = 0
    this.swing = 0
    this.draw()
  }
}

/* ------------------------------------------------------------------ the screen opens: the vault arms */
/** Bolts shoot out one after another, the frame's groove lights, the dial spins home. */
export function arm(rig: Rig, onBolt: (k: number) => void, reduce: boolean) {
  const tl = gsap.timeline()
  const bolts = rig.parts('bolt')
  if (reduce) return tl
  // the start pose is set now: a set at 0 inside the timeline would only land on the next frame
  rig.dial = 0
  gsap.set(bolts, { y: BOLT_REACH + 2 })
  gsap.set(rig.parts('groove'), { opacity: 0 })
  gsap.set(rig.door('dial'), { rotation: 150, svgOrigin: '0 0' })
  gsap.set(rig.door('wheel'), { rotation: -40, svgOrigin: '0 0' })
  bolts.forEach((b, k) => {
    const t = 0.12 + k * 0.055
    tl.to(b, { y: -2, duration: 0.13, ease: 'power3.in' }, t)
    tl.to(b, { y: 0, duration: 0.12, ease: 'power2.out' }, t + 0.13)
    tl.call(() => onBolt(k), [], t + 0.13)
  })
  tl.to(rig.parts('groove'), { opacity: 1, duration: 0.5, ease: 'power1.out' }, 0.1)
  tl.to(rig.door('dial'), { rotation: 0, svgOrigin: '0 0', duration: 0.9, ease: 'power3.out' }, 0)
  tl.to(rig.door('wheel'), { rotation: 0, svgOrigin: '0 0', duration: 0.62, ease: 'back.out(1.6)' }, 0.5)
  return tl
}

/* ------------------------------------------------------------------------------ one figure */
/**
 * Figure `i` is `digit`: its arc of the ring draws on and the dial turns to it, alternating direction like a
 * real combination (right, left, right…) and always at least a fifth of a turn.
 */
export function figure(rig: Rig, i: number, digit: number, delay: number, reduce: boolean) {
  const tl = gsap.timeline({ delay })
  tl.to(rig.door(`arc-${i}`), { attr: { 'stroke-dashoffset': 0 }, duration: reduce ? 0.01 : 0.34, ease: 'power2.out', overwrite: 'auto' }, 0)
  tl.add(turnDial(rig, digit, i % 2 === 0 ? 1 : -1, reduce), 0)
  return tl
}

/** Figure `i` is taken back: its arc goes dark and the dial returns to the figure before it (or 0). */
export function unfigure(rig: Rig, i: number, previous: number, reduce: boolean) {
  const tl = gsap.timeline()
  tl.to(rig.door(`arc-${i}`), { attr: { 'stroke-dashoffset': 1 }, duration: reduce ? 0.01 : 0.22, ease: 'power2.in', overwrite: 'auto' }, 0)
  tl.add(turnDial(rig, previous, i % 2 === 0 ? -1 : 1, reduce), 0)
  return tl
}

function turnDial(rig: Rig, digit: number, dir: 1 | -1, reduce: boolean) {
  const home = -digit * DIAL_STEP
  const from = rig.dial
  // the nearest angle for this figure in the given direction, at least 72° away
  let to = home + Math.round((from - home) / 360) * 360
  if (dir > 0) while (to - from < 72) to += 360
  else while (from - to < 72) to -= 360
  while (Math.abs(to - from) > 432) to -= dir * 360
  rig.dial = to
  return gsap.to(rig.door('dial'), { rotation: to, svgOrigin: '0 0', duration: reduce ? 0.01 : DIAL_T, ease: dialEase, overwrite: 'auto' })
}

/* --------------------------------------------------------------------------- checking */
/** The code is complete: the ring holds its light, the bracket closes round the code. */
export function grip(rig: Rig, reduce: boolean) {
  const tl = gsap.timeline()
  const bracket = rig.parts('bracket')
  tl.fromTo(bracket, { opacity: 0, scale: reduce ? 1 : 1.06 }, { opacity: 1, scale: 1, duration: 0.26, ease: 'power3.out' }, 0)
  return tl
}

/** One reading: a light runs once round the ring and a scan bar crosses the code. */
export function reading(rig: Rig, n: number, reduce: boolean) {
  const tl = gsap.timeline()
  if (reduce) return tl
  const comet = rig.parts('comet')
  if (n === 1) tl.to(comet, { attr: { opacity: 1 }, duration: 0.12, ease: 'power1.out' }, 0)
  tl.fromTo(comet, { rotation: 0, svgOrigin: '0 0' }, { rotation: 360, svgOrigin: '0 0', duration: TRY, ease: 'none', immediateRender: false }, 0)
  tl.fromTo(rig.parts('scan'), { left: '0%', opacity: 1 }, { left: '100%', duration: TRY * 0.9, ease: 'power1.inOut', immediateRender: false }, 0)
  tl.set(rig.parts('scan'), { opacity: 0 }, TRY * 0.9)
  return tl
}

/** No answer (network): the reading stops, the code stays. */
export function release(rig: Rig) {
  const tl = gsap.timeline()
  tl.to(rig.parts('comet'), { attr: { opacity: 0 }, duration: 0.2 }, 0)
  tl.to(rig.parts('bracket'), { opacity: 0, duration: 0.2 }, 0)
  return tl
}

/* ---------------------------------------------------------------------- shared verdict beats */
/** The answer's colour reaches the code: a laser runs through it and each box takes the colour as it passes. */
function laser(rig: Rig, tl: gsap.core.Timeline, color: string, at: number) {
  const boxes = rig.parts('box')
  tl.set(rig.parts('laser'), { color, opacity: 1, scaleX: 0 }, at)
  tl.to(rig.parts('laser'), { scaleX: 1, duration: 0.36, ease: 'power3.out' }, at)
  tl.to(rig.parts('bracket'), { color, duration: 0.2 }, at)
  boxes.forEach((b, i) => {
    const d = at + 0.04 + Math.abs(i - 2.5) * 0.045
    tl.to(b, { color, duration: 0.16, ease: 'power1.out' }, d)
  })
  tl.to(rig.parts('laser'), { opacity: 0, duration: 0.4, ease: 'power1.in' }, at + 0.5)
}

/** The ring, pointer, groove and padlock take a colour; the ring goes round clockwise. */
function tint(rig: Rig, tl: gsap.core.Timeline, color: string, at: number, stagger: number) {
  for (let i = 0; i < LENGTH; i++) tl.to(rig.door(`arc-${i}`), { color, duration: 0.18, ease: 'power1.out' }, at + i * stagger)
  tl.to([...rig.door('pointer'), ...rig.door('hub-ring'), ...rig.door('lock'), ...rig.parts('groove')], { color, duration: 0.25, ease: 'power1.out' }, at)
}

/* ------------------------------------------------------------------------------- right code */
export interface SuccessHooks {
  onVerdict(): void
  onBolt(k: number): void
  onWheel(): void
  onShackle(): void
  onOpen(): void
  onCard(): void
  onTick(): void
  onActions(): void
  onDone(): void
}

export function success(rig: Rig, hooks: SuccessHooks, reduce: boolean) {
  const { ok } = rig.colors
  const tl = gsap.timeline()
  tl.call(hooks.onVerdict, [], 0)
  tl.to(rig.parts('comet'), { attr: { opacity: 0 }, duration: 0.15 }, 0)
  laser(rig, tl, ok, 0)
  tint(rig, tl, ok, 0.05, 0.06)
  tl.to(rig.parts('groove'), { opacity: 1, duration: 0.2 }, 0.05)

  if (reduce) {
    tl.set(rig.parts('bolt'), { y: BOLT_REACH + 2 }, 0.3)
    tl.to(rig, { swing: 1, duration: 0.01, onUpdate: () => rig.draw() }, 0.4)
    tl.set(rig.parts('inside'), { opacity: 1 }, 0.4)
    tl.call(hooks.onOpen, [], 0.4)
    tl.fromTo(rig.parts('card'), { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.5)
    tl.set(rig.parts('tick'), { attr: { 'stroke-dashoffset': 0 } }, 0.5)
    tl.call(hooks.onTick, [], 0.5)
    tl.call(hooks.onActions, [], 0.8)
    tl.call(hooks.onDone, [], 1)
    return tl
  }

  // the bolts pull back into the door, one after another round the circle
  rig.parts('bolt').forEach((b, k) => {
    const t = 0.4 + k * 0.06
    tl.to(rig.parts('bolt-tip')[k], { opacity: 0, duration: 0.1 }, t)
    tl.to(b, { y: BOLT_REACH + 2, duration: 0.2, ease: 'power2.in' }, t)
    tl.call(() => hooks.onBolt(k), [], t + 0.2)
  })

  // the wheel turns a third of a turn (its bars look the same again), the dial rides along
  tl.call(hooks.onWheel, [], 0.95)
  tl.to(rig.door('wheel'), { rotation: 120, svgOrigin: '0 0', duration: 0.62, ease: 'power2.inOut' }, 0.95)

  // the shackle springs up and swings open about its right leg
  tl.call(hooks.onShackle, [], 1.25)
  tl.to(rig.door('shackle'), { y: -5.5, duration: 0.16, ease: 'back.out(2.4)' }, 1.25)
  tl.to(rig.door('shackle'), { rotation: -32, svgOrigin: '7.5 -2', duration: 0.3, ease: 'back.out(1.8)' }, 1.36)

  // light shows in the seam, then the leaves swing open on their hinges
  tl.to(rig.door('seam'), { attr: { opacity: 1 }, duration: 0.2, ease: 'power2.out' }, 1.45)
  tl.call(hooks.onOpen, [], 1.45)
  tl.to(rig, { swing: 1, duration: 1.0, ease: 'power3.inOut', onUpdate: () => rig.draw() }, 1.6)
  tl.fromTo(rig.parts('inside'), { opacity: 0 }, { opacity: 1, duration: 0.7, ease: 'power2.out', immediateRender: false }, 1.62)
  tl.to(rig.parts('vault-glow'), { opacity: 1, duration: 0.8, ease: 'power2.out' }, 1.62)

  // the card rises out of the vault: shield, tick, tiles, bars
  const card = rig.parts('card')
  tl.call(hooks.onCard, [], 2.3)
  tl.fromTo(card, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: 'power1.out', immediateRender: false }, 2.3)
  tl.fromTo(card, { y: 46, scale: 0.72 }, { y: 0, scale: 1, duration: RISE_T, ease: riseEase, immediateRender: false }, 2.3)
  tl.call(hooks.onTick, [], 2.55)
  tl.fromTo(rig.parts('tick'), { attr: { 'stroke-dashoffset': 1 } }, { attr: { 'stroke-dashoffset': 0 }, duration: 0.45, ease: 'power2.inOut', immediateRender: false }, 2.55)
  tl.fromTo(rig.parts('shield'), { scale: 0.8 }, { scale: 1, duration: POP_T, ease: popEase, immediateRender: false }, 2.5)
  rig.parts('tile').forEach((t, k) => {
    tl.fromTo(t, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.34, ease: 'power3.out', immediateRender: false }, 2.7 + k * 0.08)
  })
  rig.parts('bar').forEach((b, k) => {
    tl.fromTo(b, { scaleY: 0 }, { scaleY: 1, transformOrigin: '50% 100%', duration: 0.4, ease: 'power3.out', immediateRender: false }, 2.8 + k * 0.06)
  })
  tl.call(hooks.onActions, [], 3.2)
  tl.call(hooks.onDone, [], 3.6)
  return tl
}

/* ------------------------------------------------------------------------------- wrong code */
export interface FailureHooks {
  onVerdict(): void
  onJam(): void
  onClear(): void
  onCleared(): void
  onReady(): void
}

export function failure(rig: Rig, tries: boolean, hooks: FailureHooks, reduce: boolean) {
  const { err, idle } = rig.colors
  const tl = gsap.timeline()
  tl.call(hooks.onVerdict, [], 0)
  tl.to(rig.parts('comet'), { attr: { opacity: 0 }, duration: 0.12 }, 0)
  laser(rig, tl, err, 0)
  tint(rig, tl, err, 0, 0.025)
  tl.to(rig.parts('groove'), { opacity: 1, duration: 0.15 }, 0)
  tl.to(rig.parts('bolt-tip'), { opacity: 1, color: err, duration: 0.15 }, 0)

  if (!reduce) {
    // the row of boxes shakes its head
    const row = rig.parts('row')
    ;[-10, 9, -7, 5, -3, 0].forEach((x, k) => tl.to(row, { x, duration: 0.07, ease: 'power1.inOut' }, 0.02 + k * 0.07))

    // the wheel tries to turn and jams against the bolts: they slam outward, the vault shudders
    tl.to(rig.door('wheel'), { rotation: 18, svgOrigin: '0 0', duration: 0.14, ease: 'power2.in' }, 0.12)
    tl.call(hooks.onJam, [], 0.26)
    tl.to(rig.door('wheel'), { rotation: 0, svgOrigin: '0 0', duration: JAM_T, ease: jamEase }, 0.26)
    tl.to(rig.parts('bolt'), { y: -5, duration: 0.05, ease: 'power2.out' }, 0.26)
    tl.to(rig.parts('bolt'), { y: 0, duration: 0.3, ease: 'power2.out' }, 0.31)
    const vault = rig.parts('vault')
    ;[4, -3.5, 2.5, -1.5, 0].forEach((x, k) => tl.to(vault, { x, duration: 0.05, ease: 'power1.inOut' }, 0.26 + k * 0.05))

    // the padlock shakes: no
    const lock = rig.door('lock')
    ;[-14, 12, -9, 6, -3, 0].forEach((r, k) => tl.to(lock, { rotation: r, svgOrigin: '0 6', duration: 0.07, ease: 'power1.inOut' }, 0.4 + k * 0.07))
  }

  // the code is let go: figures drop out, the dial spins home the long way, the ring drains backwards
  const CLEAR = reduce ? 0.6 : 0.78
  tl.call(hooks.onClear, [], CLEAR)
  rig.dial = rig.dial - (((rig.dial % 360) + 360) % 360) - (reduce ? 0 : 360)
  tl.to(rig.door('dial'), { rotation: rig.dial, svgOrigin: '0 0', duration: reduce ? 0.01 : 0.8, ease: 'power3.inOut' }, CLEAR)
  for (let i = LENGTH - 1; i >= 0; i--) {
    tl.to(rig.door(`arc-${i}`), { attr: { 'stroke-dashoffset': 1 }, duration: 0.2, ease: 'power2.in' }, CLEAR + (LENGTH - 1 - i) * 0.07)
  }
  rig.parts('figure').forEach((f, i, all) => {
    tl.to(f, { y: 16, opacity: 0, duration: 0.24, ease: 'power2.in' }, CLEAR + (all.length - 1 - i) * 0.04)
  })
  tl.call(hooks.onCleared, [], CLEAR + 0.5)

  // back to the waiting colour (or stay red: no tries left)
  const back = tries ? idle : err
  const BACK = CLEAR + 0.52
  tl.to(rig.parts('box'), { color: idle, duration: 0.3, ease: 'power1.out' }, BACK)
  tl.to(rig.parts('bracket'), { opacity: 0, duration: 0.25 }, BACK)
  tl.to(rig.parts('bolt-tip'), { opacity: 0, duration: 0.3 }, BACK)
  for (let i = 0; i < LENGTH; i++) tl.to(rig.door(`arc-${i}`), { color: back, duration: 0.01 }, BACK)
  tl.to([...rig.door('pointer'), ...rig.door('hub-ring'), ...rig.door('lock'), ...rig.parts('groove')], { color: back, duration: 0.35, ease: 'power1.out' }, BACK)
  tl.call(hooks.onReady, [], BACK + 0.2)
  return tl
}
