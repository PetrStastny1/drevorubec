import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buy, nextPrice } from './shop.ts'
import { NO_GEAR } from './run.ts'

test('steps cost more each time and stop at the top', () => {
  const gear = { ...NO_GEAR }
  assert.equal(buy(gear, 'axe', 10), null)
  assert.equal(buy(gear, 'axe', 100), 20)
  assert.equal(gear.axe, 1)
  assert.equal(nextPrice(gear, 'axe'), 320)
  gear.axe = 4
  assert.equal(nextPrice(gear, 'axe'), null)
  assert.equal(buy(gear, 'axe', 9999), null)
})

test('later steps open only at their level, so there is always something new to save for', async () => {
  const { opensAt, OPENS, ITEMS, PRICES } = await import('./shop.ts')
  const gear = { ...NO_GEAR, axe: 2 }
  assert.equal(opensAt(gear, 'axe', 20), 35)
  assert.equal(buy(gear, 'axe', 9999, 20), null)
  assert.notEqual(buy(gear, 'axe', 9999, 35), null)
  for (const it of ITEMS) assert.equal(OPENS[it].length, PRICES[it].length, it)
})

test('the lucky coin pays more per log and the magnet reaches further aside', async () => {
  const { startRun, step } = await import('./run.ts')
  const lv = { coins: [], place: 0, speed: 7, finish: 30, obs: [{ kind: 'log' as const, z: 10, len: 1, lanes: 7, warn: false, tutorial: false, phase: 0 }] }
  const paid = (luck: number) => { const r = startRun(lv, false, { ...NO_GEAR, luck }); for (let i = 0; i < 600 && !r.won && !r.dead; i++) step(r, 'chop'); return r.coins }
  assert.equal(paid(3) - paid(0), 3)
  const side = { coins: [{ z: 10, lane: 1, y: 1 }], place: 0, speed: 7, finish: 20, obs: [] }
  const got = (magnet: number) => { const r = startRun(side as never, false, { ...NO_GEAR, magnet }); for (let i = 0; i < 600 && !r.won; i++) step(r, 'none'); return r.picked }
  assert.equal(got(0), 0)
  // even the first step catches a coin one lane over; the top one a coin two lanes over and up high
  assert.equal(got(1), 1)
  assert.equal(got(3), 1)
  const far = { coins: [{ z: 10, lane: -1, y: 2.1 }], place: 0, speed: 7, finish: 20, obs: [] }
  const farGot = (magnet: number) => { const r = startRun(far as never, false, { ...NO_GEAR, magnet }); r.lane = 1; r.px = 1.6; for (let i = 0; i < 600 && !r.won; i++) step(r, 'none'); return r.picked }
  assert.equal(farGot(1), 0)
  assert.equal(farGot(3), 1)
})
