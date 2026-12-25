// The whole page is one number: `c`, the section you are in plus how far through it you are (2.5 = half of the third).
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
export const mix = (a, b, t) => a + (b - a) * t
export const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t) }

/** track(c0, v0, c1, v1, …) → a function of c that eases from value to value and rests in between. */
export function track(...p) {
  for (let i = 2; i < p.length; i += 2) if (!(p[i] >= p[i - 2])) throw new Error(`track runs backwards at ${p[i]}`)
  return (c) => {
    if (c <= p[0]) return p[1]
    for (let i = 2; i < p.length; i += 2) if (c <= p[i]) return mix(p[i - 1], p[i + 1], ease((c - p[i - 2]) / (p[i] - p[i - 2] || 1)))
    return p[p.length - 1]
  }
}

const PI = Math.PI
/** Every movement on the page. Lengths are millimetres, angles radians; x and y of the rig are parts of the view. */
export const T = {
  x: track(0, 0.2, 0.5, 0.2, 0.9, -0.13, 2.76, -0.13, 2.98, 0.17, 3.85, 0.17, 4.2, 0.17, 5.83, 0.17, 5.94, 0, 6.8, 0, 6.94, 0.17, 7.28, 0.17, 7.52, 0.23, 7.74, 0.17, 8, 0.17, 8.6, 0.2, 9, 0.2),
  y: track(0, 0, 5.83, 0, 5.94, -0.17, 6.79, -0.17, 6.94, -0.03, 7.2, 0, 9, 0),
  s: track(0, 1.24, 0.5, 1.62, 0.92, 1.2, 2.8, 1.2, 3.2, 2.05, 3.7, 1.9, 4.2, 1.08, 5, 1.08, 5.15, 1.45, 5.82, 1.45, 5.94, 1.12, 6.55, 1.12, 6.64, 0.86, 6.78, 0.94, 6.94, 1.3, 7.24, 1.3, 7.52, 1.5, 7.74, 2.05, 8, 2.05, 8.6, 1.2),
  rx: track(0, 0.1, 0.5, -0.22, 0.95, 0.04, 2.8, 0.04, 3.2, -0.3, 3.8, -0.12, 4.3, 0.3, 4.9, 0.24, 5.1, 0.06, 6.55, 0.04, 6.6, 0, 6.77, -0.85, 7.2, -0.9, 7.55, -0.9, 7.8, -0.72, 8.1, -0.72, 8.5, 0.08),
  ry: track(0, -0.5, 0.5, 0.5, 1, 0.34, 1.45, -0.12, 1.9, -0.3, 2.85, -0.2, 3.2, -0.36, 3.8, 0.1, 4.35, -1.02, 4.9, -0.78, 5.12, -0.42, 5.5, 0.3, 5.9, -0.3, 6.3, -0.42, 6.55, 0, 6.9, 0, 7.2, 0.3, 7.8, 0.12, 8.5, -0.3, 9.3, -0.36, 9.8, -0.26),
  // The point of the machine that sits in the middle of the view.
  fx: track(2.9, 0, 3.2, 8, 3.7, 4, 4.1, 0, 7.4, 0, 7.76, -4, 8.1, 0),
  fy: track(0, 0, 0.5, -4, 0.95, 0, 2.9, 0, 3.2, 12, 3.7, 8, 4.1, 0, 7.4, 0, 7.76, 16, 8.1, 0),
  phone: track(3.58, 0, 3.86, 1, 8.55, 1, 9.05, 0),              // 0 = here, 1 = gone
  out: track(3.46, 0, 3.74, 1, 8.5, 1, 8.5001, 0),              // the machine leaves the phone
  door: track(1, 0, 1.42, 2.2, 2.68, 2.2, 2.96, 0, 6.28, 0, 6.54, PI, 6.6, PI, 6.77, 1.92, 7.1, 1.92, 8.4, 1.92, 8.45, 2.2, 9.36, 2.2, 9.62, 0),
  apart: track(4.1, 0, 4.5, 1, 4.78, 1, 5.04, 0),
  head: track(3.02, 0, 3.24, 1, 3.95, 1, 4.1, 0, 9.62, 0, 9.75, 1),
  press: track(2.98, 0, 3.08, 1, 3.95, 1, 4.05, 0, 9.62, 0, 9.7, 1),
  tapeIn: track(1.64, 1, 1.98, 0, 2.05, 0, 2.48, 1, 7.4, 1, 7.41, 0, 9, 0, 9.24, 1),   // 0 = flying free, 1 = over the well
  tapeUp: track(1.54, 0, 1.66, 26, 2.48, 26, 2.62, 0, 7.4, 0, 7.41, 26, 9.22, 26, 9.34, 0),
  duo: track(5.92, 1, 6.19, 0, 7.06, 0, 7.24, 1),                // the two halves of the folding phone: 0 = closed round the machine
  turn: track(6.6, 0, 6.77, -PI / 2),
  centre: track(6.28, -41.5, 6.54, 0, 6.6, 0, 6.77, -22, 7.2, -36),
  works: track(6.61, 0, 6.69, -52),
  deck: track(6.65, -52, 6.73, 0, 7.84, 0, 8.04, -1),
  covers: track(6.64, 0, 6.72, 1),
  lid: track(7.08, 0, 7.24, 1),
  leave: track(7.78, 0, 8.02, 1),                               // the record player goes down out of the picture
  armUp: track(7.26, 0.25, 7.32, 1, 7.48, 1, 7.56, 0),
  arm: track(7.3, 0, 7.48, 1),
  mine: track(7.76, 0, 8.06, 1),                                // the tape you write on
}

/** Where a visitor who asked for less motion stands still in each section. */
export const REST = [0.2, 1.55, 2.58, 3.4, 4.6, 5.5, 6.6, 7.7, 8.4, 9.8]

const PAGE = ['#f3e6c8', '#f0a135', '#f9c513', '#2b1710', '#e9dcc3', null, '#f6ead2', '#2b1710', '#f0a135', '#f3e6c8']
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
export const blend = (a, b, t) => rgb(a).map((v, i) => Math.round(mix(v, rgb(b)[i], t)))
/** The colour behind everything at c; `paint` = colour of the skins section right now. */
export function pageColour(c, paint) {
  const i = Math.min(9, Math.floor(c + 0.2)), at = (k) => PAGE[k] ?? paint
  return blend(at(Math.max(0, i - 1)), at(i), ease((c + 0.2 - i) / 0.17))
}
export const isDark = ([r, g, b]) => (0.2126 * (r / 255) ** 2.2 + 0.7152 * (g / 255) ** 2.2 + 0.0722 * (b / 255) ** 2.2) < 0.17
