/** React Native's `Easing` functions. */
type EasingFunction = (t: number) => number

function bezier(x1: number, y1: number, x2: number, y2: number): EasingFunction {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return x => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let step = 0; step < 8; step++) {
      const error = sampleX(t) - x
      if (Math.abs(error) < 1e-5) return sampleY(t)
      const slope = slopeX(t)
      if (Math.abs(slope) < 1e-6) break
      t -= error / slope
    }
    let low = 0
    let high = 1
    t = x
    while (low < high) {
      const value = sampleX(t)
      if (Math.abs(value - x) < 1e-5) break
      if (x > value) low = t
      else high = t
      t = (high + low) / 2
      if (high - low < 1e-6) break
    }
    return sampleY(t)
  }
}

const ease = bezier(0.42, 0, 1, 1)

export const Easing = {
  step0: (t: number) => (t > 0 ? 1 : 0),
  step1: (t: number) => (t >= 1 ? 1 : 0),
  linear: (t: number) => t,
  ease: ease,
  quad: (t: number) => t * t,
  cubic: (t: number) => t * t * t,
  poly: (power: number): EasingFunction => t => t ** power,
  sin: (t: number) => 1 - Math.cos((t * Math.PI) / 2),
  circle: (t: number) => 1 - Math.sqrt(1 - t * t),
  exp: (t: number) => 2 ** (10 * (t - 1)),
  elastic: (bounciness = 1): EasingFunction => {
    const p = bounciness * Math.PI
    return t => 1 - Math.cos((t * Math.PI) / 2) ** 3 * Math.cos(t * p)
  },
  back: (overshoot = 1.70158): EasingFunction => t => t * t * ((overshoot + 1) * t - overshoot),
  bounce: (t: number) => {
    if (t < 1 / 2.75) return 7.5625 * t * t
    if (t < 2 / 2.75) {
      const shifted = t - 1.5 / 2.75
      return 7.5625 * shifted * shifted + 0.75
    }
    if (t < 2.5 / 2.75) {
      const shifted = t - 2.25 / 2.75
      return 7.5625 * shifted * shifted + 0.9375
    }
    const shifted = t - 2.625 / 2.75
    return 7.5625 * shifted * shifted + 0.984375
  },
  bezier: bezier,
  in: (easing: EasingFunction): EasingFunction => easing,
  out: (easing: EasingFunction): EasingFunction => t => 1 - easing(1 - t),
  inOut: (easing: EasingFunction): EasingFunction => t => (t < 0.5 ? easing(t * 2) / 2 : 1 - easing((1 - t) * 2) / 2),
}

export type { EasingFunction }
