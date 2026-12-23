import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const lv = (process.env.LV ?? '0,25').split(',').map(Number)
for (const i of lv) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
  p.on('pageerror', (e) => console.log('ERR', String(e)))
  await p.goto('http://localhost:43911/?lang=cs&test' + (process.env.Q ?? ''))
  await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 })
  await p.evaluate((i) => void (window as any).lj.start(i), i)
  await p.waitForTimeout(Number(process.env.WAIT ?? 2500))
  await p.screenshot({ path: `/tmp/lv${i}.png` })
  await p.close()
}
await b.close()
