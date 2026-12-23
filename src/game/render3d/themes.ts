// The look of each level: eight places in turn, each seen at a different time of day as the levels go on,
// so no two levels in a row (and no two of the first 24) look the same. Read by the renderer only.

export type Crown = 'pine' | 'round' | 'snowpine' | 'rock' | 'willow' | 'blossom'
export type Drift = 'leaves' | 'snow' | 'fireflies' | 'petals' | 'dust' | 'none'

export interface Theme {
  key: string
  /** Sky from the top down to the horizon (also the fog colour). */
  top: string
  mid: string
  horizon: string
  fogNear: number
  fogFar: number
  sun: string
  sunPower: number
  /** Sun direction: height 0..1 and side -1..1. */
  sunHigh: number
  sunSide: number
  skyLight: string
  groundLight: string
  /** What stands beside and below the walkway. */
  crown: Crown
  crownColors: string[]
  trunk: string
  /** How many trees (1 = the full forest). */
  density: number
  mist: string
  mistAlpha: number
  floor: string
  drift: Drift
  driftColors: string[]
  /** Tint of the planks, the rope rails and the posts; how bright the lanterns glow. */
  planks: string
  rope: string
  post: string
  lanterns: number
}

const BASE: Omit<Theme, 'key'> = {
  top: '#5f9fe0', mid: '#a9cdef', horizon: '#f2dcb6', fogNear: 30, fogFar: 170,
  sun: '#ffe2b8', sunPower: 2.4, sunHigh: 0.75, sunSide: -0.6, skyLight: '#cfe3ff', groundLight: '#6b4a2b',
  crown: 'pine', crownColors: ['#2f6b3a', '#3b7d3f', '#2a5e45', '#4a8a3a', '#356f4f', '#5c8f3e'], trunk: '#5a3a24', density: 1,
  mist: '#fff5e8', mistAlpha: 1, floor: '#efe0c4',
  drift: 'leaves', driftColors: ['#d9731f', '#e9a52b', '#9bb03a', '#b8441c'],
  planks: '#ffffff', rope: '#d8b27a', post: '#6e4126', lanterns: 1.4,
}

const PLACES: Theme[] = [
  { ...BASE, key: 'pines' },
  {
    ...BASE, key: 'autumn', top: '#6aa0d8', mid: '#cfe0ee', horizon: '#f4d4a0', sun: '#ffd49a', groundLight: '#7a4a22',
    crown: 'round', crownColors: ['#d9731f', '#e9a52b', '#b8441c', '#c9862a', '#8f3d1c', '#e0b23a'], trunk: '#4a3020',
    floor: '#e8c38f', mist: '#ffeedd', driftColors: ['#d9731f', '#e9a52b', '#b8441c', '#c9862a'], planks: '#fff0dc',
  },
  {
    ...BASE, key: 'winter', top: '#7fa8d4', mid: '#d6e4f1', horizon: '#eef3f8', fogNear: 22, fogFar: 140,
    sun: '#fff4e6', sunPower: 2.1, skyLight: '#e4efff', groundLight: '#8a96a8',
    crown: 'snowpine', crownColors: ['#2c5a46', '#dfe8ee', '#335f4a', '#eef3f6', '#2a4f45', '#d6e2ea'], trunk: '#4a3a30',
    floor: '#f4f7fb', mist: '#ffffff', drift: 'snow', driftColors: ['#ffffff'], planks: '#e9eef3', rope: '#cfc6b6', post: '#5a4636',
  },
  {
    ...BASE, key: 'gorge', top: '#3f7fd0', mid: '#9cc4ee', horizon: '#dfe8ef', fogNear: 40, fogFar: 220,
    sun: '#fff0d8', sunPower: 2.6, skyLight: '#d4e6ff', groundLight: '#5a5f66',
    crown: 'rock', crownColors: ['#8a8f96', '#9aa0a6', '#7b8088', '#a7a29a'], trunk: '#5b5f66', density: 0.55,
    floor: '#8fa7b8', mist: '#eef4fa', mistAlpha: 0.7, drift: 'none', driftColors: [], rope: '#c9a46a',
  },
  {
    ...BASE, key: 'swamp', top: '#7f9f8c', mid: '#c4d2b4', horizon: '#d6dbbc', fogNear: 16, fogFar: 120,
    sun: '#f4f0c8', sunPower: 1.9, skyLight: '#dfe8cf', groundLight: '#4f5a36',
    crown: 'willow', crownColors: ['#6b7a3a', '#55663a', '#7d8b48', '#4e5f34', '#8a9450'], trunk: '#3e3424',
    floor: '#5f7350', mist: '#e6efd6', mistAlpha: 1.2, drift: 'fireflies', driftColors: ['#e8ff8a'], planks: '#d8d6bc', post: '#4f3a26',
  },
  {
    ...BASE, key: 'night', top: '#0c1838', mid: '#1f3566', horizon: '#41507e', fogNear: 18, fogFar: 130,
    sun: '#b8c8ff', sunPower: 1.1, sunHigh: 0.6, sunSide: 0.5, skyLight: '#7f95d8', groundLight: '#2a2440',
    crownColors: ['#1f3f3a', '#244a40', '#1b3833', '#2c4f44'], trunk: '#2e2420',
    floor: '#2c3550', mist: '#8a9ac8', mistAlpha: 0.7, drift: 'fireflies', driftColors: ['#ffe27a'], planks: '#c9c2d8', lanterns: 3.2,
  },
  {
    ...BASE, key: 'canyon', top: '#4c63a8', mid: '#f0a678', horizon: '#ffd08e', fogNear: 30, fogFar: 200,
    sun: '#ffb070', sunPower: 2.7, sunHigh: 0.35, sunSide: 0.7, skyLight: '#ffd9b0', groundLight: '#7a3a20',
    crown: 'rock', crownColors: ['#b5532e', '#c96a3a', '#a2482a', '#d48450', '#8e3f24'], trunk: '#7a3a22', density: 0.6,
    floor: '#c98a5a', mist: '#ffe0c0', mistAlpha: 0.6, drift: 'dust', driftColors: ['#f0c090'], planks: '#ffe2c8',
  },
  {
    ...BASE, key: 'blossom', top: '#5aa8e8', mid: '#c4e2f6', horizon: '#f6e6ee', sun: '#fff0f0', groundLight: '#6b4a4a',
    crown: 'blossom', crownColors: ['#f4a7c0', '#f7c4d4', '#e88aa8', '#ffffff', '#7fb24a', '#f2b6c8'], trunk: '#e8e4dc',
    floor: '#efe0e6', mist: '#fff4f8', drift: 'petals', driftColors: ['#f7c4d4', '#ffffff', '#f4a7c0'], planks: '#fff4f0',
  },
]

