// Versioned save in localStorage.
import { NO_GEAR, type Gear } from '../logic/run.ts'
import { ITEMS, maxStep, type Item } from '../logic/shop.ts'

export interface Save {
  v: 1; unlocked: number; wood: number; coins: number; gear: Gear; sound: boolean; seenRotten: boolean
  /** The tunes on or off (the sounds have their own switch). */
  music: boolean
  /** Best stars per level (index 0 = level 1). */
  stars: number[]
  /** Shirts owned and the one worn. */
  outfits: string[]; outfit: string
  /** Daily gift: the last day it was taken ('YYYY-MM-DD') and how many days in a row. */
  dailyLast: string | null; dailyStreak: number
  /** The bear smashed the axe last level: the next level is run with the old basic axe. */
  oldAxe: boolean
  /** The endless walkway: the furthest run, in metres. */
  endlessBest: number
}
const KEY = 'drevorubec.save.v1'
const fresh = (): Save => ({ v: 1, unlocked: 0, wood: 0, coins: 0, gear: { ...NO_GEAR }, sound: true, music: true, seenRotten: false,
  stars: [], outfits: ['red'], outfit: 'red', dailyLast: null, dailyStreak: 0, oldAxe: false, endlessBest: 0 })
const step = (n: unknown, item: Item) => Math.max(0, Math.min(maxStep(item), Number(n) | 0))

export function loadSave(): Save {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!raw || raw.v !== 1) return fresh()
    const g = raw.gear ?? {}
    return { ...fresh(), ...raw, unlocked: Math.max(0, Math.min(99, raw.unlocked | 0)), wood: Math.max(0, raw.wood | 0), coins: Math.max(0, raw.coins | 0),
      gear: Object.fromEntries(ITEMS.map((it) => [it, step(g[it], it)])) as unknown as Gear,
      stars: Array.isArray(raw.stars) ? raw.stars.slice(0, 100).map((n: unknown) => Math.max(0, Math.min(3, Number(n) | 0))) : [],
      outfits: Array.isArray(raw.outfits) ? [...new Set(['red', ...raw.outfits.filter((x: unknown) => typeof x === 'string')])] : ['red'],
      outfit: typeof raw.outfit === 'string' ? raw.outfit : 'red',
      dailyLast: typeof raw.dailyLast === 'string' ? raw.dailyLast : null, dailyStreak: Math.max(0, raw.dailyStreak | 0), oldAxe: raw.oldAxe === true, endlessBest: Math.max(0, Number(raw.endlessBest) || 0), music: raw.music !== false }
  } catch {
    return fresh()
  }
}

export function writeSave(s: Save): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode: play on without saving */ }
}
