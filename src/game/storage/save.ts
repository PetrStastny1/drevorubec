// Versioned save in localStorage.
import type { Gear } from '../logic/run.ts'

export interface Save { v: 1; unlocked: number; wood: number; coins: number; gear: Gear; sound: boolean; seenRotten: boolean }
const KEY = 'drevorubec.save.v1'
const fresh = (): Save => ({ v: 1, unlocked: 0, wood: 0, coins: 0, gear: { axe: 0, helmet: 0, boots: 0 }, sound: true, seenRotten: false })
const step = (n: unknown) => Math.max(0, Math.min(3, Number(n) | 0))

export function loadSave(): Save {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!raw || raw.v !== 1) return fresh()
    const g = raw.gear ?? {}
    return { ...fresh(), ...raw, unlocked: Math.max(0, Math.min(99, raw.unlocked | 0)), wood: Math.max(0, raw.wood | 0), coins: Math.max(0, raw.coins | 0),
      gear: { axe: step(g.axe), helmet: step(g.helmet), boots: step(g.boots) } }
  } catch {
    return fresh()
  }
}

export function writeSave(s: Save): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode: play on without saving */ }
}
