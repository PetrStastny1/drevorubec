// A true-speed video of the bot playing a level: the game's clock is stepped 1/60 s per frame (?test&step) and each frame
// is read off the canvas. Usage: LV=0 SEC=12 npx tsx tools/capture/video.ts → /tmp/vid/*.jpg, then ffmpeg. Needs vite on 43911.
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: Number(process.env.W ?? 360), height: Number(process.env.H ?? 640) }, deviceScaleFactor: 1 })
await p.goto('http://localhost:43911/?lang=cs&test&step' + (process.env.Q ?? ''))
if (process.env.JUMPS) await p.evaluate(() => { (window as any).noBot = true })
await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 })
await p.evaluate((i) => { const lj = (window as any).lj; lj.setBot(!(window as any).noBot); void lj.start(i) }, Number(process.env.LV ?? 0))
await p.waitForTimeout(500)
// skip ahead without capturing (frames at 60 Hz)
if (process.env.SKIP) await p.evaluate((n) => (window as any).lj.advance(n), Number(process.env.SKIP))
rmSync('/tmp/vid', { recursive: true, force: true }); mkdirSync('/tmp/vid')
const every = Number(process.env.EVERY ?? 2)
const n = Math.round(Number(process.env.SEC ?? 10) * 60 / every)
for (let k = 0; k < n; k++) {
  // JUMPS=10,40: press jump at these captured frames (a player's jump over open boards)
  if ((process.env.JUMPS ?? '').split(',').includes(String(k))) await p.evaluate(() => (window as any).lj.act('jump'))
  const url = await p.evaluate((e) => { (window as any).lj.advance(e); return (document.querySelector('canvas') as HTMLCanvasElement).toDataURL('image/jpeg', 0.8) }, every)
  writeFileSync(`/tmp/vid/${String(k).padStart(5, '0')}.jpg`, Buffer.from(url.split(',')[1]!, 'base64'))
}
await b.close()
