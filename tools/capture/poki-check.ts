// Checks the Poki flow with a stand-in SDK: gameplay start/stop, no play behind ads, the second chance and doubled coins.
// Needs `npx vite --mode poki --port 43911`.
import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 390, height: 760 } })
p.on('pageerror', (e) => console.log('ERR', String(e)))
await p.addInitScript(() => {
  const log: string[] = ((window as any).pokiLog = [])
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
  ;(window as any).PokiSDK = {
    init: async () => {}, gameLoadingFinished: () => log.push('loaded'),
    gameplayStart: () => log.push('start'), gameplayStop: () => log.push('stop'),
    commercialBreak: async (on?: () => void) => { log.push('break'); on?.(); await wait(1500); log.push('break-end') },
    rewardedBreak: async (on?: () => void) => { log.push('rewarded'); on?.(); await wait(800); log.push('rewarded-end'); return true },
  }
})
await p.goto('http://localhost:43911/?test&lang=cs')
await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 })
const lj = () => p.evaluate(() => { const r = (window as any).lj.run; return { screen: (window as any).lj.screen(), pz: +r.pz.toFixed(1), dead: r.dead, revived: r.revived } })
await p.click('[data-act="play"]')
await p.waitForTimeout(500)
// die on level 1 by doing nothing
await p.waitForFunction(() => (window as any).lj.screen() === 'dead', null, { timeout: 90000 })
await p.waitForTimeout(1200)
console.log('dead', await lj(), await p.evaluate(() => (window as any).pokiLog.join(' ')))
await p.screenshot({ path: '/tmp/poki-dead.png' })
await p.click('[data-act="revive"]')
await p.waitForTimeout(1500)
console.log('after revive', await lj())
// retry: an ad break, and input during it must not start play
await p.waitForFunction(() => (window as any).lj.screen() === 'dead', null, { timeout: 90000 })
await p.waitForTimeout(1500)
const before = (await p.evaluate(() => (window as any).pokiLog.length)) as number
await p.click('[data-act="retry"]')
await p.waitForTimeout(300)
await p.keyboard.press('Enter'); await p.mouse.click(200, 400)
const during = await lj()
await p.waitForTimeout(2000)
console.log('during ad', during, 'after', await lj(), await p.evaluate((n) => (window as any).pokiLog.slice(n).join(' '), before))
await b.close()
