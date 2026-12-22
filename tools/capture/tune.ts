// Close-up stills of the lumberjack for tuning the axe carry pose. Usage: node tools/capture/tune.ts "0.1,0.2" "1.57,0,0;0,0,1.57"
import { chromium } from '@playwright/test'
const carries = (process.argv[2] ?? '0.25').split(',')
const axes = (process.argv[3] ?? '1.57,0,0').split(';')
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 360, height: 420 } })
let i = 0
for (const c of carries) for (const a of axes) {
  await p.goto(`http://localhost:43911/?test&lang=cs&close&${process.env.SIDE ?? ''}&carry=${c}&axe=${a}`)
  await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 })
  await p.evaluate(() => void (window as any).lj.start(5))
  await p.waitForTimeout(1500)
  await p.evaluate(() => { document.getElementById('hud')!.hidden = true })
  await p.screenshot({ path: `/tmp/tune-${i++}.png` })
}
await b.close()
