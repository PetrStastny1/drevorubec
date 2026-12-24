// The run: pure, deterministic rules at a fixed 60 Hz step. No DOM, no clock, no randomness.
import { BARREL_LEAD, BARREL_V, BEAR_COMMIT, BEAR_LEAD, BEAR_V, ROLLTREE_FALL, SEESAW_FLIGHT, type Coin, type Level, type Ob } from './levels.ts'

export const DT = 1 / 60
export const LANE_W = 1.6
export const HALF = 2.6
const GRAVITY = 30
export const JUMP_V = 9.6
const JUMP_BUFFER = 0.15
// how far ahead a tap can chop a log: far enough for a full heave of the axe before he reaches it
const REACH = 4.2
const CHOP_BUFFER = 0.22
export const HIVE_CYCLE = 2.6
/** Length of the falling tree from its foot to the top of its crown. */
export const TREE_LEN = 10.4
/** How long after landing the tree still crushes; then it slides off the walkway. */
export const TREE_CRUSH = 0.06
/** Spill: how far ahead the log starts to roll, in seconds of running, and how long it rolls. */
/** From the tap on a hive to the moment the axe cuts its rope (the blow from a stand, as drawn). */
export const HIVE_HIT = 0.3
export const SPILL_LEAD = 1.05
export const SPILL_ROLL = 0.35
/** Body centre above the feet, for picking up coins. */
const BODY = 0.9
/** Height of the body standing and sliding; a slide lasts this long. */
export const TALL = 1.8, LOW = 0.85, SLIDE_TIME = 0.6
/** Low branch: its underside, and where a dropping branch hangs before it falls. */
export const BRANCH_LOW = 1.15, BRANCH_HIGH = 2.5, DROP_TIME = 0.22
/** Swinging log: pivot height, rope length, swing amplitude (rad) and period (s). */
export const SWING_PIVOT = 4.6, SWING_ROPE = 3.9, SWING_AMP = 1.05, SWING_PERIOD = 3

/** Bought gear, 0..2 each (none, Professional, Master): the axe reaches further, the helmet takes knocks, the boots jump and side-step better. */
/** Steps bought: axe, helmet, boots 0–4; magnet (coins from further aside) and luck (extra coins per log) 0–3; wind (a free second chance per level) 0–1. */
export interface Gear { axe: number; helmet: number; boots: number; magnet: number; luck: number; wind: number }
export const NO_GEAR: Gear = { axe: 0, helmet: 0, boots: 0, magnet: 0, luck: 0, wind: 0 }

export type Act = 'none' | 'chop' | 'jump' | 'left' | 'right' | 'slide'
export type Death = 'log' | 'iron' | 'gap' | 'pile' | 'rot' | 'tree' | 'bees' | 'hive' | 'spill' | 'branch' | 'swing' | 'ironrun' | 'barrel' | 'bear' | 'beaver' | 'seesaw' | 'rolltree'
export type Hint = 'chop' | 'jump' | 'dodge' | 'slide' | 'hive'

export interface ObState {
  ob: Ob
  done: boolean
  /** Run time when it was chopped, triggered or stepped on. */
  t0: number
  triggered: boolean
  landed: boolean
  /** When the falling tree landed. */
  landedAt: number
  /** Swinging log: time shift that brings it across the path as he arrives, and where that shift is heading. */
  warp?: number
  warpTo?: number
  /** Rolling barrel: where it is now (x, z), the x it is heading for, and whether it has bounced into your lane. */
  bx?: number
  bz?: number
  toX?: number
  hopped?: boolean
  /** Falling tree: base and tip of the trunk on the path. */
  baseX: number
  baseZ: number
  tipX: number
  tipZ: number
  /** Rotten plank gave way. */
  broke: boolean
}

export type RunEvent = 'chop' | 'jump' | 'land' | 'swing' | 'tree' | 'bees' | 'hive' | 'die' | 'win' | 'plank' | 'coin' | 'bonk' | 'spill' | 'slide' | 'drop' | 'revive' | 'chopcoin' | 'treeland' | 'barrel' | 'bear' | 'mauled' | 'beaver' | 'seesaw' | 'rolltree'

