// Stills of the comic falls: the run is ended by each kind of trap and the death camera caught. Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 300, height: 420 } })
p.on('pageerror', (e) => console.log('ERR', String(e)))
await p.goto('http://localhost:43911/?test&lang=cs')
await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 })
for (const why of ['log', 'tree', 'bees', 'iron', 'gap']) {
  await p.evaluate(() => void (window as any).lj.start(2))
  await p.waitForTimeout(700)
  await p.evaluate((w) => { const r = (window as any).lj.run; r.dead = w; r.events.push('die') }, why)
  await p.waitForTimeout(1300)
  await p.evaluate(() => { const c = document.querySelector('.card') as HTMLElement | null; if (c) c.style.visibility = 'hidden' })
  await p.screenshot({ path: `/tmp/fall-${why}.png` })
}
await b.close()
