// Dev page: every Meshy prop in a labelled grid (?files=a,b,c). Not in the build.
import { AmbientLight, Box3, Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
const q = new URLSearchParams(location.search)
const files = (q.get('files') ?? Array.from({ length: 23 }, (_, i) => `p${i + 1}`).join(',')).split(',')
const C = 6, S = 256, R = Math.ceil(files.length / C)
const r = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
r.setSize(C * S, R * S); r.outputColorSpace = SRGBColorSpace; r.setScissorTest(true)
document.body.append(r.domElement)
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
for (let i = 0; i < files.length; i++) {
  const g = await loader.loadAsync(`./meshy/${files[i]}.glb`)
  const sc = new Scene(); sc.background = new Color('#fbf3e6')
  sc.add(new HemisphereLight('#fff', '#a08060', 1.6), new AmbientLight('#fff', 0.4))
  const d = new DirectionalLight('#fff', 1.6); d.position.set(2, 4, 3); sc.add(d)
  sc.add(g.scene)
  const box = new Box3().setFromObject(g.scene), size = box.getSize(new Vector3()), c = box.getCenter(new Vector3())
  const cam = new PerspectiveCamera(35, 1, 0.01, 1000)
  const dist = Math.max(size.x, size.y, size.z) * 2
  cam.position.set(c.x + dist * 0.5, c.y + dist * 0.25, c.z + dist * 0.85); cam.lookAt(c)
  const x = (i % C) * S, y = (R - 1 - Math.floor(i / C)) * S
  r.setViewport(x, y, S, S); r.setScissor(x, y, S, S); r.render(sc, cam)
  const s = document.createElement('div'); s.textContent = `${files[i]} ${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)}`
  s.style.cssText = `position:absolute;left:${x + 4}px;top:${Math.floor(i / C) * S + 4}px;font:14px sans-serif`
  document.body.append(s)
}
;(window as unknown as { ready: boolean }).ready = true
