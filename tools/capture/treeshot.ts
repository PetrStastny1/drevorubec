// Stills of the falling tree on level 1 with no dodge (bot off near the tree). Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 390, height: 700 } })
await p.goto('http://localhost:43911/?test&lang=cs')
await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 })
await p.evaluate(() => { (window as any).lj.setBot(true); void (window as any).lj.start(0) })
await p.waitForTimeout(1500)
await p.evaluate(() => { const r = (window as any).lj.run; r.pz = 68; for (const o of r.obs) if (o.ob.z < 68) o.done = true })
await p.waitForTimeout(300)
await p.evaluate(() => (window as any).lj.setBot(false))
for (let i = 0; i < 4; i++) {
  await p.screenshot({ path: `/tmp/tree-${i}.png` })
  await p.waitForTimeout(250)
}
console.log(await p.evaluate(() => (window as any).lj.run.dead))
await b.close()
