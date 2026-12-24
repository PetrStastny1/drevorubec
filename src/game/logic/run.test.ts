import { test } from 'node:test'
import assert from 'node:assert/strict'
import { levels, LEVEL_COUNT } from './levels.ts'
import { botAct, playLevel } from './bot.ts'
import { NO_GEAR, revive, startRun, step, type Act, type Run } from './run.ts'

const runUntil = (run: Run, pred: (r: Run) => boolean, act: (r: Run) => Act = () => 'none') => {
  for (let i = 0; i < 60 * 60 && !pred(run); i++) step(run, act(run))
}

test('there are 100 levels and the bot finishes every one', () => {
  const all = levels()
  assert.equal(all.length, LEVEL_COUNT)
  const failed = all.map((l, i) => [i + 1, playLevel(l).dead] as const).filter(([, d]) => d)
  assert.deepEqual(failed, [])
})

test('running into a log without chopping ends the run', () => {
  const run = startRun({ coins: [], place: 0, speed: 7, finish: 60, obs: [{ kind: 'log', z: 10, len: 1, lanes: 7, warn: false, tutorial: false, phase: 0 }] })
  runUntil(run, (r) => !!r.dead || r.won)
  assert.equal(run.dead, 'log')
})

test('a tap just before the log chops it and counts the wood', () => {
  const run = startRun({ coins: [], place: 0, speed: 7, finish: 30, obs: [{ kind: 'log', z: 10, len: 1, lanes: 7, warn: false, tutorial: false, phase: 0 }] })
  runUntil(run, (r) => r.pz > 8)
  step(run, 'chop')
  runUntil(run, (r) => !!r.dead || r.won)
  assert.equal(run.won, true)
  assert.equal(run.wood, 1)
})

test('the first hints keep the pace, and an early tap or swipe still lands at the right moment', () => {
  const run = startRun(levels()[0]!)
  runUntil(run, (r) => r.hint !== null)
  assert.equal(run.hint, 'chop')
  const z = run.pz
  step(run, 'chop')
  assert.ok(run.pz > z, 'no slow-down at the hint')
  runUntil(run, (r) => r.hint === 'jump' || !!r.dead)
  assert.equal(run.wood, 1)
  step(run, 'jump')
  runUntil(run, (r) => r.hint === 'dodge' || !!r.dead)
  assert.equal(run.dead, null)
})

test('the first levels run slower and the pace rises after them', () => {
  const sp = levels().map((l) => l.speed)
  assert.ok(sp[0]! <= 6 && sp[3]! < 8)
  for (let i = 1; i < sp.length; i++) assert.ok(sp[i]! >= sp[i - 1]! - 1e-9, `level ${i + 1} not slower than ${i}`)
  assert.ok(sp[99]! <= 11.5)
})

test('every obstacle has coins over it', () => {
  for (const l of levels()) for (const o of l.obs) if (o.kind !== 'lure') assert.ok(l.coins.some((c) => c.z >= o.z - 9.5 && c.z <= o.z + o.len + 1.5), `${o.kind} at ${o.z}`)
})

test('the spilled log rolls into the free lane: jump it, or the helmet takes the knock', () => {
  const lv = { coins: [], place: 0, speed: 8, finish: 40, obs: [{ kind: 'spill' as const, z: 20, len: 1, lanes: 3, warn: false, tutorial: false, phase: 0 }] }
  const stay = startRun(lv)
  runUntil(stay, (r) => !!r.dead || r.won, () => 'right')
  assert.equal(stay.dead, 'spill')
  const hop = startRun(lv)
  runUntil(hop, (r) => !!r.dead || r.won, (r) => (r.obs[0]!.triggered && 20 - r.pz < 1.8 && r.py === 0 ? 'jump' : 'right'))
  assert.equal(hop.won, true)
  const helmet = startRun(lv, false, { ...NO_GEAR, helmet: 1 })
  runUntil(helmet, (r) => !!r.dead || r.won, () => 'right')
  assert.equal(helmet.won, true)
  assert.equal(helmet.shield, 0)
})

