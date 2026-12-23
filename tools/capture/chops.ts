// Close-up stills of the chop variants (one mid-swing still per tap). Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 300, height: 360 } })
await p.goto(`http://localhost:43911/?test&lang=cs&close&${process.env.SIDE ?? ''}`)
await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 })
await p.evaluate(() => void (window as any).lj.start(5))
await p.waitForTimeout(1500)
await p.evaluate(() => { document.getElementById('hud')!.hidden = true })
const n = Number(process.env.N ?? 7)
for (let i = 0; i < n; i++) {
  await p.keyboard.press('j')
  await p.waitForTimeout(Number(process.env.AT ?? 140))
  await p.screenshot({ path: `/tmp/chop-${i}.png` })
  await p.waitForTimeout(700)
}
await b.close()
