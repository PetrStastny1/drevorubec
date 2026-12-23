// Dev page: the Meshy lumberjack through the game's Man interface: basic, Professional and Master gear, from the front
// and the game camera's side; ?pose=run|chop|jump|slide|die:<why>|cheer, ?t=seconds. Not in the build.
import { Vector3, Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three'
import { loadLumberjack } from '../../src/game/render3d/lumberjack.ts'
const q = new URLSearchParams(location.search)
const pose = q.get('pose') ?? 'idle', T = Number(q.get('t') ?? 0.6)
const views = (q.get('sets') ?? '0,1,2').split(',').map(Number).flatMap((g) => [[g, 0]]).concat((q.get('sets') ?? '0,1,2').split(',').map(Number).map((g) => [g, 1]))
const W = 256, H = 400
const r = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
r.setSize(W * views.length, H); r.outputColorSpace = SRGBColorSpace; r.setScissorTest(true)
document.body.append(r.domElement)
const make = await loadLumberjack()
views.forEach(([g, back], i) => {
  const sc = new Scene(); sc.background = new Color('#fbf3e6')
  sc.add(new HemisphereLight('#fff', '#a08060', 1.8))
  const d = new DirectionalLight('#fff', 1.6); d.position.set(2, 4, 5); sc.add(d)
  const m = make()
  m.dress({ axe: g, helmet: g, boots: g })
  if (q.get('shirt')) m.wear(q.get('shirt')!, q.get('pants') ?? '#2b4166')
  if (pose === 'idle') m.idle()
  else if (pose !== 'rest') { m.land(); m.run(7) }
  if (pose === 'chop') m.swing()
  if (pose === 'jump') m.jump()
  if (pose === 'slide') m.slide(true)
  if (pose.startsWith('die')) m.die(pose.split(':')[1])
  if (pose === 'cheer') (m as unknown as { cheer(): void }).cheer()
  for (let k = 0; k < T * 60; k++) m.update(1 / 60)
  sc.add(m.root)
  const cam = new PerspectiveCamera(32, W / H, 0.05, 50)
  const cp = q.get('cam')?.split(',').map(Number)
  if (back && cp) cam.position.set(cp[0]!, cp[1]!, cp[2]!); else if (back) cam.position.set(3.2, 1.2, 1.2); else cam.position.set(0.9, 1.3, 4)
  const lk = q.get('look')?.split(',').map(Number)
  if (lk && back) cam.lookAt(lk[0]!, lk[1]!, lk[2]!); else cam.lookAt(0, 0.95, 0)
  if (q.get('fov') && back) { cam.fov = Number(q.get('fov')); cam.updateProjectionMatrix() }
  r.setViewport(i * W, 0, W, H); r.setScissor(i * W, 0, W, H); r.render(sc, cam)
})
if (q.has('probe')) {
  const m = make() as unknown as { land(): void; run(v: number): void; jump(): void; slide(on: boolean): void; update(dt: number): void; probe(): unknown }
  const log: unknown[] = []
  const step = (n: number) => { for (let k = 0; k < n; k++) m.update(1 / 60) }
  m.land(); m.run(9); step(30); log.push(['run', m.probe()])
  m.jump(); step(60); log.push(['jump', m.probe()])
  m.land(); step(2); log.push(['land+2', m.probe()]); step(30); log.push(['land+30', m.probe()])
  m.slide(true); step(90); log.push(['slide', m.probe()])
  m.slide(false); step(2); log.push(['unslide+2', m.probe()]); step(30); log.push(['unslide+30', m.probe()])
  ;(window as unknown as { probe: unknown }).probe = log
}
if (q.has('feet')) {
  // how fast a planted foot slides back under him at timeScale 1: the speed the clip is made for
  const out: Record<string, number> = {}
  for (const sp of [7, 10]) {
    const m = make(); m.land(); m.run(sp)
    m.root.updateMatrixWorld(true)
    const foot = m.root.getObjectByName('mixamorigLeftToeBase') ?? m.root.getObjectByName('mixamorigLeftFoot')!
    const ys: number[] = [], zs: number[] = []
    for (let k = 0; k < 240; k++) { m.update(1 / 120); m.root.updateMatrixWorld(true); const v = foot.getWorldPosition(new Vector3()); ys.push(v.y); zs.push(v.z) }
    const lo = Math.min(...ys)
    const vs: number[] = []
    for (let k = 1; k < 240; k++) if (ys[k]! < lo + 0.03) vs.push((zs[k - 1]! - zs[k]!) * 120)
    vs.sort((a, b) => a - b)
    out[`clip@${sp}`] = vs[Math.floor(vs.length / 2)]!
  }
  ;(window as unknown as { feet: unknown }).feet = out
}
;(window as unknown as { ready: boolean }).ready = true
