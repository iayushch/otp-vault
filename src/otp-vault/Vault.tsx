import {
  ARC_GAP,
  BOLTS,
  BOLT_REACH,
  BOLT_W,
  DIAL_IN,
  DIAL_OUT,
  DIAL_STEP,
  DOOR_R,
  FRAME_IN,
  FRAME_OUT,
  GLASS_R,
  HUB_R,
  LENGTH,
  RING_R,
  VIEW,
  WHEEL_R,
  arcFrom,
  arcPath,
  arcTo,
  polar,
} from './layout'

/**
 * The vault, drawn in SVG. Everything that moves carries a `data-part` and is moved by choreography.ts.
 *
 * Layers, all the same size and viewBox: the wall, frame, inside and bolts; then the door as two leaves; then the
 * reading light. The door is one drawing (`DoorFace`) shown twice, each copy clipped to one half of the seam. Closed,
 * the two halves make one door; opening, each leaf turns on its own hinge in 3D (CSS perspective). Because both
 * copies are the same drawing in the same coordinates, any change (the dial, the ring, the padlock) shows on both.
 */
export function Vault({ id }: { id: string }) {
  const u = (name: string) => `${id}-${name}`
  const ref = (name: string) => `url(#${u(name)})`
  const R = DOOR_R

  const box = `${-VIEW} ${-VIEW} ${VIEW * 2} ${VIEW * 2}`

  return (
    <div className="vlt-vault3d" aria-hidden>
      <svg className="vlt-svg" viewBox={box}>
        <defs>
          {/* metal */}
          <radialGradient id={u('steel')} cx="0.38" cy="0.3" r="0.85">
            <stop offset="0" stopColor="#5c6470" />
            <stop offset="0.35" stopColor="#3a4049" />
            <stop offset="0.75" stopColor="#252a31" />
            <stop offset="1" stopColor="#171a1f" />
          </radialGradient>
          <linearGradient id={u('frame')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#6b7380" />
            <stop offset="0.22" stopColor="#3b414a" />
            <stop offset="0.62" stopColor="#23272d" />
            <stop offset="1" stopColor="#121417" />
          </linearGradient>
          <linearGradient id={u('bevel')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#b9c2cf" stopOpacity="0.9" />
            <stop offset="0.45" stopColor="#59616c" stopOpacity="0.4" />
            <stop offset="1" stopColor="#000" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id={u('bevel-in')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity="0.9" />
            <stop offset="0.55" stopColor="#000" stopOpacity="0.2" />
            <stop offset="1" stopColor="#c8d0db" stopOpacity="0.55" />
          </linearGradient>
          <linearGradient id={u('dial')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4a515c" />
            <stop offset="0.5" stopColor="#2b3038" />
            <stop offset="1" stopColor="#1a1d22" />
          </linearGradient>
          <linearGradient id={u('chrome')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e6ebf2" />
            <stop offset="0.3" stopColor="#8d96a3" />
            <stop offset="0.55" stopColor="#4a515b" />
            <stop offset="0.8" stopColor="#9aa3af" />
            <stop offset="1" stopColor="#3a3f47" />
          </linearGradient>
          <radialGradient id={u('knob')} cx="0.35" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#f2f5f9" />
            <stop offset="0.35" stopColor="#9aa3af" />
            <stop offset="0.8" stopColor="#3d434c" />
            <stop offset="1" stopColor="#24282e" />
          </radialGradient>
          <radialGradient id={u('rivet')} cx="0.35" cy="0.3" r="0.75">
            <stop offset="0" stopColor="#c9d0da" />
            <stop offset="0.5" stopColor="#59606b" />
            <stop offset="1" stopColor="#1d2025" />
          </radialGradient>
          <radialGradient id={u('glass')} cx="0.5" cy="0.35" r="0.7">
            <stop offset="0" stopColor="#0f2a33" />
            <stop offset="0.7" stopColor="#081419" />
            <stop offset="1" stopColor="#03080a" />
          </radialGradient>
          <linearGradient id={u('edge')} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#8a929e" />
            <stop offset="0.18" stopColor="#4b525c" />
            <stop offset="0.5" stopColor="#2a2f36" />
            <stop offset="0.82" stopColor="#3c434c" />
            <stop offset="1" stopColor="#14171b" />
          </linearGradient>
          <radialGradient id={u('wall')} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0.78" stopColor="#0b0e12" stopOpacity="0.95" />
            <stop offset="0.93" stopColor="#0b0e12" stopOpacity="0.5" />
            <stop offset="1" stopColor="#0b0e12" stopOpacity="0" />
          </radialGradient>
          {/* inside the vault: only ever seen through an open door, so it is lit in the colour of success */}
          <radialGradient id={u('inside')} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#eafff3" />
            <stop offset="0.16" className="vlt-stop-ok" />
            <stop offset="0.52" className="vlt-stop-ok" stopOpacity="0.32" />
            <stop offset="1" stopColor="#04100b" />
          </radialGradient>
          <linearGradient id={u('beam')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="vlt-stop-ok" stopOpacity="0" />
            <stop offset="0.5" stopColor="#f2fff8" stopOpacity="0.95" />
            <stop offset="1" className="vlt-stop-ok" stopOpacity="0" />
          </linearGradient>

          {/* light: a soft bloom under the sharp line */}
          <filter id={u('glow')} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="3.2" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id={u('soft')} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
          <filter id={u('shadow')} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="6" />
          </filter>

          <clipPath id={u('left')}>
            <rect x={-VIEW} y={-VIEW} width={VIEW} height={VIEW * 2} />
          </clipPath>
          <clipPath id={u('right')}>
            <rect x={0} y={-VIEW} width={VIEW} height={VIEW * 2} />
          </clipPath>
          <clipPath id={u('opening')}>
            <circle r={FRAME_IN} />
          </clipPath>
          {/* bolts slide in under the door: only the part past the door's edge is ever seen */}
          <clipPath id={u('bolt-clip')}>
            <path d={`M ${-VIEW} ${-VIEW} H ${VIEW} V ${VIEW} H ${-VIEW} Z M ${R} 0 A ${R} ${R} 0 1 0 ${-R} 0 A ${R} ${R} 0 1 0 ${R} 0 Z`} clipRule="evenodd" />
          </clipPath>
        </defs>

        {/* ---------- the wall and the fixed frame ---------- */}
        <circle r={VIEW - 2} fill={ref('wall')} />
        <Lugs rivet={ref('rivet')} frame={ref('frame')} />
        <circle r={(FRAME_IN + FRAME_OUT) / 2} fill="none" stroke={ref('frame')} strokeWidth={FRAME_OUT - FRAME_IN} />
        <circle r={FRAME_OUT - 0.5} fill="none" stroke={ref('bevel')} strokeWidth="1.4" />
        <circle r={FRAME_IN + 0.8} fill="none" stroke={ref('bevel-in')} strokeWidth="2" />
        {/* the groove of light in the frame: dim at rest, the colour of the answer at the verdict */}
        <circle r={169} fill="none" stroke="#06090c" strokeWidth="5" />
        <circle className="vlt-groove" data-part="groove" r={169} fill="none" strokeWidth="2.2" filter={ref('glow')} />
        {Array.from({ length: 24 }, (_, k) => {
          const p = polar(k * 15 + 7.5, 181)
          return <circle key={k} cx={p.x} cy={p.y} r="2.4" fill={ref('rivet')} />
        })}

        {/* ---------- inside the vault (behind the door) ---------- */}
        <g clipPath={ref('opening')}>
          <circle r={FRAME_IN} fill="#05080b" />
          <g className="vlt-inside" data-part="inside">
            <circle r={FRAME_IN} fill={ref('inside')} />
            {[132, 104, 78, 54].map((r, k) => (
              <circle key={r} r={r} fill="none" className="vlt-tunnel" strokeWidth={1.4 - k * 0.2} />
            ))}
            <rect x={-22} y={-FRAME_IN} width={44} height={FRAME_IN * 2} fill={ref('beam')} filter={ref('soft')} />
          </g>
        </g>

        {/* ---------- bolts: locked, they bridge the seam between door and frame ---------- */}
        <g clipPath={ref('bolt-clip')}>
          {BOLTS.map((deg, k) => (
            <g key={k} transform={`rotate(${deg})`}>
              <g data-part="bolt">
                <rect x={-BOLT_W / 2} y={-(R + BOLT_REACH)} width={BOLT_W} height={BOLT_REACH + 14} rx="4" fill={ref('chrome')} />
                <rect x={-BOLT_W / 2 + 2.5} y={-(R + BOLT_REACH) + 2} width="3" height={BOLT_REACH + 8} rx="1.5" fill="#fff" opacity="0.35" />
                <rect className="vlt-bolt-tip" data-part="bolt-tip" x={-BOLT_W / 2} y={-(R + BOLT_REACH)} width={BOLT_W} height="4" rx="2" />
              </g>
            </g>
          ))}
        </g>

        {/* soft shadow the door casts into the frame */}
        <circle r={R + 1} fill="none" stroke="#000" strokeOpacity="0.55" strokeWidth="6" filter={ref('shadow')} data-part="door-shadow" />
      </svg>

      {/* ---------- the door: two leaves of one drawing, each turning on its own hinge in 3D ---------- */}
      <div className="vlt-leaf vlt-leaf--l" data-part="leaf-l">
        <svg className="vlt-svg" viewBox={box}>
          <g clipPath={ref('left')}>
            <DoorFace ref_={ref} />
            <circle className="vlt-leaf-shade" data-part="leaf-shade" r={R} />
          </g>
        </svg>
        {/* the cut face of the leaf: the door's thickness, seen as it turns */}
        <div className="vlt-edge vlt-edge--l" />
      </div>
      <div className="vlt-leaf vlt-leaf--r" data-part="leaf-r">
        <svg className="vlt-svg" viewBox={box}>
          <g clipPath={ref('right')}>
            <DoorFace ref_={ref} />
            <circle className="vlt-leaf-shade" data-part="leaf-shade" r={R} />
          </g>
        </svg>
        <div className="vlt-edge vlt-edge--r" />
      </div>

      {/* the reading: one comet lap of the ring per reading while the code is checked */}
      <svg className="vlt-svg" viewBox={box}>
        <g data-part="comet" opacity="0">
          <path d={arcPath(RING_R, -64, 0)} className="vlt-comet" strokeWidth="5" strokeLinecap="round" fill="none" filter={ref('glow')} />
          <circle cx="0" cy={-RING_R} r="4.2" fill="#fff" filter={ref('glow')} />
        </g>
      </svg>
    </div>
  )
}

/** Eight clamps in the wall round the frame. */
function Lugs({ rivet, frame }: { rivet: string; frame: string }) {
  return (
    <>
      {Array.from({ length: 8 }, (_, k) => (
        <g key={k} transform={`rotate(${k * 45})`}>
          <rect x="-17" y={-(FRAME_OUT + 16)} width="34" height="28" rx="5" fill={frame} stroke="#0a0c0f" strokeWidth="1.2" />
          <rect x="-17" y={-(FRAME_OUT + 16)} width="34" height="2" rx="1" fill="#fff" opacity="0.18" />
          <circle cx="-9" cy={-(FRAME_OUT + 7)} r="2.6" fill={rivet} />
          <circle cx="9" cy={-(FRAME_OUT + 7)} r="2.6" fill={rivet} />
        </g>
      ))}
    </>
  )
}

/** One drawing of the whole door face. Shown twice (one copy per leaf); every moving part is in both. */
function DoorFace({ ref_: ref }: { ref_: (name: string) => string }) {
  const R = DOOR_R
  return (
    <g>
      {/* the slab */}
      <circle r={R} fill={ref('steel')} />
      <circle r={R - 1.5} fill="none" stroke={ref('bevel')} strokeWidth="3" />
      <circle r={R - 8} fill="none" stroke="#000" strokeOpacity="0.45" strokeWidth="1.2" />
      <circle r={R - 9.2} fill="none" stroke="#fff" strokeOpacity="0.07" strokeWidth="1" />

      {/* the ring of light: a dark channel, six faint places, and the arc each figure lights */}
      <circle r={RING_R} fill="none" stroke="#07090c" strokeWidth="10" />
      <circle r={RING_R + 5.2} fill="none" stroke="#fff" strokeOpacity="0.08" strokeWidth="0.8" />
      {Array.from({ length: LENGTH }, (_, i) => (
        <path key={i} d={arcPath(RING_R, arcFrom(i), arcTo(i))} className="vlt-slot" strokeWidth="4.4" strokeLinecap="round" fill="none" />
      ))}
      <g filter={ref('glow')}>
        {Array.from({ length: LENGTH }, (_, i) => (
          <path
            key={i}
            data-part={`arc-${i}`}
            className="vlt-arc"
            d={arcPath(RING_R, arcFrom(i), arcTo(i))}
            pathLength={1}
            strokeDasharray="1 1"
            strokeDashoffset="1"
            strokeWidth="4.4"
            strokeLinecap="round"
            fill="none"
          />
        ))}
      </g>
      {/* marks between the arcs */}
      {Array.from({ length: LENGTH }, (_, i) => {
        const a = -30 + i * 60
        const p0 = polar(a, RING_R - 6)
        const p1 = polar(a, RING_R + 6)
        return <line key={i} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#9aa3af" strokeOpacity="0.35" strokeWidth={ARC_GAP / 4} />
      })}

      {/* engraved scale between the ring and the dial */}
      {Array.from({ length: 72 }, (_, k) => {
        const major = k % 6 === 0
        const p0 = polar(k * 5, major ? 131 : 133.5)
        const p1 = polar(k * 5, 137.5)
        return <line key={k} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#c7ced8" strokeOpacity={major ? 0.45 : 0.18} strokeWidth={major ? 1.2 : 0.8} />
      })}

      {/* the dial: turns to each figure */}
      <circle r={DIAL_OUT + 1.5} fill="none" stroke="#000" strokeOpacity="0.5" strokeWidth="2" />
      <g data-part="dial">
        <circle r={(DIAL_IN + DIAL_OUT) / 2} fill="none" stroke={ref('dial')} strokeWidth={DIAL_OUT - DIAL_IN} />
        <circle r={DIAL_OUT - 0.6} fill="none" stroke={ref('bevel')} strokeWidth="1.2" />
        <circle r={DIAL_IN + 0.6} fill="none" stroke={ref('bevel-in')} strokeWidth="1.2" />
        {Array.from({ length: 50 }, (_, k) => {
          const major = k % 5 === 0
          const p0 = polar(k * 7.2, major ? DIAL_OUT - 9 : DIAL_OUT - 5.5)
          const p1 = polar(k * 7.2, DIAL_OUT - 2)
          return <line key={k} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#dfe5ee" strokeOpacity={major ? 0.8 : 0.35} strokeWidth={major ? 1.4 : 0.8} />
        })}
        {Array.from({ length: 10 }, (_, d) => {
          const p = polar(d * DIAL_STEP, DIAL_IN + 9)
          return (
            <text key={d} className="vlt-dial-figure" x={p.x} y={p.y} transform={`rotate(${d * DIAL_STEP} ${p.x} ${p.y})`}>
              {d}
            </text>
          )
        })}
      </g>
      {/* the pointer the dial turns figures to */}
      <path data-part="pointer" className="vlt-pointer" d={`M -5.5 ${-DIAL_OUT - 9} L 5.5 ${-DIAL_OUT - 9} L 0 ${-DIAL_OUT - 1.5} Z`} filter={ref('glow')} />

      {/* the wheel: three bars, turned to draw the bolts back */}
      <g data-part="wheel">
        {[0, 60, 120].map((deg) => (
          <g key={deg} transform={`rotate(${deg})`}>
            <rect x={-WHEEL_R} y="-6.5" width={WHEEL_R * 2} height="13" rx="6.5" fill="#0b0d10" opacity="0.6" transform="translate(2 4)" />
            <rect x={-WHEEL_R} y="-6.5" width={WHEEL_R * 2} height="13" rx="6.5" fill={ref('chrome')} />
            <rect x={-WHEEL_R + 6} y="-4.6" width={WHEEL_R * 2 - 12} height="2.2" rx="1.1" fill="#fff" opacity="0.45" />
            {[-1, 1].map((s) => (
              <g key={s}>
                <circle cx={s * WHEEL_R} cy="0" r="11.5" fill="#0b0d10" opacity="0.55" transform="translate(2 4)" />
                <circle cx={s * WHEEL_R} cy="0" r="11.5" fill={ref('knob')} />
                <circle cx={s * WHEEL_R - 3} cy="-3.5" r="3.2" fill="#fff" opacity="0.55" />
              </g>
            ))}
          </g>
        ))}
      </g>

      {/* the hub and its glass window */}
      <circle r={HUB_R + 3} fill="#000" opacity="0.5" filter={ref('shadow')} />
      <circle r={HUB_R} fill={ref('steel')} />
      <circle r={HUB_R - 1} fill="none" stroke={ref('bevel')} strokeWidth="2" />
      {Array.from({ length: 8 }, (_, k) => {
        const p = polar(k * 45 + 22.5, HUB_R - 6.5)
        return <circle key={k} cx={p.x} cy={p.y} r="2" fill={ref('rivet')} />
      })}
      <circle r={GLASS_R + 1.5} fill="none" stroke={ref('bevel-in')} strokeWidth="2.4" />
      <circle r={GLASS_R} fill={ref('glass')} />
      <circle className="vlt-hub-ring" data-part="hub-ring" r={GLASS_R - 2.6} fill="none" strokeWidth="1.6" filter={ref('glow')} />
      <g className="vlt-lock" data-part="lock" filter={ref('glow')}>
        <path data-part="shackle" d="M -7.5 -2 V -8.5 A 7.5 7.5 0 0 1 7.5 -8.5 V -2" fill="none" strokeWidth="3.2" strokeLinecap="round" />
        <rect x="-11.5" y="-2.5" width="23" height="18" rx="4" fill="none" strokeWidth="3" />
        <circle cx="0" cy="5" r="2.3" className="vlt-lock-key" />
        <rect x="-1" y="5" width="2" height="5.5" rx="1" className="vlt-lock-key" />
      </g>
      <ellipse cx="-8" cy="-17" rx="16" ry="7" fill="#fff" opacity="0.07" transform="rotate(-20 -8 -17)" />

      {/* the seam down the middle: engraved, and lit from behind just before it opens */}
      <line x1="0" y1={-R} x2="0" y2={R} stroke="#000" strokeOpacity="0.75" strokeWidth="1.6" />
      <line x1="1.2" y1={-R} x2="1.2" y2={R} stroke="#fff" strokeOpacity="0.1" strokeWidth="0.8" />
      <line className="vlt-seam" data-part="seam" x1="0" y1={-R} x2="0" y2={R} strokeWidth="2.4" filter={ref('glow')} opacity="0" />
    </g>
  )
}
