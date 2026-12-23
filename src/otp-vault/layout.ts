/**
 * Geometry of the vault, in units of its SVG (viewBox −210 … 210, centre 0,0). The drawing is scaled as a whole
 * to the room it gets on screen, so these numbers never change.
 *
 *   frame    the fixed ring in the wall, R 160–190, with eight lugs and a groove of light
 *   bolts    eight bolts at 22.5° + k·45° (never on the seam); locked they reach from under the door into the frame
 *   door     R 158, cut in two along a vertical seam; each leaf swings on a hinge at its outer edge
 *   ring     six arcs of light at R 146, one per figure, starting at the top and going clockwise
 *   dial     R 104–128, figures 0–9 every 36°, turned so the entered figure sits under the pointer at the top
 *   wheel    three bars through the hub, turned to draw the bolts back
 *   hub      R 44 with a glass window holding the padlock
 */
export const LENGTH = 6

export const VIEW = 210
export const FRAME_IN = 160
export const FRAME_OUT = 190
export const DOOR_R = 158
export const RING_R = 146
export const DIAL_IN = 104
export const DIAL_OUT = 128
export const HUB_R = 44
export const GLASS_R = 31
export const WHEEL_R = 92

/** How far a leaf swings open, in degrees. The door's thickness (its cut edge) is drawn in the stylesheet. */
export const SWING = 64

/** Bolts: how far each reaches past the door's edge when locked, and their angles. */
export const BOLT_REACH = 22
export const BOLT_W = 15
export const BOLTS = Array.from({ length: 8 }, (_, k) => 22.5 + k * 45)

/** The six arcs of the ring: 60° each, a 5° gap, the first one centred on the top. */
export const ARC_GAP = 5
export const arcFrom = (i: number) => -30 + i * 60 + ARC_GAP / 2
export const arcTo = (i: number) => -30 + (i + 1) * 60 - ARC_GAP / 2

/** Degrees per figure on the dial. */
export const DIAL_STEP = 36

/** A point at `deg` (0 = top, clockwise) and radius `r`. */
export function polar(deg: number, r: number) {
  const a = ((deg - 90) * Math.PI) / 180
  return { x: Math.cos(a) * r, y: Math.sin(a) * r }
}

/** An SVG arc path along radius `r` from `a0` to `a1` degrees (clockwise). */
export function arcPath(r: number, a0: number, a1: number) {
  const p0 = polar(a0, r)
  const p1 = polar(a1, r)
  const large = a1 - a0 > 180 ? 1 : 0
  return `M ${p0.x.toFixed(3)} ${p0.y.toFixed(3)} A ${r} ${r} 0 ${large} 1 ${p1.x.toFixed(3)} ${p1.y.toFixed(3)}`
}
