import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buy, nextPrice } from './shop.ts'

test('steps cost more each time and stop at the top', () => {
  const gear = { axe: 0, helmet: 0, boots: 0 }
  assert.equal(buy(gear, 'axe', 10), null)
  assert.equal(buy(gear, 'axe', 100), 20)
  assert.equal(gear.axe, 1)
  assert.equal(nextPrice(gear, 'axe'), 320)
  gear.axe = 2
  assert.equal(nextPrice(gear, 'axe'), null)
  assert.equal(buy(gear, 'axe', 9999), null)
})
