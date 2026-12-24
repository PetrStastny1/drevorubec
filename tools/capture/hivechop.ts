// Stills of a chop while standing at a hive (the bot taps when the swarm is away): /tmp/hive-NN.jpg. Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 390, height: 700 } })
p.on('pageerror', (e) => console.log('ERR', String(e)))
await p.goto('http://localhost:43911/?lang=cs&test&step')
await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 })
await p.evaluate((i) => { const lj = (window as any).lj; lj.setBot(false); void lj.start(i) }, Number(process.argv[2] ?? 60))
await p.evaluate(() => (window as any).lj.advance(10))
await p.evaluate(() => {
  const r = (window as any).lj.run
  const s = r.obs.find((x: any) => x.ob.kind === 'hive')
  r.pz = s.ob.z - 6; r.lane = 0; r.px = 0
  for (const x of r.obs) if (x !== s) x.done = true
})
// stand at the hive
await p.evaluate(() => (window as any).lj.advance(150))
// the bot chops when the swarm is away; keep the frames from the tap on
await p.evaluate(() => (window as any).lj.setBot(true))
let n = 0
for (let i = 0; i < 400 && n < 12; i++) {
  const [url, chopped] = await p.evaluate(() => { const l = (window as any).lj; l.advance(3); return [(document.querySelector('canvas') as HTMLCanvasElement).toDataURL('image/jpeg', 0.85), l.probe().includes('chopU:') || l.probe().includes('spinU:')] })
  if (chopped || n > 0) writeFileSync(`/tmp/hive-${String(n++).padStart(2, '0')}.jpg`, Buffer.from((url as string).split(',')[1]!, 'base64'))
}
console.log(await p.evaluate(() => { const l = (window as any).lj; return l.probe() + ' dead ' + l.run.dead }))
await b.close()
