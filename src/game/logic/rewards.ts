// Stars for a finished level, shirts to buy, and the daily gift. Pure rules: dates come in as 'YYYY-MM-DD'.
import type { Run } from './run.ts'

/** 1 star for the finish, 2 with half the coins, 3 with nearly all coins and not a single knock. */
export function starsFor(run: Run): number {
  if (!run.won) return 0
  const all = run.level.coins.length
  const share = all ? run.picked / all : 1
  if (share >= 0.85 && run.shield === run.gear.helmet && !run.revived && !run.mauled) return 3
  return share >= 0.5 ? 2 : 1
}

export interface Outfit { id: string; price: number; shirt: string; pants: string; opens?: number }
/** Shirts for the lumberjack (the plaid keeps its dark lines). The first one is free. */
export const OUTFITS: Outfit[] = [
  { id: 'red', price: 0, shirt: '#c8231b', pants: '#2f4a6b' },
  { id: 'blue', price: 150, shirt: '#1f4f9e', pants: '#3a3a3a' },
  { id: 'green', price: 250, shirt: '#2f7a2a', pants: '#5a4630' },
  { id: 'black', price: 400, shirt: '#2a2a2e', pants: '#2b3d55' },
  { id: 'orange', price: 600, shirt: '#ff7a10', pants: '#2d3f2d' },
  { id: 'gold', price: 1000, shirt: '#d8a21e', pants: '#1e1e22' },
  { id: 'purple', price: 1200, shirt: '#6a2d9e', pants: '#2b2b33', opens: 45 },
  { id: 'teal', price: 1400, shirt: '#13827f', pants: '#3a2f25', opens: 55 },
  { id: 'white', price: 1600, shirt: '#e9e4da', pants: '#2b3d55', opens: 65 },
  { id: 'pink', price: 1800, shirt: '#e0558f', pants: '#2a2a2e', opens: 75 },
  { id: 'brown', price: 2000, shirt: '#7a4a24', pants: '#3e4a2c', opens: 85 },
  { id: 'navy', price: 2400, shirt: '#16264f', pants: '#6b5a3a', opens: 95 },
]

/** Coins for each day in a row (the 7th and later keep the top gift). */
export const DAILY = [20, 30, 40, 60, 80, 100, 150]

/** Days between two 'YYYY-MM-DD' dates. */
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000)

/** The gift waiting today, if any: after a missed day the streak starts again. */
export function dailyGift(last: string | null, streak: number, today: string): { coins: number; streak: number } | null {
  if (last === today) return null
  const next = last && dayDiff(last, today) === 1 ? streak + 1 : 1
  return { coins: DAILY[Math.min(next, DAILY.length) - 1]!, streak: next }
}