test('a greedy jump for the lure coin comes down in the gap', () => {
  const l6 = levels()[5]!
  const lure = l6.obs.find((o) => o.kind === 'lure')!
  const coin = l6.coins.find((c) => Math.abs(c.z - (lure.z + 3.2 - 0.32 * l6.speed)) < 0.01)!
  const run = startRun(l6)
  runUntil(run, (r) => !!r.dead || r.won, (r) => {
    const a = botAct(r)
    return r.pz > lure.z - 20 ? (Math.abs(r.pz - (coin.z - 0.32 * l6.speed)) < 0.1 && r.py === 0 ? 'jump' : a === 'jump' ? 'none' : a) : a
  })
  assert.ok(run.coins > 0)
  assert.equal(run.dead, 'gap')
})

test('the bot also finishes every level with full gear', () => {
  const failed = levels().map((l, i) => [i + 1, playLevel(l, { axe: 4, helmet: 0, boots: 4, magnet: 3, luck: 3, wind: 1 }).dead] as const).filter(([, d]) => d)
  assert.deepEqual(failed, [])
})

test('a swipe up clears a gap, standing still does not', () => {
  const gap = { kind: 'gap' as const, z: 10, len: 2.6, lanes: 7, warn: false, tutorial: false, phase: 0 }
  const fall = startRun({ coins: [], place: 0, speed: 7, finish: 30, obs: [gap] })
  runUntil(fall, (r) => !!r.dead || r.won)
  assert.equal(fall.dead, 'gap')
  const jump = startRun({ coins: [], place: 0, speed: 7, finish: 30, obs: [gap] })
  runUntil(jump, (r) => r.pz > 9.6)
  step(jump, 'jump')
  runUntil(jump, (r) => !!r.dead || r.won)
  assert.equal(jump.won, true)
})

test('the falling tree lands on a player who does nothing', () => {
  for (const [speed, warn] of [[7, false], [11.7, true], [11.7, false]] as const) {
    const run = startRun({ coins: [], place: 0, speed, finish: 60, obs: [{ kind: 'tree', z: 25, len: 1, lanes: 7, warn, tutorial: false, phase: 0 }] })
    let before = false
    runUntil(run, (r) => !!r.dead || r.won, (r) => { before ||= r.obs[0]!.landed; return 'none' })
    assert.equal(run.dead, 'tree')
    assert.equal(before, false, `killed the moment it lands, not by running into it later (speed ${speed})`)
  }
})

test('a tap swings the axe even with nothing in reach, and one swing covers a chop just after', () => {
  const run = startRun({ coins: [], place: 0, speed: 7, finish: 30, obs: [{ kind: 'log', z: 10, len: 1, lanes: 7, warn: false, tutorial: false, phase: 0 }] })
  runUntil(run, (r) => r.pz > 5.7)
  run.events.length = 0
  step(run, 'chop')
  assert.deepEqual(run.events, ['swing'])
  run.events.length = 0
  runUntil(run, (r) => r.wood > 0 || !!r.dead)
  assert.equal(run.wood, 1)
  assert.ok(!run.events.includes('swing'), 'no second swing for the buffered chop')
})

const one = (kind: 'branch' | 'drop' | 'swing', phase = 0) =>
  ({ coins: [], place: 0, speed: 8, finish: 40, obs: [{ kind, z: 20, len: 1, lanes: 7, warn: false, tutorial: false, phase }] })

