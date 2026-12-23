// Stills of the newer traps: the player is moved just before the first one of a kind. Needs `npx vite --port 43911`.
// Usage: node tools/capture/traps.ts branch:7 swing:11 drop:15   (kind:level index)
import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 390, height: 700 } })
p.on('pageerror', (e) => console.log(String(e)))
await p.goto('http://localhost:43911/?test&lang=cs')
await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 })
for (const arg of process.argv.slice(2)) {
  const [kind, lv] = arg.split(':') as [string, string]
  await p.evaluate((l) => { (window as any).lj.setBot(true); void (window as any).lj.start(l) }, Number(lv))
  await p.waitForTimeout(800)
  const z = await p.evaluate((k) => { const r = (window as any).lj.run; const o = r.obs.find((s: any) => s.ob.kind === k).ob; r.pz = o.z - 9; for (const s of r.obs) if (s.ob.z < o.z - 9) s.done = true; return o.z }, kind)
  for (let i = 0; i < 3; i++) {
    await p.waitForTimeout(i === 0 ? 250 : 330)
    await p.screenshot({ path: `/tmp/trap-${kind}-${i}.png` })
  }
  console.log(kind, z, await p.evaluate(() => (window as any).lj.run.dead))
}
await b.close()
