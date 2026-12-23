import { levels, rng } from '../src/game/logic/levels.ts'
import { botAct } from '../src/game/logic/bot.ts'
import { startRun, step, type Act } from '../src/game/logic/run.ts'
const out: Record<string, number[]> = {}
const count: Record<string, number> = {}
for (let i = 0; i < 100; i++) { for (const o of levels()[i]!.obs) count[o.kind + (o.kind === 'rot' && o.phase ? '*' : '')] = (count[o.kind + (o.kind === 'rot' && o.phase ? '*' : '')] ?? 0) + (i >= 50 ? 1 : 0); for (let k = 0; k < 3; k++) {
  const run = startRun(levels()[i]!); const r = rng(77 + i * 13 + k); const q: { at: number; act: Act }[] = []; let last: Act = 'none', lastAt = -9
  for (let n = 0; n < 7200 && !run.dead && !run.won; n++) {
    const want = run.hint === 'chop' ? 'chop' : run.hint === 'slide' ? 'slide' : botAct(run)
    if (want !== 'none' && (want !== last || run.t - lastAt > 0.18) && !q.some((x) => x.act === want)) { q.push({ at: run.t + r() * 0.2, act: want }); lastAt = run.t }
    last = want; let act: Act = 'none'; if (q.length && q[0]!.at <= run.t) act = q.shift()!.act
    step(run, act)
  }
  if (run.dead) (out[run.dead] ??= []).push(i + 1)
} }
console.log(JSON.stringify(count)); console.log(JSON.stringify(out))
for (const L of [55, 62, 70, 78, 86]) console.log(L, levels()[L - 1]!.obs.map((o) => o.kind + (o.phase && o.kind === 'rot' ? '*' : '')).join(' '))
