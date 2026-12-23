import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 1536, height: 1024 } })
p.on('pageerror', (e) => console.log('ERR', String(e)))
await p.goto('http://localhost:43911/tools/sheet/' + process.env.PAGE)
await p.waitForFunction(() => (window as any).ready, null, { timeout: 120000 })
await p.screenshot({ path: process.env.OUT!, fullPage: true })
await b.close()
