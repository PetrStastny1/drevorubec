// Stills of the slow-motion death shots: the player is put just before the first obstacle of a kind and does nothing.
// Usage: npx tsx tools/capture/deaths.ts hive:4 rot:1 tree:0 log:0   (kind:level index). Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
for (const arg of process.argv.slice(2)) {
  const p = await b.newPage({ viewport: { width: 390, height: 760 } })
  p.on('pageerror', (e) => console.log(String(e)))
  await p.goto('http://localhost:43911/?test&lang=cs&cine=30')
  await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 })
  const [kind, lv] = arg.split(':') as [string, string]
  await p.evaluate((l) => { (window as any).lj.setBot(false); void (window as any).lj.start(l) }, Number(lv))
  await p.waitForTimeout(900)
  await p.evaluate((k) => { const r = (window as any).lj.run; const o = r.obs.find((s: any) => s.ob.kind === k).ob; r.pz = o.z - 6; r.px = 0; for (const s of r.obs) if (s.ob !== o) s.done = true }, kind)
  await p.waitForFunction(() => !!(window as any).lj.run.dead, null, { timeout: 15000 }).catch(() => console.log(kind, 'did not die'))
  for (const [i, ms] of (process.env.SHOTS ? process.env.SHOTS.split(',').map((v, k) => [k, Number(v)]) : [[0, 300], [1, 700], [2, 900]]) as [number, number][]) {
    await p.waitForTimeout(ms)
    await p.screenshot({ path: `/tmp/death-${kind}-${i}.png` })
  }
  console.log(kind, await p.evaluate(() => (window as any).lj.run.dead))
  await p.close()
}
await b.close()
