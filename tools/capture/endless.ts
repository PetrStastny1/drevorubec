// The endless walkway with the bot, skipping to each leg's end: the hand-over, distance, a still per leg: /tmp/endless-N.jpg.
// Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 390, height: 700 } })
p.on('pageerror', (e) => console.log('ERR', String(e)))
await p.goto('http://localhost:43911/?lang=cs&test&step')
await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 })
await p.evaluate(() => { const lj = (window as any).lj; lj.setBot(true); void lj.endless() })
let leg = -1
for (let i = 0; i < 200; i++) {
  // jump to just before the end of the leg (the walk in between takes too long to draw here)
  await p.evaluate(() => { const r = (window as any).lj.run; if (r.pz < 440) { r.pz = 440; for (const x of r.obs) if (x.ob.z < 470) x.done = true } })
  const [url, d, scr, hud] = await p.evaluate(() => { const lj = (window as any).lj; lj.advance(30); return [(document.querySelector('canvas') as HTMLCanvasElement).toDataURL('image/jpeg', 0.8), lj.dist(), lj.screen(), document.querySelector('#hud .lv')?.textContent] })
  const l = Math.floor((d as number) / 500)
  if (l !== leg) { leg = l; writeFileSync(`/tmp/endless-${l}.jpg`, Buffer.from((url as string).split(',')[1]!, 'base64')); console.log('leg', l, d, scr, hud) }
  if (scr !== 'play' || l >= 3) { console.log('stop', d, scr); break }
}
await b.close()
