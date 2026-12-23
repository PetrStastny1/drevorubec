// Stills of the hero: on the title (front), running from the game camera, close side views mid-chop, jump and slide.
// Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const today = new Date().toISOString().slice(0, 10)
const save = JSON.stringify({ v: 1, unlocked: 3, wood: 0, coins: 40, gear: { axe: 0, helmet: 0, boots: 0 }, sound: false, seenRotten: false, stars: [], outfits: ['red'], outfit: 'red', dailyLast: today, dailyStreak: 1 })
const page = async (w: number, h: number, q: string) => {
  const p = await b.newPage({ viewport: { width: w, height: h } })
  p.on('pageerror', (e) => console.log('ERR', String(e)))
  await p.addInitScript((s) => localStorage.setItem('drevorubec.save.v1', s), save)
  await p.goto(`http://localhost:43911/?lang=cs&${q}`)
  await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 })
  return p
}
let p = await page(390, 844, '')
await p.waitForTimeout(1500)
await p.evaluate(() => { for (const el of document.querySelectorAll<HTMLElement>('.stack, .wood')) el.style.visibility = 'hidden' })
await p.screenshot({ path: '/tmp/hero-front.png' })
await p.close()
p = await page(390, 760, 'test')
await p.evaluate(() => void (window as any).lj.start(0))
await p.waitForTimeout(1500)
await p.screenshot({ path: '/tmp/hero-run.png' })
await p.close()
p = await page(320, 380, 'test&close&side')
await p.evaluate(() => void (window as any).lj.start(5))
await p.waitForTimeout(1200)
// nothing in the way while posing
await p.evaluate(() => { for (const s of (window as any).lj.run.obs) { s.done = true; s.triggered = true } })
await p.evaluate(() => { document.getElementById('hud')!.hidden = true })
await p.screenshot({ path: '/tmp/hero-side-run.png' })
for (let i = 0; i < 4; i++) {
  await p.keyboard.press('j')
  await p.waitForTimeout(Number(process.env.AT ?? 110))
  await p.screenshot({ path: `/tmp/hero-chop-${i}.png` })
  await p.waitForTimeout(600)
}
await p.keyboard.press('ArrowUp'); await p.waitForTimeout(150); await p.screenshot({ path: '/tmp/hero-jump.png' })
await p.waitForTimeout(700)
await p.keyboard.press('ArrowDown'); await p.waitForTimeout(250); await p.screenshot({ path: '/tmp/hero-slide.png' })
await b.close()
