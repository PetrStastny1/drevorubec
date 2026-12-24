// Stills of the second-half traps as you come up to them, and a moment after they spring (bot off, standing in the lane
// the trap targets). Usage: npx tsx tools/capture/traps2.ts kind:level[:distance[:lane]] ... Needs `npx vite --port 43911`.
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
// the stepped clock draws no frames by itself: read the canvas right after a step
const shot = async (p: import('@playwright/test').Page, path: string) => {
  const url = await p.evaluate(() => { (window as any).lj.advance(1); return (document.querySelector('canvas') as HTMLCanvasElement).toDataURL('image/jpeg', 0.85) })
  writeFileSync(path, Buffer.from(url.split(',')[1]!, 'base64'))
}
for (const arg of process.argv.slice(2)) {
  const [kind, lv, dzs, ln] = arg.split(':') as [string, string, string | undefined, string | undefined]
  const p = await b.newPage({ viewport: { width: 390, height: 700 } })
  p.on('pageerror', (e) => console.log('ERR', String(e)))
  await p.goto('http://localhost:43911/?lang=cs&test&step')
  await p.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 })
  await p.evaluate((i) => { const lj = (window as any).lj; lj.setBot(false); void lj.start(i) }, Number(lv))
  await p.evaluate(() => (window as any).lj.advance(10))
  const dz = Number(dzs ?? 11)
  await p.evaluate(([k, d, l]) => {
    const r = (window as any).lj.run
    const s = r.obs.find((x: any) => x.ob.kind === k && (k !== 'rot' || x.ob.phase))
    const o = s.ob
    r.pz = o.z - Number(d)
    const lane = l !== '' ? Number(l) : o.lanes === 1 ? -1 : o.lanes === 4 ? 1 : 0
    r.lane = lane; r.px = lane * 1.6; r.stopAtZ = Infinity
    for (const x of r.obs) if (x !== s) x.done = true
  }, [kind, String(dz), ln ?? ''])
  await p.evaluate(() => (window as any).lj.advance(2))
  await shot(p, `/tmp/t2-${kind}-0.jpg`)
  await p.evaluate(() => (window as any).lj.advance(48))
  await shot(p, `/tmp/t2-${kind}-1.jpg`)
  await p.evaluate(() => (window as any).lj.advance(40))
  await shot(p, `/tmp/t2-${kind}-2.jpg`)
  console.log(kind, await p.evaluate((k) => { const r = (window as any).lj.run; const s = r.obs.find((x: any) => x.ob.kind === k); return JSON.stringify({ py: r.py.toFixed(2), dead: r.dead, pz: r.pz.toFixed(1), z: s.ob.z, trig: s.triggered, bz: s.bz, done: s.done, lane: r.lane, px: r.px }) }, kind))
  await p.close()
}
await b.close()