export interface Run {
  level: Level
  gear: Gear
  /** Run time (s). */
  t: number
  px: number
  py: number
  pz: number
  vy: number
  lane: number
  veering: boolean
  blindUntil: number
  stopAtZ: number
  chopUntil: number
  /** When the axe last swung: one swing covers a chop that lands a moment later. */
  swungAt: number
  dead: Death | null
  won: boolean
  wood: number
  coins: number
  /** Coins picked up from the air (stars count these), as against coins earned by chopping. */
  picked: number
  /** Logs chopped in a row (a swing at nothing or a knock ends it), and what the last chop paid. */
  chopStreak: number
  lastChop: number
  /** Which of the level's coins are taken. */
  taken: boolean[]
  /** Coins the magnet has caught: where each one is now (x, y, z) as it flies to him; null for the rest. */
  pulled: ([number, number, number] | null)[]
  /** Knocks the helmet can still take this run. */
  shield: number
  /** A bear caught him: axe and helmet smashed; he runs the rest of the level with no axe (logs must be jumped). */
  mauled: boolean
  /** A jump asked for during the jump hint, made at the gap's edge. */
  jumpArmed: boolean
  /** When a jump was asked for in the air: it is made as he lands, if that is soon enough (JUMP_BUFFER). */
  jumpAsk: number
  /** Sliding under something until this time. */
  slideUntil: number
  /** A slide asked for during the slide hint, made just before the branch. */
  slideArmed: boolean
  /** The second chance has been used. */
  revived: boolean
  obs: ObState[]
  hint: Hint | null
  /** Rotten planks look different once one has given way under you. */
  seenRotten: boolean
  /** A rotten plank broke under him: no ground until he has fallen (or is revived). */
  sinking: boolean
  /** He ran off the edge of a gap: he goes down, however fast he runs. */
  falling: boolean
  /** What the fall was into, if not a plain gap or a rotten plank (the beaver's hole). */
  fallWhy: Death | null
  /** Events since the renderer last read them. */
  events: RunEvent[]
}

export const laneBit = (l: number) => 1 << (l + 1)
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const nearestLane = (run: Run) => clamp(Math.round(run.px / LANE_W), -1, 1)
export const baitX = (ob: Ob) => (ob.lanes & 1 ? -1 : ob.lanes & 4 ? 1 : 0) * LANE_W

export function startRun(level: Level, seenRotten = false, gear: Gear = NO_GEAR): Run {
  return {
    level, gear, t: 0, px: 0, py: 0, pz: -6, vy: 0, lane: 0, veering: false, blindUntil: -1, stopAtZ: Infinity, chopUntil: -1, swungAt: -9, jumpAsk: -9,
    dead: null, won: false, wood: 0, coins: 0, picked: 0, chopStreak: 0, lastChop: 0, taken: level.coins.map(() => false), pulled: level.coins.map(() => null), shield: gear.helmet, mauled: false, jumpArmed: false, slideUntil: -1, slideArmed: false, revived: false,
    hint: null, seenRotten, events: [],
    obs: level.obs.map((ob) => ({ ob, done: false, t0: 0, triggered: false, landed: false, landedAt: 0, baseX: 0, baseZ: 0, tipX: 0, tipZ: 0, broke: false })),
    sinking: false,
    falling: false,
    fallWhy: null,
  }
}

/** Phase of the hive swarm, 0..1; it is home in the first half. */
export const hivePhase = (run: Run) => (run.t % HIVE_CYCLE) / HIVE_CYCLE
export const swarmHome = (run: Run) => hivePhase(run) < 0.5

/** Height of the body right now. */
export const bodyHeight = (run: Run) => (run.t < run.slideUntil && run.py <= 0.001 ? LOW : TALL)

/** Swinging log: where its middle is, sideways and up. */
export function swingPos(s: ObState, t: number): { x: number; y: number } {
  const a = SWING_AMP * Math.sin(((t + (s.warp ?? 0)) / SWING_PERIOD) * Math.PI * 2 + s.ob.phase)
  return { x: SWING_ROPE * Math.sin(a), y: SWING_PIVOT - SWING_ROPE * Math.cos(a) }
}

