// Stills of the slow-motion death replay: the player is put before the first obstacle of a kind and does nothing;
// shots at three points of the replay and one of the hit after it. Usage: npx tsx tools/capture/replay.ts tree:0 bait:2
import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
for (const arg of process.argv.slice(2)) {
  const [kind, lv] = arg.split(':') as [string, string]
  const p = await b.newPage({ viewport: { width: 390, height: 760 } })
  await p.goto('http://localhost:43911/?test&lang=cs&cine=30')
  await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 })
  await p.evaluate((l) => { (window as any).lj.setBot(false); void (window as any).lj.start(l) }, Number(lv))
  await p.waitForTimeout(900)
  await p.evaluate((k) => { const r = (window as any).lj.run; const o = r.obs.find((s: any) => s.ob.kind === k).ob; r.pz = o.z - 6; r.px = 0; for (const s of r.obs) if (s.ob !== o) s.done = true }, kind)
  await p.waitForFunction(() => !!(window as any).lj.replay(), null, { timeout: 200000, polling: 50 })
  let shot = 0
  for (const at of [0.15, 0.5, 0.85]) {
    await p.waitForFunction((a) => { const r = (window as any).lj.replay(); return !r || r.i / r.n >= a }, at, { timeout: 120000, polling: 30 })
    await p.screenshot({ path: `/tmp/replay-${kind}-${shot++}.png` })
  }
  await p.waitForFunction(() => !(window as any).lj.replay() && (window as any).lj.deadFor() > 0.4, null, { timeout: 120000, polling: 50 })
  await p.screenshot({ path: `/tmp/replay-${kind}-${shot++}.png` })
  console.log(kind, await p.evaluate(() => (window as any).lj.run.dead))
  await p.close()
}
await b.close()
