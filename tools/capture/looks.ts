// One still of each of the first N levels' look (place and time of day). Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 300, height: 520 } })
p.on('pageerror', (e) => console.log(String(e)))
await p.goto('http://localhost:43911/?test&lang=cs')
await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 })
const from = Number(process.env.FROM ?? 0), n = Number(process.env.N ?? 8)
for (let i = from; i < from + n; i++) {
  await p.evaluate((l) => { (window as any).lj.setBot(true); void (window as any).lj.start(l) }, i)
  await p.waitForTimeout(1600)
  await p.screenshot({ path: `/tmp/look-${i}.png` })
}
await b.close()
