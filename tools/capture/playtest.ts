// Plays the first level like a person on a phone: real touch tap to chop, mouse swipes to jump and dodge. Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
await p.goto('http://localhost:43911/?test&lang=cs')
await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 })
await p.waitForTimeout(500)
await p.touchscreen.tap(195, 395) // Hrát
await p.waitForFunction(() => (window as any).lj?.screen() === 'play')
const state = () => p.evaluate(() => { const r = (window as any).lj.run; return { hint: r.hint, wood: r.wood, z: +r.pz.toFixed(1), dead: r.dead, won: r.won, lane: r.lane, scr: (window as any).lj.screen() } })
const waitHint = (h: string) => p.waitForFunction((h) => (window as any).lj.run.hint === h, h, { timeout: 90000 })
await waitHint('chop'); console.log('hint chop', await state())
await p.touchscreen.tap(195, 600); await p.waitForTimeout(300); console.log('after tap', await state())
const swipe = async (dx: number, dy: number) => { await p.mouse.move(195, 600); await p.mouse.down(); await p.mouse.move(195 + dx / 2, 600 + dy / 2); await p.mouse.move(195 + dx, 600 + dy); await p.mouse.up() }
await waitHint('jump'); console.log('hint jump', await state())
await swipe(0, -150); await p.waitForTimeout(400); console.log('after swipe up', await state())
await waitHint('dodge'); console.log('hint dodge', await state())
await swipe(-150, 0); await p.waitForTimeout(400); console.log('after swipe left', await state())
await p.screenshot({ path: '/tmp/lj-play.png' })
await b.close()