/** Swinging log a little ahead in time, with its warp carried on towards where it is heading. */
export function swingAhead(s: ObState, t: number, ahead: number): { x: number; y: number } {
  const cur = s.warp ?? 0, to = s.warpTo ?? cur
  const w = cur + Math.max(-0.6 * ahead, Math.min(0.6 * ahead, to - cur))
  return swingPos({ ...s, warp: w }, t + ahead)
}

/** Dropping branch: its underside now. */
export function dropUnder(s: ObState, t: number): number {
  if (!s.triggered) return BRANCH_HIGH
  const k = Math.min(1, (t - s.t0) / DROP_TIME)
  return BRANCH_HIGH + (BRANCH_LOW - BRANCH_HIGH) * k * k
}

export const jumpV = (run: Run) => JUMP_V + 0.45 * run.gear.boots

function jump(run: Run): void {
  run.vy = jumpV(run)
  run.events.push('jump')
}

export function step(run: Run, act: Act): void {
  if (run.dead || run.won) return
  // during the chop hint a tap waits until the log is in reach
  if (act === 'chop') run.chopUntil = run.t + (run.hint === 'chop' ? 3 : CHOP_BUFFER)
  if (act === 'jump' && run.hint === 'jump') {
    run.hint = null
    run.jumpArmed = true
  } else if (act === 'jump') run.jumpAsk = run.t
  // a jump pressed a moment before he lands still counts: he goes up again as soon as his feet touch
  if (run.jumpAsk > run.t - JUMP_BUFFER && run.py <= 0.001 && !run.veering) { run.jumpAsk = -9; run.slideUntil = -1; jump(run) }
  if (act === 'slide' && run.hint === 'slide') {
    run.hint = null
    run.slideArmed = true
  } else if (act === 'slide' && !run.veering) {
    run.slideUntil = run.t + SLIDE_TIME
    // from the air, come straight down into the slide
    if (run.py > 0.001) run.vy = Math.min(run.vy, -14)
    run.events.push('slide')
  }
  if (run.slideArmed && run.obs.some((s) => s.ob.kind === 'branch' && s.ob.z - run.pz < run.level.speed * 0.3 && s.ob.z - run.pz > 0)) {
    run.slideArmed = false
    run.slideUntil = run.t + SLIDE_TIME
    run.events.push('slide')
  }
  if (run.jumpArmed && run.py <= 0.001) {
    const gap = run.obs.find((s) => s.ob.kind === 'gap' && s.ob.z - run.pz < 0.7 && s.ob.z - run.pz > -0.2)
    if (gap) { run.jumpArmed = false; jump(run) }
  }
  if ((act === 'left' || act === 'right') && !run.veering) {
    run.lane = clamp(run.lane + (act === 'left' ? -1 : 1), -1, 1)
    if (run.hint === 'dodge') run.hint = null
  }
  // a tap that waited for a log and chopped nothing ends the streak
  if (run.chopUntil > 0 && run.t > run.chopUntil) { run.chopUntil = -1; run.chopStreak = 0 }
  if (run.chopUntil > run.t && tryChop(run)) run.chopUntil = -1
  // every tap swings the axe, even at nothing (during the chop hint it swings when the log is in reach)
  else if (act === 'chop' && run.hint !== 'chop') swing(run)

  const dt = DT
  run.t += dt
  move(run, dt)
  if (!run.dead && !run.won) hazards(run)
  if (!run.dead && !run.won) pickCoins(run)
  if (!run.dead && !run.won) tutorial(run)
}

/** The magnet: how far round him it catches coins (m), by step. */
export const MAGNET_R = [0, 2.4, 3.6, 5.2]

