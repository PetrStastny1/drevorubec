// Versioned save in localStorage.
export interface Save { v: 1; unlocked: number; wood: number; sound: boolean; seenRotten: boolean }
const KEY = 'drevorubec.save.v1'
const fresh = (): Save => ({ v: 1, unlocked: 0, wood: 0, sound: true, seenRotten: false })

export function loadSave(): Save {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!raw || raw.v !== 1) return fresh()
    return { ...fresh(), ...raw, unlocked: Math.max(0, Math.min(99, raw.unlocked | 0)), wood: Math.max(0, raw.wood | 0) }
  } catch {
    return fresh()
  }
}

export function writeSave(s: Save): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode: play on without saving */ }
}
