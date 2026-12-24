// A simple player that proves every level can be finished: the same gestures a person makes, at the last safe moment.
import { LANE_W, laneBit, segDist, swarmHome, swingAhead, hivePhase, step, startRun, NO_GEAR, TALL, type Act, type Gear, type Run } from './run.ts'
import { BARREL_V, ROLLTREE_FALL, type Level } from './levels.ts'

export function botAct(run: Run): Act {
  for (const s of run.obs) {
    const o = s.ob
    const dz = o.z - run.pz
    // a tap a little before the log is in reach waits for it, as players tap
    // no axe (the bear took it): logs are jumped like the iron one
    if (o.kind === 'log' && run.mauled && !s.done && dz > 1.2 && dz < 0.3 * run.level.speed + 0.5 && run.py <= 0.001) return 'jump'
    if (o.kind === 'log' && !run.mauled && !s.done && dz > 0.3 && dz < 2.9 + 0.15 * run.level.speed) return 'chop'
    // jump in the middle of the safe window, as a player who has learnt it would, not at the last moment
    if (o.kind === 'iron' && dz > 1.2 && dz < 0.3 * run.level.speed + 0.5 && run.py <= 0.001) return 'jump'
    // a gap now drops you if you run onto it, at any speed: jump a little before the edge, as a player would
    if (o.kind === 'gap' && dz > -0.1 && dz < Math.max(1.0, Math.min(0.3 * run.level.speed, 0.62 * run.level.speed - o.len + 0.3)) && run.py <= 0.001) return 'jump'
    // the spilled log: jump so the top of the arc passes over it, a touch early for a player's lag
    if (o.kind === 'spill' && s.triggered && dz > 0.8 + 0.1 * run.level.speed && dz < 0.55 * run.level.speed - 0.75 && run.py <= 0.001) return 'jump'
    if ((o.kind === 'branch' || o.kind === 'drop') && !s.done && dz > 0 && dz < run.level.speed * 0.42 && run.t > run.slideUntil - 0.2) return 'slide'
    // the rolling barrel coming down your lane: jump so it rolls under you
    if (o.kind === 'barrel' && s.triggered && !s.done && s.hopped && Math.abs(s.toX! - run.px) < 1.2 && run.py <= 0.001) {
      const rel = s.bz! - run.pz, close = run.level.speed + BARREL_V
      if (rel > close * 0.3 && rel < close * 0.45) return 'jump'
    }
    // the rolling tree: lying or rolling, jump it so it passes under you
    if (o.kind === 'rolltree' && s.triggered && !s.done && run.py <= 0.001) {
      const rolling = run.t - s.t0 > ROLLTREE_FALL
      const rel = s.bz! - run.pz, close = run.level.speed + (rolling ? BARREL_V : 0)
      if (rel > close * 0.3 && rel < close * 0.45) return 'jump'
    }
    if (o.kind === 'hive' && !run.mauled && !s.done && dz > -0.5 && dz < 2.2 && !swarmHome(run) && hivePhase(run) < 0.9) return 'chop'
  }
  let bad = 0
  for (const s of run.obs) {
    const o = s.ob
    const dz = o.z - run.pz
    if ((o.kind === 'pile' || o.kind === 'bait' || o.kind === 'spill') && dz > -0.5 && dz < 9) bad |= o.lanes
    if ((o.kind === 'rot' || o.kind === 'beaver') && dz > -2.5 && dz < 9) bad |= o.lanes
    // the charging bear follows your lane: wait for it to commit, then step out of its way
    if (o.kind === 'bear' && !s.done && !s.broke && s.hopped && s.bz! - run.pz > -1)
      for (const x of [s.bx!, s.toX!]) bad |= laneBit(Math.max(-1, Math.min(1, Math.round(x / LANE_W))))
    if (o.kind === 'seesaw' && !s.triggered && dz > -0.6 && dz < 9) bad |= o.lanes
    if (o.kind === 'swing' && !s.done && dz > -0.7 && dz < Math.min(14, run.level.speed * 1.05)) {
      // it is aimed at your lane until about a second out, so a player (and the bot) reacts in that last second
      // where the log will be while we pass under it
      const v = run.level.speed
      for (let dt = (dz - 0.7) / v - 0.06; dt < (dz + 0.7) / v + 0.06; dt += 1 / 60) {
        const p = swingAhead(s, run.t, Math.max(0, dt))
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
  if (sw && (bad & laneBit(run.lane)) && run.py <= 0.001) {
    // try the jump on a copy of the run: exact, whatever the jump physics are
    const steps = Math.ceil(((sw.ob.z - run.pz + 0.8) / run.level.speed) * 60) + 2
    // a jump made after `wait` frames clears the log?
    const clears = (wait: number) => {
      const sim = { ...structuredClone({ ...run, level: null }), level: run.level } as Run
      for (let i = 0; i < wait && !sim.dead; i++) step(sim, 'none')
      if (sim.py > 0.001) return false
      step(sim, 'jump')
      for (let i = 0; i < steps && !sim.dead; i++) step(sim, 'none')
      return sim.dead !== 'swing'
    }
    // a player is a little late: jump when a jump now and one a moment later both clear, or now if it is the last chance
    if (clears(0)) return 'jump'
  }
  // in the air over a swinging log: stay put, the jump was planned for this lane
  if (run.py > 0.001 && run.obs.some((s) => s.ob.kind === 'swing' && !s.done && Math.abs(s.ob.z - run.pz) < 1.5)) return 'none'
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