function pickCoins(run: Run): void {
  const cs: Coin[] = run.level.coins
  const R = MAGNET_R[run.gear.magnet] ?? 0
  const hx = run.px, hy = run.py + BODY, hz = run.pz
  for (let i = 0; i < cs.length; i++) {
    if (run.taken[i]) continue
    const c = cs[i]!
    let p = run.pulled[i] ?? null
    // the magnet catches coins ahead of him and to the sides (other lanes too, higher steps reach further)
    if (!p && R > 0) {
      const dz = c.z - hz, dx = c.lane * LANE_W - hx, dy = c.y - hy
      if (dz > -0.5 && dz < R && Math.abs(dx) < R * 0.9 && Math.abs(dy) < 1.4 + R * 0.25) p = run.pulled[i] = [c.lane * LANE_W, c.y, c.z]
    }
    if (p) {
      // a caught coin flies in to him, faster the closer it gets
      const vx = hx - p[0], vy = hy - p[1], vz = hz + 0.3 - p[2]
      const d = Math.hypot(vx, vy, vz)
      const step = Math.min(d, (9 + run.level.speed + 18 / (0.5 + d)) * DT)
      if (d > 1e-6) { p[0] += (vx / d) * step; p[1] += (vy / d) * step; p[2] += (vz / d) * step + run.level.speed * DT * 0.5 }
      if (d < 0.55) take(run, i)
      continue
    }
    if (Math.abs(c.z - hz) > 0.7) continue
    if (Math.abs(c.lane * LANE_W - hx) < 0.85 && Math.abs(hy - c.y) < 0.8) take(run, i)
  }
}

function take(run: Run, i: number): void {
  run.taken[i] = true
  run.pulled[i] = null
  run.coins += run.level.value ?? 1
  run.picked++
  run.events.push('coin')
}

/** A knock that kills, unless the helmet takes it. */
function hit(run: Run, why: Death, s: ObState): void {
  if (s.done) return
  if (run.shield > 0) {
    // the helmet takes it and the obstacle breaks, so nothing is ever run through
    run.shield--
    run.chopStreak = 0
    s.done = true
    s.t0 = run.t
    run.events.push('bonk')
    if (why === 'log') run.events.push('chop')
    return
  }
  die(run, why)
}

function move(run: Run, dt: number): void {
  const speed = run.pz >= run.stopAtZ - 0.01 ? 0 : run.level.speed
  run.pz = Math.min(run.pz + speed * dt, Math.max(run.stopAtZ, run.pz))
  const targetX = run.veering ? -4.8 : run.lane * LANE_W
  const maxDx = (run.veering ? 6 : 14 + 3.8 * run.gear.boots) * dt
  run.px += clamp(targetX - run.px, -maxDx, maxDx)
  const wasAir = run.py > 0.001
  run.vy -= GRAVITY * dt
  run.py += run.vy * dt
  if (run.py <= 0 && onGround(run) && !run.veering) {
    if (wasAir) run.events.push('land')
    run.py = 0
    run.vy = 0
  }
  if (run.veering && run.px < -3.6 && run.py < -0.6) return die(run, 'bees')
  if (run.py < -1.2) return die(run, run.veering ? 'bees' : run.sinking ? 'rot' : run.fallWhy ?? 'gap')
  if (run.pz >= run.level.finish) {
    run.won = true
    run.events.push('win')
  }
}

function onGround(run: Run): boolean {
  if (run.veering && run.px < -2.8) return false
  // a rotten plank gave way under him: he goes down with it, however fast he runs
  if (run.sinking || run.falling) return false
  for (const s of run.obs) {
    const o = s.ob
    if (o.kind === 'gap' && run.pz > o.z + 0.25 && run.pz < o.z + o.len - 0.25) {
      if (run.py <= 0.02) run.falling = true
      return false
    }
    // the beaver's lane, once its planks have gone
    if (o.kind === 'beaver' && s.broke && (o.lanes & laneBit(nearestLane(run))) && run.pz > o.z + 0.25 && run.pz < o.z + o.len - 0.25) {
      if (run.py <= 0.02) { run.falling = true; run.fallWhy = 'beaver' }
      return false
    }
    if (o.kind === 'rot' && (o.lanes & laneBit(nearestLane(run))) && run.pz > o.z + 0.3 && run.pz < o.z + o.len - 0.3) {
      if (!s.broke && run.py <= 0.02) {
        s.broke = true
        s.t0 = run.t
        run.seenRotten = true
        run.sinking = true
        run.events.push('plank')
      }
      if (s.broke) return false
    }
  }
  return true
}

