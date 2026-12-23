// The shop: coins buy three pieces of gear, each in two sets (Professional, then Master Lumberjack), bought one piece at a time. Pure rules, no storage.
import type { Gear } from './run.ts'

export type Item = keyof Gear
export const ITEMS: Item[] = ['axe', 'helmet', 'boots']
export const MAX_STEP = 2
/** Price of the next step (1 Professional, 2 Master) of each item. */
const PRICES: Record<Item, [number, number]> = {
  axe: [80, 320],
  helmet: [100, 380],
  boots: [80, 320],
}

/** Price of the next step, or null when the item is at its top step. */
export const nextPrice = (gear: Gear, item: Item): number | null => (gear[item] >= MAX_STEP ? null : PRICES[item][gear[item]]!)

/** Buys the next step if the coins reach; returns the coins left, or null if it cannot be bought. */
export function buy(gear: Gear, item: Item, coins: number): number | null {
  const price = nextPrice(gear, item)
  if (price === null || coins < price) return null
  gear[item]++
  return coins - price
}
