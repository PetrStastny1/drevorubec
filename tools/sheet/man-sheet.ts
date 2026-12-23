// Dev page: the base lumberjack (the original skinned model, reshaped after the design) from three sides:
// three-quarter, front, back. ?raw skips the reshape, ?pose=<clip>:<time> poses him. Not part of the game build.
import { AmbientLight, Color, DirectionalLight, HemisphereLight, OrthographicCamera, Scene, SRGBColorSpace, WebGLRenderer, ACESFilmicToneMapping, Group, Mesh, CircleGeometry, MeshBasicMaterial, AnimationMixer } from 'three'
import { loadBase } from '../../src/game/render3d/base.ts'

const q = new URLSearchParams(location.search)
const W = 1536, H = 1024
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(W, H)
renderer.outputColorSpace = SRGBColorSpace
renderer.toneMapping = ACESFilmicToneMapping
renderer.toneMappingExposure = 0.95
document.body.append(renderer.domElement)
const scene = new Scene()
scene.background = new Color('#fbf3e6')
scene.add(new HemisphereLight('#ffe9cc', '#9a7050', 1.1), new AmbientLight('#ffffff', 0.25))
const key = new DirectionalLight('#ffe8c8', 2.0)
key.position.set(3, 5, 6)
const rim = new DirectionalLight('#ffffff', 0.6)
rim.position.set(-4, 3, -5)
scene.add(key, rim)
const make = await loadBase({ raw: q.has('raw') })
const views: [number, number, number][] = [[-0.5, -1.55, 1.1], [0, 0.1, 0.9], [Math.PI, 1.55, 0.9]]
const [clip, at] = (q.get('pose') ?? '').split(':')
for (const [yaw, x, s] of views) {
  const b = make()
  if (clip) {
    const m = new AnimationMixer(b.model)
    const c = b.clips.find((c) => c.name === clip)
    if (c) { m.clipAction(c).play(); m.setTime(Number(at ?? 0)) }
  }
  const g = new Group()
  g.add(b.root)
  g.rotation.y = yaw
  g.position.set(x, s > 1 ? -0.55 : -0.25, 0)
  g.scale.setScalar(s)
  const shadow = new Mesh(new CircleGeometry(0.55, 24), new MeshBasicMaterial({ color: '#e8dcc8' }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.002
  shadow.scale.set(1.2, 0.5, 1)
  g.add(shadow)
  scene.add(g)
}
const cam = new OrthographicCamera(-W / H * 1.5, W / H * 1.5, 1.5, -1.5, 0.1, 50)
cam.position.set(0, 0.75, 10)
cam.lookAt(0, 0.75, 0)
renderer.render(scene, cam)
;(window as unknown as { ready: boolean }).ready = true
import { Box3, Vector3 as V3 } from 'three'
;(window as unknown as { measure: () => unknown }).measure = () => {
  const b = make()
  b.root.updateMatrixWorld(true)
  const out: Record<string, number[]> = {}
  b.model.traverse((o) => {
    const m = o as Mesh
    if (!m.isMesh) return
    const box = new Box3().setFromObject(m, true)
    out[(m.material as { name: string }).name] = [...box.min.toArray(), ...box.max.toArray()].map((v) => +v.toFixed(3))
  })
  b.model.traverse((o) => { if ((o as { isBone?: boolean }).isBone) out['bone:' + o.name] = o.getWorldPosition(new V3()).toArray().map((v) => +v.toFixed(3)) })
  return out
}