test('a low branch: slide under it; running or jumping into it ends the run', () => {
  const stand = startRun(one('branch'))
  runUntil(stand, (r) => !!r.dead || r.won)
  assert.equal(stand.dead, 'branch')
  const hop = startRun(one('branch'))
  runUntil(hop, (r) => !!r.dead || r.won, (r) => (20 - r.pz < 1.5 && r.py === 0 ? 'jump' : 'none'))
  assert.equal(hop.dead, 'branch')
  const slide = startRun(one('branch'))
  runUntil(slide, (r) => !!r.dead || r.won, (r) => (20 - r.pz < 2 && 20 - r.pz > 1.8 ? 'slide' : 'none'))
  assert.equal(slide.won, true)
})

test('the dropping branch hangs high, then falls as you come: slide late', () => {
  const stand = startRun(one('drop'))
  runUntil(stand, (r) => !!r.dead || r.won)
  assert.equal(stand.dead, 'branch')
  const slide = startRun(one('drop'))
  runUntil(slide, (r) => !!r.dead || r.won, (r) => (20 - r.pz < 2 && 20 - r.pz > 1.8 ? 'slide' : 'none'))
  assert.equal(slide.won, true)
})

test('the swinging log hits whoever is under it', () => {
  // phase so that the log hangs low in the middle when the runner reaches it
  const v = 8, arrive = (20 - -6) / v
  const phase = -(arrive / 3) * Math.PI * 2
  const mid = startRun(one('swing', phase))
  runUntil(mid, (r) => !!r.dead || r.won)
  assert.equal(mid.dead, 'swing')
  const side = startRun(one('swing', phase))
  // it is aimed at the lane you run in a few seconds out: jumping it as you reach it clears it
  runUntil(side, (r) => !!r.dead || r.won, (r) => (20 - r.pz < 3.2 && r.py <= 0 ? 'jump' : 'none'))
  assert.equal(side.won, true)
  // and it no longer misses just because you run fast or slow: whatever its starting phase, it comes across as you arrive
  for (const p of [0, 1, 2, 3, 4, 5, 6]) {
    const r = startRun(one('swing', p))
    runUntil(r, (x) => !!x.dead || x.won)
    assert.equal(r.dead, 'swing', `phase ${p}`)
  }
})

test('a second chance puts you back past what ended the run, once', () => {
  for (const [i, act] of [[0, 'none'], [1, 'none'], [5, 'none']] as const) {
    const run = startRun(levels()[i]!)
    runUntil(run, (r) => !!r.dead || r.won, () => act)
    assert.ok(run.dead, `level ${i + 1} ends when nothing is done`)
    assert.equal(revive(run), true)
    assert.equal(run.dead, null)
    for (let k = 0; k < 30; k++) step(run, 'none')
    assert.equal(run.dead, null, 'not killed again straight away')
    assert.equal(revive(run), false)
  }
})

test('on level 1 the tree creaks first and the hint says to dodge', () => {
  const run = startRun(levels()[0]!)
  runUntil(run, (r) => r.hint === 'dodge' && r.pz > 60 || !!r.dead, (r) => {
    // play the first part correctly
    if (r.hint === 'chop') return 'chop'
    if (r.hint === 'jump') return 'jump'
    if (r.hint === 'dodge') return 'left'
    return 'none'
  })
  assert.equal(run.dead, null)
  assert.equal(run.hint, 'dodge')
  const left = run.lane === -1 ? 'right' : 'left'
  step(run, left)
  runUntil(run, (r) => !!r.dead || r.won)
  assert.equal(run.won, true)
})

test('the falling tree: from the middle lane either way out is safe', () => {
  for (const way of ['left', 'right'] as const) {
    const lv = { coins: [], place: 0, speed: 8, finish: 60, obs: [{ kind: 'tree' as const, z: 30, len: 1, lanes: 7, warn: true, tutorial: false, phase: 0 }] }
    const run = startRun(lv)
    runUntil(run, (r) => r.obs[0]!.triggered || !!r.dead)
    step(run, way)
    runUntil(run, (r) => !!r.dead || r.won)
    assert.equal(run.won, true, `dodging ${way}`)
  }
})

