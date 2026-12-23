// Dev page: the hero on a cream background from three sides (three-quarter, front, back), like the owner's design sheet,
// and his GLB export (window.heroGlb() returns it as base64). Not part of the game build.
import { AmbientLight, Color, DirectionalLight, HemisphereLight, OrthographicCamera, Scene, SRGBColorSpace, WebGLRenderer, ACESFilmicToneMapping, Group, Mesh, CircleGeometry, MeshBasicMaterial } from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { makeHero } from '../../src/game/render3d/hero.ts'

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
scene.add(new HemisphereLight('#ffe9cc', '#9a7050', 1.1), new AmbientLight('#ffffff', 0.2))
const key = new DirectionalLight('#ffe8c8', 2.0)
key.position.set(3, 5, 6)
const rim = new DirectionalLight('#ffffff', 0.6)
rim.position.set(-4, 3, -5)
scene.add(key, rim)
const views: [number, number, number][] = [[-0.5, -1.55, 1.1], [0, 0.1, 0.9], [Math.PI, 1.55, 0.9]]
const heroes: ReturnType<typeof makeHero>[] = []
for (const [yaw, x, s] of views) {
  const h = makeHero()
  if (q.has('gear')) h.dress({ axe: +q.get('gear')![0]!, helmet: +q.get('gear')![1]!, boots: +q.get('gear')![2]! })
  h.idle()
  h.update(0.016)
  const g = new Group()
  g.add(h.root)
  g.rotation.y = yaw
  g.position.set(x, s > 1 ? -0.55 : -0.25, 0)
  g.scale.setScalar(s)
  const shadow = new Mesh(new CircleGeometry(0.55, 24), new MeshBasicMaterial({ color: '#e8dcc8' }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.002
  shadow.scale.set(1.2, 0.5, 1)
  g.add(shadow)
  scene.add(g)
  heroes.push(h)
}
const cam = new OrthographicCamera(-W / H * 1.5, W / H * 1.5, 1.5, -1.5, 0.1, 50)
cam.position.set(0, 0.75, 10)
cam.lookAt(0, 0.75, 0)
renderer.render(scene, cam)
;(window as unknown as { ready: boolean }).ready = true
;(window as unknown as { heroGlb: () => Promise<string> }).heroGlb = async () => {
  const h = makeHero()
  const buf = (await new GLTFExporter().parseAsync(h.root, { binary: true })) as ArrayBuffer
  let bin = ''
  const bytes = new Uint8Array(buf)
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!)
  return btoa(bin)
}
