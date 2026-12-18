/**
 * Draws a line icon into pixels.
 *
 * NitroUI 0.6.1 draws images but no vector paths, and the kit's icons are
 * Lucide glyphs: SVG elements on a 24 by 24 grid, stroked with round caps and
 * joins. A round stroke is every point within half the stroke width of the
 * path, so the picture is exact from one distance per pixel, with no path
 * renderer. The result is white with the shape in its alpha; the image view
 * tints it.
 */
type Attrs = Readonly<Record<string, string>>
export type GlyphNode = readonly [tag: string, attrs: Attrs]

interface Shape {
  /** Flattened subpaths, as x, y pairs on the 24 unit grid. */
  subpaths: { points: number[]; closed: boolean }[]
  filled: boolean
  stroked: boolean
}

const GRID = 24
const NUMBER = /[+-]?(?:\d*\.\d+|\d+\.?)(?:[eE][+-]?\d+)?/y

function numberOf(value: string | undefined, fallback = 0): number {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isNaN(parsed) ? fallback : parsed
}

/** Appends an elliptical arc from the current point, as SVG's `A` command defines it. */
function arcTo(points: number[], x0: number, y0: number, rx: number, ry: number, rotation: number, large: boolean, sweep: boolean, x: number, y: number): void {
  if (rx === 0 || ry === 0 || (x0 === x && y0 === y)) {
    points.push(x, y)
    return
  }
  rx = Math.abs(rx)
  ry = Math.abs(ry)
  const phi = (rotation * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (x0 - x) / 2
  const dy = (y0 - y) / 2
  const x1 = cos * dx + sin * dy
  const y1 = -sin * dx + cos * dy
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
  if (lambda > 1) {
    rx *= Math.sqrt(lambda)
    ry *= Math.sqrt(lambda)
  }
  const numerator = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1
  const denominator = rx * rx * y1 * y1 + ry * ry * x1 * x1
  const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, numerator / denominator))
  const cxp = (factor * rx * y1) / ry
  const cyp = (-factor * ry * x1) / rx
  const cx = cos * cxp - sin * cyp + (x0 + x) / 2
  const cy = sin * cxp + cos * cyp + (y0 + y) / 2
  const start = Math.atan2((y1 - cyp) / ry, (x1 - cxp) / rx)
  let delta = Math.atan2((-y1 - cyp) / ry, (-x1 - cxp) / rx) - start
  if (sweep && delta < 0) delta += 2 * Math.PI
  if (!sweep && delta > 0) delta -= 2 * Math.PI
  const steps = Math.max(2, Math.ceil(Math.abs(delta) / (Math.PI / 20)))
  for (let step = 1; step <= steps; step++) {
    const angle = start + (delta * step) / steps
    const px = rx * Math.cos(angle)
    const py = ry * Math.sin(angle)
    points.push(cos * px - sin * py + cx, sin * px + cos * py + cy)
  }
}

const CURVE_STEPS = 14