function tryChop(run: Run): boolean {
  // no axe left: nothing to chop with
  if (run.mauled) return false
  let best: ObState | null = null
  let bestDz = 99
  for (const s of run.obs) {
    if (s.done) continue
    const o = s.ob
    const dz = o.z - run.pz
    let reachable = false
    const reach = REACH + 0.5 * run.gear.axe
    if (o.kind === 'log' || o.kind === 'iron' || o.kind === 'hive') reachable = dz > 0.2 && dz < reach
    if (o.kind === 'bait') reachable = dz > 0.2 && dz < reach + 0.5 && Math.abs(baitX(o) - run.px) < 2
    if (reachable && dz < bestDz) { best = s; bestDz = dz }
  }
  if (!best) return false
  swing(run)
  switch (best.ob.kind) {
    case 'log':
      best.done = true
      best.t0 = run.t
      run.wood++
      // every log chopped pays, and chops in a row pay more (2, 3, 4, 5 coins)
      run.chopStreak++
      run.lastChop = Math.min(5, 1 + run.chopStreak)
      // the lucky coin: one more for every log at each step
      run.coins += run.lastChop + run.gear.luck
      run.events.push('chop', 'chopcoin')
      if (run.hint === 'chop') run.hint = null
      break
    case 'iron':
      best.done = true
      best.t0 = run.t
      die(run, 'iron')
      break
    case 'bait':
      stung(run, best)
      break
    case 'hive':
      if (swarmHome(run)) die(run, 'hive')
      else {
        best.done = true
        best.t0 = run.t
        run.coins += 8 * (run.level.value ?? 1)
        run.lastChop = 8
        run.events.push('chopcoin')
        // he stays put until the blow lands (HIVE_HIT), then runs on
        run.events.push('hive')
      }
      break
  }
  return true
}

function swing(run: Run): void {
  if (run.mauled || run.t - run.swungAt < 0.3) return
  run.swungAt = run.t
  run.events.push('swing')
}

function stung(run: Run, s: ObState): void {
  s.done = true
  s.t0 = run.t
  run.events.push('bees')
  // the swarm stings him where he stands; he no longer stumbles off the walkway
  die(run, 'bees')
}

