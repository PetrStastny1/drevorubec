// A simple player that proves every level can be finished: the same gestures a person makes, at the last safe moment.
import { LANE_W, laneBit, segDist, swarmHome, swingPos, hivePhase, step, startRun, NO_GEAR, TALL, jumpV, type Act, type Gear, type Run } from './run.ts'
import type { Level } from './levels.ts'

export function botAct(run: Run): Act {
  for (const s of run.obs) {
    const o = s.ob
    const dz = o.z - run.pz
    // a tap a little before the log is in reach waits for it, as players tap
    if (o.kind === 'log' && !s.done && dz > 0.3 && dz < 2.9 + 0.15 * run.level.speed) return 'chop'
    // jump in the middle of the safe window, as a player who has learnt it would, not at the last moment
    if (o.kind === 'iron' && dz > 1.2 && dz < 0.3 * run.level.speed + 0.5 && run.py <= 0.001) return 'jump'
    if (o.kind === 'gap' && dz > -0.1 && dz < 1.0 && run.py <= 0.001) return 'jump'
    if (o.kind === 'spill' && s.triggered && dz > 1.7 && dz < 0.36 * run.level.speed + 0.6 && run.py <= 0.001) return 'jump'
    if ((o.kind === 'branch' || o.kind === 'drop') && !s.done && dz > 0 && dz < run.level.speed * 0.28 && run.t > run.slideUntil - 0.2) return 'slide'
    if (o.kind === 'hive' && !s.done && dz < 2.2 && !swarmHome(run) && hivePhase(run) < 0.9) return 'chop'
  }
  let bad = 0
  for (const s of run.obs) {
    const o = s.ob
    const dz = o.z - run.pz
    if ((o.kind === 'pile' || o.kind === 'bait' || o.kind === 'spill') && dz > -0.5 && dz < 9) bad |= o.lanes
    if (o.kind === 'rot' && dz > -2.5 && dz < 9) bad |= o.lanes
    if (o.kind === 'swing' && !s.done && dz > -0.7 && dz < 14) {
      // where the log will be while we pass under it
      const v = run.level.speed
      for (let dt = (dz - 0.7) / v - 0.06; dt < (dz + 0.7) / v + 0.06; dt += 1 / 60) {
        const p = swingPos(o, run.t + Math.max(0, dt))
        if (p.y - 0.32 < TALL) for (let l = -1; l <= 1; l++) if (Math.abs(l * LANE_W - p.x) < 1.15) bad |= laneBit(l)
      }
    }
    if (o.kind === 'tree' && s.triggered && run.pz < s.tipZ + 3)
      for (let l = -1; l <= 1; l++)
        for (let z = s.tipZ; z < s.tipZ + 5; z += 0.5)
          if (segDist(l * LANE_W, z, s.baseX, s.baseZ, s.tipX, s.tipZ) < 1) bad |= laneBit(l)
  }
  // a swinging log that every lane meets: jump it, if a jump made now clears it
  const sw = run.obs.find((s) => s.ob.kind === 'swing' && !s.done && s.ob.z - run.pz > 0.6 && s.ob.z - run.pz < 6)
  if (sw && (bad & 7) === 7 && run.py <= 0.001) {
    const dz = sw.ob.z - run.pz, v = run.level.speed, v0 = jumpV(run)
    let clear = true
    for (let dt = (dz - 0.6) / v; dt < (dz + 0.6) / v; dt += 1 / 120) {
      const p = swingPos(sw.ob, run.t + dt)
      const py = Math.max(0, v0 * dt - 15 * dt * dt)
      if (Math.abs(run.px - p.x) < 1.0 && py < p.y + 0.34 && py + TALL > p.y - 0.34) clear = false
    }
    if (clear) return 'jump'
  }
  if (bad & laneBit(run.lane)) {
    for (let d = 1; d <= 2; d++) {
      if (run.lane - d >= -1 && !(bad & laneBit(run.lane - d))) return 'left'
      if (run.lane + d <= 1 && !(bad & laneBit(run.lane + d))) return 'right'
    }
  }
  return 'none'
}

/** Plays a level with the bot; returns the run when it ended (or after a minute). */
export function playLevel(level: Level, gear: Gear = NO_GEAR): Run {
  const run = startRun(level, false, gear)
  for (let i = 0; i < 60 * 60 * 4 && !run.dead && !run.won; i++) {
    let act = botAct(run)
    if (run.hint === 'chop') act = 'chop'
    if (run.hint === 'slide') act = 'slide'
    step(run, act)
    run.events.length = 0
  }
  return run
}
