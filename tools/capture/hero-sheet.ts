// Renders tools/sheet/${process.env.PAGE ?? "hero"}.html to /tmp/hero-sheet.png (and the GLB to /tmp/timber-trap-hero.glb with GLB=1).
// Needs `npx vite --port 43911`.
import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 1536, height: 1024 } })
p.on('console', (m) => console.log('LOG', m.text()))
p.on('pageerror', (e) => console.log('ERR', String(e)))
await p.goto(`http://localhost:43911/tools/sheet/${process.env.PAGE ?? "hero"}.html${process.env.Q ?? ''}`)
await p.waitForFunction(() => (window as any).ready, null, { timeout: 60000 })
await p.screenshot({ path: process.env.OUT ?? '/tmp/hero-sheet.png' })
if (process.env.GLB) writeFileSync('/tmp/timber-trap-hero.glb', Buffer.from(await p.evaluate(() => (window as any).heroGlb()), 'base64'))
await b.close()
