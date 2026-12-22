import { test } from 'node:test'
import assert from 'node:assert/strict'
import { levels, LEVEL_COUNT } from './levels.ts'
import { playLevel } from './bot.ts'
import { startRun, step, type Run } from './run.ts'

const runUntil = (run: Run, pred: (r: Run) => boolean, act: (r: Run) => 'none' | 'chop' | 'jump' | 'left' | 'right' = () => 'none') => {
  for (let i = 0; i < 60 * 60 && !pred(run); i++) step(run, act(run))
}

test('there are 100 levels and the bot finishes every one', () => {
  const all = levels()
  assert.equal(all.length, LEVEL_COUNT)
  const failed = all.map((l, i) => [i + 1, playLevel(l).dead] as const).filter(([, d]) => d)
  assert.deepEqual(failed, [])
})

test('running into a log without chopping ends the run', () => {
  const run = startRun({ place: 0, speed: 7, finish: 60, obs: [{ kind: 'log', z: 10, len: 1, lanes: 7, warn: false, tutorial: false }] })
  runUntil(run, (r) => !!r.dead || r.won)
  assert.equal(run.dead, 'log')
})

test('a tap just before the log chops it and counts the wood', () => {
  const run = startRun({ place: 0, speed: 7, finish: 30, obs: [{ kind: 'log', z: 10, len: 1, lanes: 7, warn: false, tutorial: false }] })
  runUntil(run, (r) => r.pz > 8)
  step(run, 'chop')
  runUntil(run, (r) => !!r.dead || r.won)
  assert.equal(run.won, true)
  assert.equal(run.wood, 1)
})

test('the first log slows time and waits for a tap', () => {
  const run = startRun(levels()[0])
  runUntil(run, (r) => r.hint !== null)
  assert.equal(run.hint, 'chop')
  step(run, 'chop')
  assert.equal(run.hint, null)
  assert.equal(run.wood, 1)
})

test('a swipe up clears a gap, standing still does not', () => {
  const gap = { kind: 'gap' as const, z: 10, len: 2.6, lanes: 7, warn: false, tutorial: false }
  const fall = startRun({ place: 0, speed: 7, finish: 30, obs: [gap] })
  runUntil(fall, (r) => !!r.dead || r.won)
  assert.equal(fall.dead, 'gap')
  const jump = startRun({ place: 0, speed: 7, finish: 30, obs: [gap] })
  runUntil(jump, (r) => r.pz > 9.6)
  step(jump, 'jump')
  runUntil(jump, (r) => !!r.dead || r.won)
  assert.equal(jump.won, true)
})

test('the falling tree lands on a player who does nothing', () => {
  for (const [speed, warn] of [[7, false], [11.7, true], [11.7, false]] as const) {
    const run = startRun({ place: 0, speed, finish: 60, obs: [{ kind: 'tree', z: 25, len: 1, lanes: 7, warn, tutorial: false }] })
    let before = false
    runUntil(run, (r) => !!r.dead || r.won, (r) => { before ||= r.obs[0]!.landed; return 'none' })
    assert.equal(run.dead, 'tree')
    assert.equal(before, false, `killed the moment it lands, not by running into it later (speed ${speed})`)
  }
})