/** Time of day laid over a place: as it is, morning haze, golden evening. */
function timeOfDay(t: Theme, which: number): Theme {
  if (which === 0 || t.key === 'night') return t
  if (which === 1) return { ...t, key: `${t.key}-morning`, sunHigh: 0.45, sunSide: 0.7, sunPower: t.sunPower * 0.9, fogNear: t.fogNear * 0.8, fogFar: t.fogFar * 0.85, mistAlpha: t.mistAlpha * 1.25, sun: '#fff2dc' }
  return { ...t, key: `${t.key}-evening`, sunHigh: 0.3, sunSide: -0.8, sun: '#ffc27a', sunPower: t.sunPower * 1.05, horizon: mixHex(t.horizon, '#ffc48a', 0.45), mid: mixHex(t.mid, '#f6c6a0', 0.35) }
}

function mixHex(a: string, b: string, k: number): string {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16)
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k)
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`
}

export const PLACE_COUNT = PLACES.length

/** The look of level `index` (0-based): the place changes every level, the time of day every round of places. */
export function themeFor(index: number): Theme {
  const place = PLACES[index % PLACES.length]!
  const t = timeOfDay(place, Math.floor(index / PLACES.length) % 3)
  // a livelier, slightly comic look: richer leaves and a little more sun
  return { ...t, crownColors: t.crownColors.map((c) => saturate(c, 1.25)), sunPower: t.sunPower * 1.12 }
}

function saturate(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  const grey = (ch[0]! + ch[1]! + ch[2]!) / 3
  const out = ch.map((v) => Math.max(0, Math.min(255, Math.round(grey + (v - grey) * k))))
  return `#${((out[0]! << 16) | (out[1]! << 8) | out[2]!).toString(16).padStart(6, '0')}`
}

/** What the path itself is made of. Changes every level, out of step with the places, so the pairs keep changing too. */
export type TrackKind = 'boardwalk' | 'rope' | 'logs' | 'stone' | 'rails' | 'trunk'
export const TRACKS: TrackKind[] = ['boardwalk', 'rope', 'logs', 'stone', 'rails', 'trunk']

/** The track of level `index` (0-based): never the same as the level before. */
export function trackFor(index: number): TrackKind {
  return TRACKS[(index * 5 + 2 * Math.floor(index / 12)) % TRACKS.length]!
}