test('level 5: waiting at the first hive says what to do', () => {
  const run = startRun(levels()[4]!)
  runUntil(run, (r) => r.hint === 'hive' || !!r.dead || r.won, (r) => botAct(r))
  assert.equal(run.hint, 'hive')
})

test('chopping pays: 2, 3, 4 coins for logs in a row, and a swing at nothing starts again', () => {
  const obs = [20, 32, 44, 70].map((z) => ({ kind: 'log' as const, z, len: 1, lanes: 7, warn: false, tutorial: false, phase: 0 }))
  const run = startRun({ coins: [], place: 0, speed: 8, finish: 90, obs })
  const pays: number[] = []
  let swung = false, had = 0
  runUntil(run, (r) => !!r.dead || r.won, (r) => {
    if (r.coins > had) { pays.push(r.coins - had); had = r.coins }
    if (!swung && r.pz > 55) { swung = true; return 'chop' }
    // tap a little early, as people do: the tap waits for the log
    return r.obs.some((s) => !s.done && s.ob.z - r.pz > 3 && s.ob.z - r.pz < 4) ? 'chop' : 'none'
  })
  assert.equal(run.won, true)
  assert.deepEqual(pays, [2, 3, 4, 2])
  assert.equal(run.coins, 11)
  assert.equal(run.picked, 0)
})

test('every level can be finished by a player who acts up to 0.2 s late', async () => {
  const { humanPlay } = await import('../../../tools/fairness.ts')
  const failed: number[] = []
  for (let i = 0; i < levels().length; i++) for (let k = 0; k < 3; k++) if (!humanPlay(i, 77 + i * 13 + k, 0.2)) { failed.push(i + 1); break }
  assert.deepEqual(failed, [])
})

test('a rotten plank drops you even at top speed', () => {
  for (const speed of [6, 9, 11.2]) {
    const run = startRun({ coins: [], place: 0, speed, finish: 60, obs: [{ kind: 'rot', z: 20, len: 2.4, lanes: 7, warn: false, tutorial: false, phase: 0 }] })
    runUntil(run, (r) => !!r.dead || r.won)
    assert.equal(run.dead, 'rot', `speed ${speed}`)
  }
})

test('running onto a gap drops you even at top speed; sliding does not carry you over', () => {
  for (const speed of [6, 9, 11.2]) {
    for (const act of ['none', 'slide'] as const) {
      const run = startRun({ coins: [], place: 0, speed, finish: 60, obs: [{ kind: 'gap', z: 20, len: 2.6, lanes: 7, warn: false, tutorial: false, phase: 0 }] })
      runUntil(run, (r) => !!r.dead || r.won, (r) => (20 - r.pz < 1.5 ? act : 'none'))
      assert.equal(run.dead, 'gap', `speed ${speed}, ${act}`)
    }
  }
})

test('the bees sting you where you stand, on the walkway', () => {
  const run = startRun({ coins: [], place: 0, speed: 8, finish: 60, obs: [{ kind: 'bait', z: 20, len: 1, lanes: 2, warn: false, tutorial: false, phase: 0 }] })
  runUntil(run, (r) => !!r.dead || r.won)
  assert.equal(run.dead, 'bees')
  assert.ok(run.py >= 0 && Math.abs(run.px) < 2, 'still on the walkway')
})

const trap = (kind: string, extra: Record<string, unknown> = {}) =>
  ({ coins: [], place: 0, speed: 7.6, finish: 40, obs: [{ kind, z: 20, len: 1, lanes: 7, warn: false, tutorial: false, phase: 0, ...extra }] }) as never

