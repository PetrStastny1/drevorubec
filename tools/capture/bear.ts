// Stills of the charging bear from far off to the hit (bot off, standing still): /tmp/bear-NN.jpg, and a sheet /tmp/bear.jpg.
// Usage: npx tsx tools/capture/bear.ts [level index] [start distance]. Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 390, height: 700 } })
p.on('pageerror', (e) => console.log('ERR', String(e)))
await p.goto('http://localhost:43911/?lang=cs&test&step')
await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 })
await p.evaluate((i) => { const lj = (window as any).lj; lj.setBot(false); void lj.start(i) }, Number(process.argv[2] ?? 54))
await p.evaluate(() => (window as any).lj.advance(10))
await p.evaluate((d) => {
  const r = (window as any).lj.run
  const s = r.obs.find((x: any) => x.ob.kind === 'bear')
  r.pz = s.ob.z - d; r.stopAtZ = Infinity
  for (const x of r.obs) if (x !== s) x.done = true
}, Number(process.argv[3] ?? 24))
for (let i = 0; i < 24; i++) {
  const url = await p.evaluate(() => { (window as any).lj.advance(6); return (document.querySelector('canvas') as HTMLCanvasElement).toDataURL('image/jpeg', 0.85) })
  writeFileSync(`/tmp/bear-${String(i).padStart(2, '0')}.jpg`, Buffer.from(url.split(',')[1]!, 'base64'))
}
console.log(await p.evaluate(() => { const r = (window as any).lj.run; return JSON.stringify({ dead: r.dead, mauled: r.mauled, gear: r.gear }) }))
await b.close()