export function segDist(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax, abz = bz - az
  const k = clamp(((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz), 0, 1)
  return Math.hypot(x - (ax + abx * k), z - (az + abz * k))
}

/** 0..1 of the falling tree's fall, after its warning shake. */
export const treeFall = (run: Run, s: ObState) => (s.triggered ? clamp((run.t - s.t0 - (s.ob.warn ? 0.6 : 0)) / 0.55, 0, 1) : 0)

function hazards(run: Run): void {
  for (const s of run.obs) {
    const o = s.ob
    switch (o.kind) {
      case 'log':
      case 'iron':
        if (!s.done && run.pz > o.z - 0.45 && run.pz < o.z + 0.4 && run.py < 0.5) {
          if (o.kind === 'iron') return die(run, 'ironrun')
          hit(run, 'log', s)
          if (run.dead) return
        }
        break
      case 'pile':
        if (run.pz > o.z - 0.75 && run.pz < o.z + 0.7 && run.py < 0.95)
          for (let l = -1; l <= 1; l++) if (o.lanes & laneBit(l) && Math.abs(run.px - l * LANE_W) < 0.9) { hit(run, 'pile', s); if (run.dead) return }
        break
      case 'spill': {
        if (run.pz > o.z - 0.75 && run.pz < o.z + 0.7 && run.py < 0.95)
          for (let l = -1; l <= 1; l++) if (o.lanes & laneBit(l) && Math.abs(run.px - l * LANE_W) < 0.9) { hit(run, 'pile', s); if (run.dead) return }
        if (!s.triggered && o.z - run.pz < run.level.speed * SPILL_LEAD) {
          s.triggered = true
          s.t0 = run.t
          run.events.push('spill')
        }
        // the rolled log lies across the free lane once it has rolled most of the way
        if (s.triggered && run.t - s.t0 > SPILL_ROLL * 0.6 && run.pz > o.z - 0.75 && run.pz < o.z + 0.75 && run.py < 0.62) {
          const free = 7 & ~o.lanes
          for (let l = -1; l <= 1; l++) if (free & laneBit(l) && Math.abs(run.px - l * LANE_W) < 0.95) { hit(run, 'spill', s); if (run.dead) return }
        }
        break
      }
      case 'branch':
      case 'drop': {
        if (o.kind === 'drop' && !s.triggered && o.z - run.pz < run.level.speed * 0.6) {
          s.triggered = true
          s.t0 = run.t
          run.events.push('drop')
        }
        const under = o.kind === 'drop' ? dropUnder(s, run.t) : BRANCH_LOW
        if (Math.abs(run.pz - o.z) < 0.45 && run.py + bodyHeight(run) > under) { hit(run, 'branch', s); if (run.dead) return }
        break
      }
      case 'beaver': {
        // the planks of its lane give way half a second before you would reach them
        if (!s.broke && o.z - run.pz < run.level.speed * 0.5) {
          s.broke = true
          s.t0 = run.t
          run.events.push('beaver')
        }
        break
      }
      case 'seesaw': {
        // stepping on its end, in its lane, catapults the log; it comes down on you a moment later, wherever you are
        const inLane = (o.lanes & laneBit(nearestLane(run))) !== 0
        if (!s.triggered && inLane && run.py <= 0.02 && run.pz > o.z - 0.45 && run.pz < o.z + 0.45) {
          s.triggered = true
          s.t0 = run.t
          run.events.push('seesaw')
        }
        if (s.triggered && !s.done && run.t - s.t0 >= SEESAW_FLIGHT) { hit(run, 'seesaw', s); if (run.dead) return }
        break
      }
      case 'rolltree': {
        const v = run.level.speed
        if (!s.triggered && o.z - run.pz < v * BARREL_LEAD) {
          s.triggered = true
          s.t0 = run.t
          s.bz = o.z
          run.events.push('rolltree')
        }
        if (s.triggered && !s.done) {
          const age = run.t - s.t0
          // it falls across the path, then rolls at you; lying or rolling, it has to be jumped
          s.bz = o.z - BARREL_V * Math.max(0, age - ROLLTREE_FALL)
          if (age > ROLLTREE_FALL * 0.7 && Math.abs(run.pz - s.bz) < 0.6 && run.py < 0.85) { hit(run, 'rolltree', s); if (run.dead) return }
          if (s.bz < run.pz - 4) s.done = true
        }
        break
      }
      case 'bear': {
        // a bear charges at you and follows whatever lane you take, until it is nearly on you: then it commits
        if (!s.triggered && o.z - run.pz < run.level.speed * BEAR_LEAD) {
          s.triggered = true
          s.t0 = run.t
          s.bx = s.toX = baitX(o)
          s.bz = o.z
          run.events.push('bear')
        }
        if (s.triggered && !s.done) {
          const age = run.t - s.t0
          s.bz = o.z - BEAR_V * age
          const ttc = (s.bz - run.pz) / (run.level.speed + BEAR_V)
          if (!s.broke && !s.hopped) {
            if (age >= 0.3) s.toX = run.lane * LANE_W
            if (ttc < BEAR_COMMIT) s.hopped = true
          }
          s.bx! += clamp(s.toX! - s.bx!, -7 * DT, 7 * DT)
          // too big to jump; its paw smashes the axe and the helmet, and he runs on with his old axe
          if (!s.broke && Math.abs(run.pz - s.bz) < 0.7 && Math.abs(run.px - s.bx!) < 0.95) {
            // it swerves off past him and runs on
            s.toX = s.bx! + (s.bx! > 0 ? -1 : 1) * 1.3
            s.broke = true
            run.mauled = true
            run.shield = 0
            run.chopStreak = 0
            run.gear = { ...run.gear, axe: 0, helmet: 0 }
            run.events.push('mauled')
          }
          if (s.bz < run.pz - 4) s.done = true
        }
        break
      }
      case 'barrel': {
        const v = run.level.speed
        if (!s.triggered && o.z - run.pz < v * BARREL_LEAD) {
          s.triggered = true
          s.t0 = run.t
          s.bx = s.toX = baitX(o)
          s.bz = o.z
          run.events.push('barrel')
        }
        if (s.triggered && !s.done) {
          const age = run.t - s.t0
          s.bz = o.z - BARREL_V * age
          // the troll: half a second after it sets off it bounces over into the lane you are in
          if (age >= 0.5 && !s.hopped) { s.hopped = true; s.toX = run.lane * LANE_W }
          s.bx! += clamp(s.toX! - s.bx!, -6 * DT, 6 * DT)
          if (Math.abs(run.pz - s.bz) < 0.55 && Math.abs(run.px - s.bx!) < 0.85 && run.py < 0.8) { hit(run, 'barrel', s); if (run.dead) return }
          if (s.bz < run.pz - 4) s.done = true
        }
        break
      }
      case 'swing': {
        // from a few seconds away the swing quietly speeds up or slows down so that the log sweeps across the path
        // just as he gets there; in the last second it is left alone, so it can be read and jumped
        const v = run.level.speed, dz = o.z - run.pz
        if (run.pz < run.stopAtZ - 0.01 && dz < v * 3.5 && dz > v * 1.1) {
          const arrive = run.t + dz / v - 0.02
          // aimed at the lane he is running in now: the angle at which the log is over him
          const want = Math.asin(Math.max(-1, Math.min(1, run.lane * LANE_W / SWING_ROPE))) / SWING_AMP
          const w = (Math.PI * 2) / SWING_PERIOD, cur = s.warp ?? 0
          const now = ((arrive + cur) * w + o.phase) % (Math.PI * 2)
          // the log is over that lane twice a period (going each way); take the nearer one
          let best = Infinity
          for (const target of [Math.asin(want), Math.PI - Math.asin(want)]) {
            let d = (target - now) % (Math.PI * 2)
            if (d > Math.PI) d -= Math.PI * 2
            if (d < -Math.PI) d += Math.PI * 2
            if (Math.abs(d) < Math.abs(best)) best = d
          }
          s.warpTo = cur + best / w
        }
        if (s.warpTo !== undefined) {
          const cur = s.warp ?? 0
          s.warp = cur + Math.max(-0.6 * DT, Math.min(0.6 * DT, s.warpTo - cur))
        }
        if (Math.abs(run.pz - o.z) < 0.38) {
          const p = swingPos(s, run.t)
          if (Math.abs(run.px - p.x) < 0.95 && run.py < p.y + 0.32 && run.py + bodyHeight(run) > p.y - 0.32) { hit(run, 'swing', s); if (run.dead) return }
        }
        break
      }
      case 'tree': {
        const trig = o.warn ? 11.5 : 8.4
        if (!s.triggered && o.z - run.pz < trig) {
          s.triggered = true
          s.t0 = run.t
          const target = nearestLane(run)
          const side = target < 0 ? -1 : 1
          s.baseX = side * 3.6
          // aim at where the player will be when it lands: it falls on them, not in front of them
          const hitZ = run.pz + run.level.speed * ((o.warn ? 0.6 : 0) + 0.55)
          s.baseZ = hitZ + 8.5
          // the tree is TREE_LEN long, so its top reaches a little past the aim point, as drawn
          const ax = target * LANE_W - s.baseX, az = hitZ - 0.6 - s.baseZ, d = Math.hypot(ax, az)
          s.tipX = s.baseX + (ax / d) * TREE_LEN
          s.tipZ = s.baseZ + (az / d) * TREE_LEN
          run.events.push('tree')
          // the first time, say what to do while it falls
          if (o.tutorial && !run.hint) run.hint = 'dodge'
        }
        if (s.triggered && !s.landed && treeFall(run, s) >= 1) { s.landed = true; s.landedAt = run.t; run.events.push('treeland') }
        // it crushes what is under it as it lands, then breaks through the rail and tumbles off the walkway,
        // so dodging either way is safe and nothing is left lying across the other lanes
        if (s.landed && run.t - s.landedAt > TREE_CRUSH) s.broke = true
        if (s.landed && !s.broke && !s.done && run.py < 1 && segDist(run.px, run.pz, s.baseX, s.baseZ, s.tipX, s.tipZ) < 0.75) {
          hit(run, 'tree', s)
          if (run.dead) return
        }
        break
      }
      case 'bait':
        if (!s.done && Math.abs(run.pz - o.z) < 0.6 && Math.abs(run.px - baitX(o)) < 0.9) stung(run, s)
        break
      case 'hive':
        // (with no axe he cannot cut it down, so he runs on under it)
        if (s.done && run.stopAtZ < Infinity && run.t - s.t0 >= HIVE_HIT) run.stopAtZ = Infinity
        if (!s.done && !run.mauled && o.z - run.pz < 1.6 && o.z - run.pz > -1) run.stopAtZ = o.z - 1.6
        break
    }
  }
}

function tutorial(run: Run): void {
  // a hint that was not followed goes away once the obstacle is behind
  if (run.hint && !run.obs.some((s) => s.ob.tutorial && s.ob.z - run.pz > -0.6 && !((s.ob.kind === 'log' || s.ob.kind === 'hive') && s.done))) run.hint = null
  if (run.hint) return
  for (const s of run.obs) {
    const o = s.ob
    if (!o.tutorial || s.triggered || o.kind === 'tree') continue
    if (o.kind === 'hive') {
      // shown while you wait at the hive, until it is chopped
      if (o.z - run.pz < 4) { s.triggered = true; run.hint = 'hive'; return }
      continue
    }
    const dz = o.z - run.pz
    // shown about a second ahead, while the run keeps its pace
    if (dz <= 0.5 || dz >= run.level.speed * 1.1) continue
    s.triggered = true
    const need = o.kind === 'log' || o.kind === 'gap' || o.kind === 'branch' || (o.kind === 'pile' && (o.lanes & laneBit(run.lane)) !== 0)
    if (!need) continue
    run.hint = o.kind === 'log' ? 'chop' : o.kind === 'gap' ? 'jump' : o.kind === 'branch' ? 'slide' : 'dodge'
    return
  }
}

/**
 * A second chance (after a rewarded ad): back on the planks where the run ended, the obstacle that ended it gone,
 * a moment before the next one comes. Only once per run.
 */
export function revive(run: Run): boolean {
  if (!run.dead || run.revived) return false
  const why = run.dead
  run.revived = true
  run.dead = null
  run.veering = false
  run.blindUntil = -1
  run.stopAtZ = Infinity
  run.hint = null
  run.jumpArmed = run.slideArmed = false
  run.slideUntil = -1
  // clear everything that could still hurt within a few metres, and step past a gap or a broken plank
  for (const s of run.obs) {
    const o = s.ob
    if (o.z + o.len < run.pz - 2 || o.z > run.pz + 4) continue
    if (o.kind === 'gap' || o.kind === 'rot' || (o.kind === 'beaver' && s.broke)) { run.pz = Math.max(run.pz, o.z + o.len + 0.4); if (o.kind !== 'beaver') s.broke = false; run.sinking = false; run.falling = false; run.fallWhy = null }
    if (!s.done) { s.done = true; s.t0 = run.t }
    s.triggered = true
  }
  if (why === 'tree' || why === 'swing') for (const s of run.obs) if ((s.ob.kind === 'tree' || s.ob.kind === 'swing') && s.triggered) s.done = true
  run.lane = nearestLane(run)
  run.px = run.lane * LANE_W
  run.py = 0
  run.vy = 0
  run.events.push('revive')
  return true
}

function die(run: Run, why: Death): void {
  if (run.dead || run.won) return
  run.dead = why
  run.hint = null
  run.events.push('die')
}
