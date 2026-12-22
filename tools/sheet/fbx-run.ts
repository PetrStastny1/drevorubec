import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const [f, keep = '', out = ''] = process.argv.slice(2)
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' })
const p = await b.newPage()
p.on('pageerror', (e) => console.log(String(e)))
await p.goto(`http://localhost:43911/tools/sheet/fbx.html?f=${f}&keep=${keep}`)
await p.waitForFunction(() => document.title === 'done', null, { timeout: 120000 })
console.log(JSON.stringify(await p.evaluate(() => (window as any).info), null, 1))
if (out) writeFileSync(out, Buffer.from(await p.evaluate(() => (window as any).glb), 'base64'))
await b.close()
