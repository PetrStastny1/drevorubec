import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dailyGift, DAILY } from './rewards.ts'

test('the daily gift grows day by day, waits a day, and starts again after a missed day', () => {
  assert.deepEqual(dailyGift(null, 0, '2027-01-10'), { coins: DAILY[0], streak: 1 })
  assert.equal(dailyGift('2027-01-10', 1, '2027-01-10'), null)
  assert.deepEqual(dailyGift('2027-01-10', 1, '2027-01-11'), { coins: DAILY[1], streak: 2 })
  assert.deepEqual(dailyGift('2027-01-10', 5, '2027-01-13'), { coins: DAILY[0], streak: 1 })
  assert.deepEqual(dailyGift('2027-01-31', 9, '2027-02-01'), { coins: DAILY[6], streak: 10 })
})

test('stars: one for the finish, more for coins, three only without a knock', async () => {
  const { levels } = await import('./levels.ts')
  const { playLevel } = await import('./bot.ts')
  const run = playLevel(levels()[0]!)
  const { starsFor } = await import('./rewards.ts')
  assert.equal(run.won, true)
  const share = run.picked / run.level.coins.length
  assert.equal(starsFor(run), share >= 0.85 ? 3 : share >= 0.5 ? 2 : 1)
  run.picked = run.level.coins.length
  assert.equal(starsFor(run), 3)
  run.revived = true
  assert.equal(starsFor(run), 2)
})