function parsePath(d: string): Shape['subpaths'] {
  const subpaths: Shape['subpaths'] = []
  let points: number[] = []
  let position = 0
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  let controlX = 0
  let controlY = 0
  let previous = ''
  const length = d.length

  const skip = () => {
    while (position < length) {
      const code = d.charCodeAt(position)
      if (code === 32 || code === 44 || code === 9 || code === 10 || code === 13) position++
      else break
    }
  }
  const number = (): number => {
    skip()
    NUMBER.lastIndex = position
    const match = NUMBER.exec(d)
    if (match === null) {
      position = length
      return 0
    }
    position = NUMBER.lastIndex
    return Number.parseFloat(match[0])
  }
  const flag = (): boolean => {
    skip()
    const value = d.charAt(position) === '1'
    position++
    return value
  }
  const hasNumber = (): boolean => {
    skip()
    if (position >= length) return false
    const code = d.charCodeAt(position)
    return (code >= 48 && code <= 57) || code === 43 || code === 45 || code === 46
  }
  const finish = (closed: boolean) => {
    if (points.length >= 2) subpaths.push({ points: points, closed: closed })
    points = []
  }

  while (position < length) {
    skip()
    if (position >= length) break
    let command = d.charAt(position)
    if (/[a-zA-Z]/.test(command)) position++
    else command = previous === 'M' ? 'L' : previous === 'm' ? 'l' : previous
    if (command === '') break
    const relative = command === command.toLowerCase()
    const upper = command.toUpperCase()
    do {
      const baseX = relative ? x : 0
      const baseY = relative ? y : 0
      if (upper === 'M') {
        finish(false)
        x = baseX + number()
        y = baseY + number()
        startX = x
        startY = y
        points.push(x, y)
        // Further pairs after a move are lines.
        command = relative ? 'l' : 'L'
        previous = command
        if (hasNumber()) {
          while (hasNumber()) {
            x = (relative ? x : 0) + number()
            y = (relative ? y : 0) + number()
            points.push(x, y)
          }
        }
        break
      } else if (upper === 'L') {
        x = baseX + number()
        y = baseY + number()
        points.push(x, y)
      } else if (upper === 'H') {
        x = baseX + number()
        points.push(x, y)
      } else if (upper === 'V') {
        y = baseY + number()
        points.push(x, y)
      } else if (upper === 'C' || upper === 'S') {
        let x1: number
        let y1: number
        if (upper === 'C') {
          x1 = baseX + number()
          y1 = baseY + number()
        } else {
          const smooth = previous.toUpperCase() === 'C' || previous.toUpperCase() === 'S'
          x1 = smooth ? 2 * x - controlX : x
          y1 = smooth ? 2 * y - controlY : y
        }
        const x2 = baseX + number()
        const y2 = baseY + number()
        const endX = baseX + number()
        const endY = baseY + number()
        for (let step = 1; step <= CURVE_STEPS; step++) {
          const t = step / CURVE_STEPS
          const u = 1 - t
          points.push(
            u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * endX,
            u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * endY,
          )
        }
        controlX = x2
        controlY = y2
        x = endX
        y = endY
      } else if (upper === 'Q' || upper === 'T') {
        let x1: number
        let y1: number
        if (upper === 'Q') {
          x1 = baseX + number()
          y1 = baseY + number()
        } else {
          const smooth = previous.toUpperCase() === 'Q' || previous.toUpperCase() === 'T'
          x1 = smooth ? 2 * x - controlX : x
          y1 = smooth ? 2 * y - controlY : y
        }
        const endX = baseX + number()
        const endY = baseY + number()
        for (let step = 1; step <= CURVE_STEPS; step++) {
          const t = step / CURVE_STEPS
          const u = 1 - t
          points.push(u * u * x + 2 * u * t * x1 + t * t * endX, u * u * y + 2 * u * t * y1 + t * t * endY)
        }
        controlX = x1
        controlY = y1
        x = endX
        y = endY
      } else if (upper === 'A') {
        const rx = number()
        const ry = number()
        const rotation = number()
        const large = flag()
        const sweep = flag()
        const endX = baseX + number()
        const endY = baseY + number()
        arcTo(points, x, y, rx, ry, rotation, large, sweep, endX, endY)
        x = endX
        y = endY
      } else if (upper === 'Z') {
        finish(true)
        x = startX
        y = startY
        points.push(x, y)
        previous = command
        break
      } else {
        position = length
        break
      }
      previous = command
    } while (hasNumber())
  }
  finish(false)
  // A subpath that is only its starting point after a close draws nothing.
  return subpaths.filter(subpath => subpath.points.length >= 4 || subpath.closed === false)
}

function ellipse(cx: number, cy: number, rx: number, ry: number): Shape['subpaths'] {
  const points: number[] = []
  const steps = 56
  for (let step = 0; step < steps; step++) {
    const angle = (2 * Math.PI * step) / steps
    points.push(cx + rx * Math.cos(angle), cy + ry * Math.sin(angle))
  }
  return [{ points: points, closed: true }]
}

function pointList(value: string | undefined): number[] {
  if (value === undefined) return []
  return value.trim().split(/[\s,]+/).map(Number).filter(entry => !Number.isNaN(entry))
}

function shapeOf([tag, attrs]: GlyphNode): Shape {
  let subpaths: Shape['subpaths'] = []
  if (tag === 'path') subpaths = parsePath(attrs.d ?? '')
  else if (tag === 'circle') subpaths = ellipse(numberOf(attrs.cx), numberOf(attrs.cy), numberOf(attrs.r), numberOf(attrs.r))
  else if (tag === 'ellipse') subpaths = ellipse(numberOf(attrs.cx), numberOf(attrs.cy), numberOf(attrs.rx), numberOf(attrs.ry))
  else if (tag === 'line') subpaths = [{ points: [numberOf(attrs.x1), numberOf(attrs.y1), numberOf(attrs.x2), numberOf(attrs.y2)], closed: false }]
  else if (tag === 'polyline') subpaths = [{ points: pointList(attrs.points), closed: false }]
  else if (tag === 'polygon') subpaths = [{ points: pointList(attrs.points), closed: true }]
  else if (tag === 'rect') {
    const x = numberOf(attrs.x)
    const y = numberOf(attrs.y)
    const width = numberOf(attrs.width)
    const height = numberOf(attrs.height)
    let rx = attrs.rx === undefined ? numberOf(attrs.ry) : numberOf(attrs.rx)
    let ry = attrs.ry === undefined ? rx : numberOf(attrs.ry)
    rx = Math.min(rx, width / 2)
    ry = Math.min(ry, height / 2)
    if (rx === 0 || ry === 0) {
      subpaths = [{ points: [x, y, x + width, y, x + width, y + height, x, y + height], closed: true }]
    } else {
      const right = x + width
      const bottom = y + height
      subpaths = parsePath(`M${x + rx} ${y}H${right - rx}A${rx} ${ry} 0 0 1 ${right} ${y + ry}V${bottom - ry}A${rx} ${ry} 0 0 1 ${right - rx} ${bottom}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${bottom - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`)
    }
  }
  const fill = attrs.fill
  return {
    subpaths: subpaths,
    filled: fill !== undefined && fill !== 'none',
    stroked: attrs.stroke !== 'none',
  }
}