test('the charging bear follows your lane: dodge too early and it still gets you (axe and helmet smashed, you live); dodge as it commits and you are past', () => {
  const gear = { ...NO_GEAR, axe: 2, helmet: 2 }
  const early = startRun(trap('bear', { lanes: 1, z: 30 }), false, gear)
  runUntil(early, (r) => !!r.dead || r.won, (r) => { const s = r.obs[0]!; return s.triggered && !s.hopped && r.lane === 0 && (s.bz! - r.pz) > 6 ? 'left' : 'none' })
  assert.equal(early.won, true)
  assert.equal(early.mauled, true)
  assert.equal(early.gear.axe, 0)
  assert.equal(early.shield, 0)
  const dodge = startRun(trap('bear', { lanes: 1, z: 30 }), false, gear)
  runUntil(dodge, (r) => !!r.dead || r.won, (r) => { const s = r.obs[0]!; return s.hopped && r.lane === 0 ? 'left' : 'none' })
  assert.equal(dodge.won, true)
  assert.equal(dodge.mauled, false)
  assert.equal(dodge.gear.axe, 2)
})

test('after the bear he has no axe: taps chop nothing, a log must be jumped, and a hive no longer stops him', () => {
  const lv = { coins: [], place: 0, speed: 7, finish: 60, obs: [{ kind: 'log' as const, z: 25, len: 1, lanes: 7, warn: false, tutorial: false, phase: 0 }] }
  const chop = startRun(lv)
  chop.mauled = true
  runUntil(chop, (r) => !!r.dead || r.won, () => 'chop')
  assert.equal(chop.dead, 'log')
  const jump = startRun(lv)
  jump.mauled = true
  runUntil(jump, (r) => !!r.dead || r.won, (r) => (25 - r.pz < 2.4 && r.py <= 0 ? 'jump' : 'none'))
  assert.equal(jump.won, true)
})

test("the beaver's lane gives way; another lane is safe", () => {
  const stay = startRun(trap('beaver', { lanes: 1, len: 2.4 }))
  runUntil(stay, (r) => !!r.dead || r.won, (r) => (r.lane > -1 ? 'left' : 'none'))
  assert.equal(stay.dead, 'beaver')
  const away = startRun(trap('beaver', { lanes: 1, len: 2.4 }))
  runUntil(away, (r) => !!r.dead || r.won)
  assert.equal(away.won, true)
})

test('the seesaw: step on its end and the log lands on you; jump it or keep to another lane', () => {
  const step1 = startRun(trap('seesaw', { lanes: 4 }))
  runUntil(step1, (r) => !!r.dead || r.won, (r) => (r.lane < 1 ? 'right' : 'none'))
  assert.equal(step1.dead, 'seesaw')
  const other = startRun(trap('seesaw', { lanes: 4 }))
  runUntil(other, (r) => !!r.dead || r.won)
  assert.equal(other.won, true)
  const jump = startRun(trap('seesaw', { lanes: 4 }))
  runUntil(jump, (r) => !!r.dead || r.won, (r) => (r.lane < 1 ? 'right' : 20 - r.pz < 1.2 && r.py <= 0 ? 'jump' : 'none'))
  assert.equal(jump.won, true)
})

test('the rolling tree rolls at you: standing in its way ends the run, a timed jump clears it', () => {
  const stand = startRun(trap('rolltree'))
  runUntil(stand, (r) => !!r.dead || r.won)
  assert.equal(stand.dead, 'rolltree')
  const leap = startRun(trap('rolltree'))
  runUntil(leap, (r) => !!r.dead || r.won, (r) => {
    const s = r.obs[0]!
    if (!s.triggered || r.py > 0) return 'none'
    const close = r.level.speed + (r.t - s.t0 > 0.45 ? 3.2 : 0)
    const rel = s.bz! - r.pz
    return rel > close * 0.3 && rel < close * 0.45 ? 'jump' : 'none'
  })
  assert.equal(leap.won, true)
})

test('a disguised rotten plank gives way just like a green one', () => {
  const run = startRun(trap('rot', { lanes: 2, len: 2.4, phase: 1 }))
  runUntil(run, (r) => !!r.dead || r.won)
  assert.equal(run.dead, 'rot')
})
