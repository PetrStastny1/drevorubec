// The store picture: the lumberjack mid-chop at a log, from a low angle in front (?cover), square, no HUD:
// /tmp/cover-<level>-<frame>.jpg. Usage: npx tsx tools/capture/cover.ts [level index] [size]. Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const lv = Number(process.argv[2] ?? 9), size = Number(process.argv[3] ?? 1024)
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: size, height: size } })
p.on('pageerror', (e) => console.log('ERR', String(e)))
await p.goto('http://localhost:43911/?lang=en&test&step&cover')
await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 })
await p.evaluate((i) => { const lj = (window as any).lj; lj.setBot(false); void lj.start(i) }, lv)
await p.evaluate(() => {
  const lj = (window as any).lj
  lj.advance(5)
  const r = lj.run
  const s = r.obs.find((x: any) => x.ob.kind === 'log' && x.ob.z > 30)
  r.pz = s.ob.z - 6; r.lane = 0; r.px = 0; r.stopAtZ = Infinity
  lj.advance(20)
})
// tap: the chop comes as the log reaches the axe
await p.evaluate(() => (window as any).lj.act('chop'))
for (let i = 0; i < 16; i++) {
  const url = await p.evaluate(() => { (window as any).lj.advance(2); return (document.querySelector('canvas') as HTMLCanvasElement).toDataURL('image/jpeg', 0.95) })
  writeFileSync(`/tmp/cover-${lv}-${String(i).padStart(2, '0')}.jpg`, Buffer.from(url.split(',')[1]!, 'base64'))
}
await b.close()
