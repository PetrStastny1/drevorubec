// The same moment in several levels (places and times of day), for comparing the picture: /tmp/look-<level>.jpg.
// Usage: npx tsx tools/capture/looks2.ts [extra url params] (e.g. "nopost"). Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const extra = process.argv[2] ? '&' + process.argv[2] : ''
for (const lv of (process.env.LVS ?? '0,9,20,33,45,60').split(',').map(Number)) {
  const p = await b.newPage({ viewport: { width: 390, height: 700 } })
  p.on('pageerror', (e) => console.log('ERR', String(e)))
  await p.goto(`http://localhost:43911/?lang=cs&test&step${extra}`)
  await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 })
  await p.evaluate((i) => { const lj = (window as any).lj; lj.setBot(true); void lj.start(i) }, lv)
  const url = await p.evaluate((n) => { const lj = (window as any).lj; lj.advance(n); return (document.querySelector('canvas') as HTMLCanvasElement).toDataURL('image/jpeg', 0.88) }, Number(process.env.STEPS ?? 150))
  writeFileSync(`/tmp/look${process.argv[2] ? '-' + process.argv[2] : ''}-${lv}.jpg`, Buffer.from(url.split(',')[1]!, 'base64'))
  await p.close()
}
await b.close()
