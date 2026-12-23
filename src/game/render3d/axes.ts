// The axes in the shop, built from simple shapes after Petr's reference sheet: three hatchets (plain wood, light wood
// with a green grip, black composite with orange) and two long felling axes (green grip, composite). Each comes back
// with its long axis along x, the head at +x and the blade towards -y, ready for the hand (lumberjack.ts).
import {
  BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Group, LatheGeometry, Mesh, MeshStandardMaterial, Shape,
  TorusGeometry, Vector2,
} from 'three'

type Handle = 'wood' | 'green' | 'composite'
interface Spec { handle: Handle; head: 'classic' | 'bearded' | 'composite'; long: boolean }
/** Shop steps 0–4. */
export const AXE_SPECS: Spec[] = [
  { handle: 'wood', head: 'classic', long: false },
  { handle: 'green', head: 'bearded', long: false },
  { handle: 'composite', head: 'composite', long: false },
  { handle: 'green', head: 'bearded', long: true },
  { handle: 'composite', head: 'composite', long: true },
]
/** How long each one is in his hand (metres). */
export const AXE_LENGTH = [0.85, 0.88, 0.9, 1.2, 1.25]

const WOOD = new Color('#e39a3c'), LIGHT = new Color('#ecc98c'), GREEN = new Color('#4f7a3a')
const BLACK = new Color('#3b3b3e'), ORANGE = new Color('#f07a12')
const steel = new MeshStandardMaterial({ color: '#4a4a4d', metalness: 0.45, roughness: 0.5 })
const edge = new MeshStandardMaterial({ color: '#d9dbe0', metalness: 0.6, roughness: 0.28 })
const orange = new MeshStandardMaterial({ color: ORANGE, roughness: 0.55 })
const grain = new MeshStandardMaterial({ vertexColors: true, roughness: 0.65 })

/** The handle: a turned shaft with a swelling knob at the foot, slightly bowed, coloured by its kind. */
function handle(kind: Handle, len: number, r0: number): BufferGeometry {
  const pts: Vector2[] = []
  for (let i = 0; i <= 50; i++) {
    const v = i / 50
    const knob = Math.exp(-(((v - 0.035) / 0.05) ** 2)) * 0.25
    const r = r0 * (kind === 'composite' ? 1.12 : 1) * (0.92 + knob + 0.1 * v)
    pts.push(new Vector2(i === 0 || i === 50 ? r * 0.6 : r, v * len))
  }
  const geo = new LatheGeometry(pts, 12)
  const pos = geo.attributes.position!
  const cols: number[] = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), v = y / len
    // oval in section, and a gentle bow away from the blade
    pos.setZ(i, pos.getZ(i) * 0.72)
    pos.setX(i, x + 0.04 * len * Math.sin(Math.PI * v) * (v < 0.9 ? 1 : 0.9))
    let c = kind === 'wood' ? WOOD : kind === 'green' ? LIGHT : BLACK
    if (kind === 'green' && v + 1.2 * x / len < 0.2) c = GREEN
    if (kind === 'composite' && v + 2.4 * x / len > 0.3 && v + 2.4 * x / len < 0.52) c = ORANGE
    // a faint grain on wood
    const shade = kind === 'composite' ? 1 : 0.94 + 0.06 * Math.sin(y * 90 + x * 40)
    cols.push(c.r * shade, c.g * shade, c.b * shade)
  }
  geo.setAttribute('color', new Float32BufferAttribute(cols, 3))
  geo.computeVertexNormals()
  return geo
}

/** The head's side outline (u: towards the blade, v: down from the top) and its cutting edge, in units of the hatchet. */
function outline(kind: Spec['head']): { body: [number, number][]; edge: [number, number][] } {
  if (kind === 'classic') return {
    body: [[-0.1, -0.015], [-0.085, 0], [0.08, -0.005], [0.2, 0.0], [0.29, 0.02], [0.305, -0.06], [0.305, -0.15], [0.285, -0.23], [0.255, -0.28], [0.16, -0.22], [0.08, -0.19], [-0.085, -0.19], [-0.1, -0.175]],
    edge: [[0.29, 0.02], [0.305, -0.06], [0.305, -0.15], [0.285, -0.23], [0.255, -0.28], [0.22, -0.255], [0.255, -0.2], [0.265, -0.13], [0.262, -0.06], [0.25, 0.005]],
  }
  if (kind === 'bearded') return {
    body: [[-0.085, -0.015], [-0.07, 0], [0.08, -0.005], [0.18, 0.0], [0.235, 0.01], [0.25, -0.08], [0.245, -0.18], [0.225, -0.27], [0.2, -0.335], [0.165, -0.3], [0.12, -0.24], [0.07, -0.19], [-0.07, -0.19], [-0.085, -0.175]],
    edge: [[0.235, 0.01], [0.25, -0.08], [0.245, -0.18], [0.225, -0.27], [0.2, -0.335], [0.175, -0.31], [0.2, -0.25], [0.212, -0.17], [0.212, -0.08], [0.2, -0.0]],
  }
  return {
    body: [[-0.12, -0.05], [-0.1, -0.02], [0.05, 0.0], [0.17, 0.0], [0.245, 0.01], [0.26, -0.06], [0.255, -0.16], [0.23, -0.25], [0.2, -0.24], [0.12, -0.2], [0.05, -0.17], [-0.1, -0.16], [-0.12, -0.13]],
    edge: [[0.245, 0.01], [0.26, -0.06], [0.255, -0.16], [0.23, -0.25], [0.2, -0.24], [0.205, -0.16], [0.205, -0.06], [0.195, 0.005]],
  }
}

function slab(pts: [number, number][], s: number, depth: number): ExtrudeGeometry {
  const sh = new Shape(pts.map(([u, v]) => new Vector2(u * s, v * s)))
  return new ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: depth * 0.25, bevelSize: 0.004 * s, bevelSegments: 1 }).translate(0, 0, -depth / 2)
}

/** One axe of the shop (step 0–4), about one unit long, laid along x with the head at +x. */
export function makeAxe(step: number): Group {
  const spec = AXE_SPECS[Math.max(0, Math.min(AXE_SPECS.length - 1, step))]!
  const len = 1
  // a long axe has the same head on a much longer, slimmer handle
  const s = spec.long ? 0.56 : 1
  const r0 = spec.long ? 0.024 : 0.036
  const g = new Group()
  g.add(new Mesh(handle(spec.handle, len, r0), grain))
  const top = len - 0.012 * s
  const head = new Group()
  const o = outline(spec.head)
  head.add(new Mesh(slab(o.body, s, 0.055 * s), steel))
  head.add(new Mesh(slab(o.edge, s, 0.062 * s), edge))
  if (spec.head === 'composite') {
    // the orange cap on the poll
    head.add(new Mesh(slab([[-0.125, -0.05], [-0.1, -0.02], [-0.055, -0.012], [-0.055, -0.165], [-0.1, -0.16], [-0.125, -0.13]], s, 0.07 * s), orange))
  }
  head.position.y = top
  // the outline's v runs down from the top: flip it upright
  head.scale.y = 1
  g.add(head)
  if (spec.handle === 'composite') {
    // the orange loop at the foot
    const loop = new Mesh(new TorusGeometry(0.018 * (spec.long ? 0.8 : 1), 0.006, 6, 12).scale(0.8, 1.4, 1), orange)
    loop.position.set(0.004, 0.06, 0)
    g.add(loop)
  }
  // stand → lie along x: up becomes +x, the blade side (+u) becomes -y
  g.rotation.z = -Math.PI / 2
  const out = new Group()
  out.add(g)
  return out
}
