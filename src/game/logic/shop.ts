// The shop: coins buy three upgrades, three steps each. Pure rules, no storage.
import type { Gear } from './run.ts'

export type Item = keyof Gear
export const ITEMS: Item[] = ['axe', 'helmet', 'boots']
export const MAX_STEP = 3
/** Price of the next step (1..3) of each item. */
const PRICES: Record<Item, [number, number, number]> = {
  axe: [40, 120, 300],
  helmet: [60, 160, 360],
  boots: [40, 120, 300],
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
