// The hero on the title in each gear set, and the shop. Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const today = new Date().toISOString().slice(0, 10)
const shots: [string, { axe: number; helmet: number; boots: number }][] = [['basic', { axe: 0, helmet: 0, boots: 0 }], ['pro', { axe: 1, helmet: 1, boots: 1 }], ['master', { axe: 2, helmet: 2, boots: 2 }], ['mix', { axe: 2, helmet: 1, boots: 0 }]]
for (const [name, gear] of shots) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } })
  p.on('pageerror', (e) => console.log('ERR', String(e)))
  await p.addInitScript((s) => localStorage.setItem('drevorubec.save.v1', s), JSON.stringify({ v: 1, unlocked: 3, wood: 0, coins: 400, gear, sound: false, seenRotten: false, stars: [], outfits: ['red'], outfit: 'red', dailyLast: today, dailyStreak: 1 }))
  await p.goto('http://localhost:43911/?lang=cs')
  await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 })
  await p.waitForTimeout(1300)
  if (name === 'pro') { await p.click('[data-act="shop"]'); await p.waitForTimeout(400); await p.screenshot({ path: '/tmp/sets-shop.png' }); await p.click('[data-act="back"]'); await p.waitForTimeout(600) }
  await p.evaluate(() => { for (const el of document.querySelectorAll<HTMLElement>('.stack, .wood, .logo')) el.style.visibility = 'hidden' })
  await p.screenshot({ path: `/tmp/sets-${name}.png` })
  await p.close()
}
await b.close()
