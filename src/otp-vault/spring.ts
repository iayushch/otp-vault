/**
 * A damped spring as a GSAP ease: physical overshoot and settle, with exact, repeatable timing.
 *
 * x(τ) = 1 − e^(−ζωτ) (cos ω_d τ + ζω/ω_d · sin ω_d τ), sampled until the envelope is under 0.4 %.
 * Use `springDuration` of the same spring as the tween's duration.
 */
export interface Spring {
  /** Damping ratio ζ (0–1): lower bounces more. */
  damping: number
  /** Natural frequency in Hz: higher is faster. */
  frequency: number
}

const settle = ({ damping, frequency }: Spring) => Math.log(250) / (damping * 2 * Math.PI * frequency)

export function springEase(spring: Spring) {
  const w = 2 * Math.PI * spring.frequency
  const z = spring.damping
  const wd = w * Math.sqrt(1 - z * z)
  const T = settle(spring)
  const x = (t: number) => 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t))
  const end = x(T)
  return (p: number) => (p >= 1 ? 1 : x(p * T) / end)
}

export const springDuration = settle

/** The motion vocabulary of the vault. */
export const SPRINGS = {
  /** The dial snapping onto a figure: quick, a click of overshoot. */
  dial: { damping: 0.55, frequency: 2.6 },
  /** A figure landing in its box. */
  pop: { damping: 0.5, frequency: 3.2 },
  /** The jammed wheel springing back. */
  jam: { damping: 0.32, frequency: 4.2 },
  /** The card rising out of the vault, buttons rising into place. */
  rise: { damping: 0.74, frequency: 1.7 },
} satisfies Record<string, Spring>
