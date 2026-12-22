import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buy, nextPrice } from './shop.ts'

test('steps cost more each time and stop at the top', () => {
  const gear = { axe: 0, helmet: 0, boots: 0 }
  assert.equal(buy(gear, 'axe', 10), null)
  assert.equal(buy(gear, 'axe', 50), 10)
  assert.equal(gear.axe, 1)
  assert.equal(nextPrice(gear, 'axe'), 120)
  gear.axe = 3
  assert.equal(nextPrice(gear, 'axe'), null)
  assert.equal(buy(gear, 'axe', 9999), null)
})
