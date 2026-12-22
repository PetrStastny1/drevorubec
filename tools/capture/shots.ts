// Screenshots of the title, the run and a few bot moments (portrait and landscape). Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
const URL = process.env.URL ?? 'http://localhost:43911/?test&lang=cs'
const OUT = process.env.OUT ?? '/tmp/lj'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
for (const [name, w, h] of [['portrait', 390, 844], ['landscape', 1280, 720]] as const) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: name === 'portrait' })
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await p.goto(URL)
  await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 })
  await p.waitForTimeout(800)
  await p.screenshot({ path: `${OUT}-${name}-title.png` })
  await p.evaluate(() => { (window as any).lj.setBot(true); void (window as any).lj.start(Number(new URLSearchParams(location.search).get('lvl') ?? 0)) })
  for (const s of [1.2, 2.6, 4.2, 6.5]) {
    await p.waitForTimeout(s * 1000 - (s > 1.2 ? 0 : 0))
    await p.screenshot({ path: `${OUT}-${name}-run${s}.png` })
  }
  console.log(name, errors.slice(0, 5))
  await p.close()
}
await b.close()
