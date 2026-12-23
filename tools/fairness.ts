// Fairness check: every level played many times by a "human" that sees what the bot sees but acts a little late
// (a random 0–LAG s), with no gear. Prints the share of runs that finish, per level, and the levels below the bar.
// Usage: node tools/fairness.ts [runs=20] [lag=0.12]
import { levels, rng } from '../src/game/logic/levels.ts'
import { botAct } from '../src/game/logic/bot.ts'
import { DT, startRun, step, type Act } from '../src/game/logic/run.ts'

const RUNS = Number(process.argv[2] ?? 20)
const LAG = Number(process.argv[3] ?? 0.12)

export function humanPlay(levelIndex: number, seed: number, lag = LAG): boolean {
  const level = levels()[levelIndex]!
  const run = startRun(level)
  const r = rng(seed)
  const queue: { at: number; act: Act }[] = []
  let last: Act = 'none'
  let lastAt = -9
  for (let n = 0; n < 60 * 120 && !run.dead && !run.won; n++) {
    // the bot's wish, as a human would form it: a tap is one press, not held
    const want = run.hint === 'chop' ? 'chop' : run.hint === 'slide' ? 'slide' : botAct(run)
    // a held wish is pressed again after a short while (two lanes to cross, a second tap)
    if (want !== 'none' && (want !== last || run.t - lastAt > 0.18) && !queue.some((x) => x.act === want)) { queue.push({ at: run.t + r() * lag, act: want }); lastAt = run.t }
    last = want
    let act: Act = 'none'
    if (queue.length && queue[0]!.at <= run.t) act = queue.shift()!.act
    step(run, act)
  }
  void DT
  return run.won
}

const isMain = process.argv[1]?.endsWith('fairness.ts')
if (isMain) {
  const rows: string[] = []
  const weak: number[] = []
  for (let i = 0; i < levels().length; i++) {
    let won = 0
    for (let k = 0; k < RUNS; k++) if (humanPlay(i, 1000 + i * 97 + k)) won++
    const share = won / RUNS
    if (share < 0.5) weak.push(i + 1)
    rows.push(`${String(i + 1).padStart(3)}: ${(share * 100).toFixed(0).padStart(3)} %`)
  }
  console.log(rows.join('\n'))
  console.log(`\nlag up to ${LAG}s, ${RUNS} runs each; under 50 %: ${weak.length ? weak.join(', ') : 'none'}`)
}
