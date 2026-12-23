// The shop: coins buy gear one step at a time. The axe, helmet and boots come in four sets (Professional, Master
// Lumberjack, Golden, Legendary); the magnet, the lucky coin and the second wind add their own help. Pure rules, no storage.
import type { Gear } from './run.ts'

export type Item = keyof Gear
export const ITEMS: Item[] = ['axe', 'helmet', 'boots', 'magnet', 'luck', 'wind']
/** Price of each step, in order; the item's top step is the length of its list. */
export const PRICES: Record<Item, number[]> = {
  axe: [80, 320, 700, 1500],
  helmet: [100, 380, 800, 1600],
  boots: [80, 320, 700, 1500],
  magnet: [200, 500, 1000],
  luck: [250, 600, 1200],
  wind: [1800],
}
export const maxStep = (item: Item): number => PRICES[item].length
/** The level each step opens at, so there is always something new to save up for, right to level 100. */
export const OPENS: Record<Item, number[]> = {
  axe: [1, 1, 35, 70],
  helmet: [1, 1, 40, 75],
  boots: [1, 1, 30, 65],
  magnet: [12, 28, 50],
  luck: [20, 45, 80],
  wind: [55],
}
/** The level the next step opens at, if the player has not reached it yet (reached: the highest level open, 1-based). */
export const opensAt = (gear: Gear, item: Item, reached: number): number | null => {
  const at = OPENS[item][gear[item]]
  return at !== undefined && reached < at ? at : null
}

/** Price of the next step, or null when the item is at its top step. */
export const nextPrice = (gear: Gear, item: Item): number | null => (gear[item] >= maxStep(item) ? null : PRICES[item][gear[item]]!)

/** Buys the next step if the coins reach; returns the coins left, or null if it cannot be bought. */
export function buy(gear: Gear, item: Item, coins: number, reached = 100): number | null {
  const price = nextPrice(gear, item)
  if (price === null || coins < price || opensAt(gear, item, reached) !== null) return null
  gear[item]++
  return coins - price
}