/** Whether a point is inside the subpaths, by the non-zero winding rule. */
function winding(subpaths: Shape['subpaths'], px: number, py: number): number {
  let count = 0
  for (const { points } of subpaths) {
    const length = points.length
    for (let index = 0; index < length; index += 2) {
      const ax = points[index] as number
      const ay = points[index + 1] as number
      const next = (index + 2) % length
      const bx = points[next] as number
      const by = points[next + 1] as number
      if (ay <= py) {
        if (by > py && (bx - ax) * (py - ay) - (px - ax) * (by - ay) > 0) count++
      } else if (by <= py && (bx - ax) * (py - ay) - (px - ax) * (by - ay) < 0) count--
    }
  }
  return count
}

/**
 * The glyph as `pixels` by `pixels` RGBA bytes: white, with the shape in the
 * alpha channel. `strokeWidth` is in grid units, as in SVG.
 */
export function rasterizeGlyph(glyph: readonly GlyphNode[], pixels: number, strokeWidth: number): Uint8Array {
  const scale = pixels / GRID
  const radius = (strokeWidth * scale) / 2
  const reach = radius + 1
  const distance = new Float32Array(pixels * pixels).fill(1e6)
  const coverage = new Float32Array(pixels * pixels)

  const segment = (ax: number, ay: number, bx: number, by: number) => {
    const minX = Math.max(0, Math.floor(Math.min(ax, bx) - reach))
    const maxX = Math.min(pixels - 1, Math.ceil(Math.max(ax, bx) + reach))
    const minY = Math.max(0, Math.floor(Math.min(ay, by) - reach))
    const maxY = Math.min(pixels - 1, Math.ceil(Math.max(ay, by) + reach))
    const dx = bx - ax
    const dy = by - ay
    const lengthSquared = dx * dx + dy * dy
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5
      const row = y * pixels
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5
        let t = lengthSquared === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lengthSquared
        t = t < 0 ? 0 : t > 1 ? 1 : t
        const ex = px - (ax + t * dx)
        const ey = py - (ay + t * dy)
        const d = Math.sqrt(ex * ex + ey * ey)
        if (d < (distance[row + x] as number)) distance[row + x] = d
      }
    }
  }

  for (const node of glyph) {
    const shape = shapeOf(node)
    if (shape.stroked && radius > 0) {
      for (const { points, closed } of shape.subpaths) {
        const length = points.length
        if (length === 2) segment((points[0] as number) * scale, (points[1] as number) * scale, (points[0] as number) * scale, (points[1] as number) * scale)
        for (let index = 0; index + 3 < length; index += 2) {
          segment((points[index] as number) * scale, (points[index + 1] as number) * scale, (points[index + 2] as number) * scale, (points[index + 3] as number) * scale)
        }
        if (closed && length >= 4) segment((points[length - 2] as number) * scale, (points[length - 1] as number) * scale, (points[0] as number) * scale, (points[1] as number) * scale)
      }
    }
    if (shape.filled) {
      let minX = pixels
      let minY = pixels
      let maxX = 0
      let maxY = 0
      for (const { points } of shape.subpaths) {
        for (let index = 0; index < points.length; index += 2) {
          const x = (points[index] as number) * scale
          const y = (points[index + 1] as number) * scale
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
      const left = Math.max(0, Math.floor(minX))
      const right = Math.min(pixels - 1, Math.ceil(maxX))
      const top = Math.max(0, Math.floor(minY))
      const bottom = Math.min(pixels - 1, Math.ceil(maxY))
      for (let y = top; y <= bottom; y++) {
        for (let x = left; x <= right; x++) {
          let inside = 0
          for (let sy = 0; sy < 3; sy++) {
            for (let sx = 0; sx < 3; sx++) {
              if (winding(shape.subpaths, (x + (sx + 0.5) / 3) / scale, (y + (sy + 0.5) / 3) / scale) !== 0) inside++
            }
          }
          const index = y * pixels + x
          if (inside / 9 > (coverage[index] as number)) coverage[index] = inside / 9
        }
      }
    }
  }

  const bytes = new Uint8Array(pixels * pixels * 4)
  for (let index = 0; index < pixels * pixels; index++) {
    const stroke = radius + 0.5 - (distance[index] as number)
    const alpha = Math.max(stroke < 0 ? 0 : stroke > 1 ? 1 : stroke, coverage[index] as number)
    const value = Math.round(alpha * 255)
    const offset = index * 4
    // Premultiplied white, which reads the same under either alpha convention.
    bytes[offset] = value
    bytes[offset + 1] = value
    bytes[offset + 2] = value
    bytes[offset + 3] = value
  }
  return bytes
}
