// A simple player that proves every level can be finished: the same gestures a person makes, at the last safe moment.
import { LANE_W, laneBit, segDist, swarmHome, hivePhase, step, startRun, NO_GEAR, type Act, type Gear, type Run } from './run.ts'
import type { Level } from './levels.ts'

export function botAct(run: Run): Act {
  for (const s of run.obs) {
    const o = s.ob
    const dz = o.z - run.pz
    if (o.kind === 'log' && !s.done && dz > 0.3 && dz < 2.2) return 'chop'
    if (o.kind === 'iron' && dz > 0.4 && dz < 1.5 && run.py <= 0.001) return 'jump'
    if (o.kind === 'gap' && dz > -0.1 && dz < 1.0 && run.py <= 0.001) return 'jump'
    if (o.kind === 'spill' && s.triggered && dz > 1.35 && dz < 2.0 && run.py <= 0.001) return 'jump'
    if (o.kind === 'hive' && !s.done && dz < 2.2 && !swarmHome(run) && hivePhase(run) < 0.9) return 'chop'
  }
  let bad = 0
  for (const s of run.obs) {
    const o = s.ob
    const dz = o.z - run.pz
    if ((o.kind === 'pile' || o.kind === 'bait' || o.kind === 'spill') && dz > -0.5 && dz < 9) bad |= o.lanes
    if (o.kind === 'rot' && dz > -2.5 && dz < 9) bad |= o.lanes
    if (o.kind === 'tree' && s.triggered && run.pz < s.tipZ + 3)
      for (let l = -1; l <= 1; l++)
        for (let z = s.tipZ; z < s.tipZ + 5; z += 0.5)
          if (segDist(l * LANE_W, z, s.baseX, s.baseZ, s.tipX, s.tipZ) < 1) bad |= laneBit(l)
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
    step(run, act)
    run.events.length = 0
  }
  return run
}
