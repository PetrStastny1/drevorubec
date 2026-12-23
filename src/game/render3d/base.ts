// The base lumberjack: the original skinned Quaternius man (CC0) reshaped after the owner's design (reshape.ts),
// with his face, beard, hat, belt and axe. Gear variants come later.
import { Box3, Color, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape as Outline, TorusGeometry, Vector3 as V3, type AnimationClip, type Bone, type BufferGeometry, type Material, type Object3D, type SkinnedMesh } from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import manUrl from '../../models/man.glb?inline'
import { reshape, type Shape } from './reshape.ts'
import { Float32BufferAttribute } from 'three'

/** The design's build: broad V chest and shoulders, thick forearms, big hands and boots, shorter legs, a bigger head. */
const LEG = [0.72, 0.7]
export const SHAPE: Shape = {
  Bone: { scale: [1, 0.76, 0.85] },
  Hips: { wide: [1.15, 1.15], deep: [1.12, 1.12] },
  Abdomen: { wide: [1.12, 1.3], deep: [1.15, 1.25] },
  Torso: { wide: [1.32, 1.55], deep: [1.22, 1.28] },
  Neck: { len: 0.9, thick: [1.45, 1.35] },
  Head: { size: 1.28 },
}
for (const s of ['L', 'R']) {
  SHAPE[`Shoulder${s}`] = { len: 1.25, thick: [1.5, 1.6] }
  SHAPE[`UpperArm${s}`] = { len: 0.88, thick: [1.85, 1.75] }
  SHAPE[`LowerArm${s}`] = { len: 0.86, thick: [2.25, 1.7] }
  for (const b of ['Palm', 'MiddleHand', 'Fingers', 'Thumb1', 'Thumb2']) SHAPE[`${b}${s}`] = { size: 1.3 }
  SHAPE[`UpperLeg${s}`] = { len: LEG[0], thick: [1.35, 1.25] }
  SHAPE[`LowerLeg${s}`] = { len: LEG[1], thick: [1.25, 1.55] }
  SHAPE[`Foot${s}`] = { size: 1.9 }
}

export interface Base { root: Group; model: Object3D; clips: AnimationClip[] }

function bytes(dataUrl: string): ArrayBuffer {
  const text = atob(dataUrl.slice(dataUrl.indexOf(',') + 1))
  const out = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i)
  return out.buffer
}

/** Buffalo check (red, dark red, near-black) painted from each vertex's rest position, as the model has no UVs. */
function check(m: MeshStandardMaterial, color: { value: Color }): void {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uShirt = color
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRest;\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = aRest;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nuniform vec3 uShirt;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float s = 1.0 / 0.11;
        float bx = step(0.5, fract((vRest.x + vRest.z * 0.6) * s + 0.25));
        float by = step(0.5, fract(vRest.y * s + 0.1));
        float k = bx + by;
        diffuseColor.rgb = k < 0.5 ? uShirt : (k < 1.5 ? uShirt * 0.5 : uShirt * 0.09);`)
  }
}

/** Trousers that turn into the boot shafts below the boot tops (by rest height). */
function boots(m: MeshStandardMaterial, top: number, leather: Color): void {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTop = { value: top }
    shader.uniforms.uBoot = { value: leather }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRest;\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = aRest;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nuniform float uTop;\nuniform vec3 uBoot;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vRest.y < uTop) diffuseColor.rgb = uBoot;')
  }
}

const ring = (cx: number, cy: number, cz: number, rx: number, rz: number, n = 8, turn = Math.PI / 8): V3[] =>
  Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2; return new V3(cx + Math.cos(a) * rx, cy, cz + Math.sin(a) * rz) })
const hull = (...pts: (V3 | V3[])[]): BufferGeometry => new ConvexGeometry(pts.flat())
const flat = (color: string, rough = 0.8, metal = 0) => new MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: true })

export const COLORS = {
  shirt: '#c8231b', pants: '#25385c', skin: '#eda77a', hair: '#8f4a1d', beard: '#9a4c1c', brow: '#5a2e14',
  boot: '#7a4423', sole: '#3a2a20', belt: '#3b2a20', buckle: '#8f8a80', hat: '#d6a33a', handle: '#d48a34', steel: '#6c7178', edge: '#d9dde0',
}

export async function loadBase(opt: { raw?: boolean; axe?: boolean } = {}): Promise<() => Base> {
  const gltf = await new GLTFLoader().parseAsync(bytes(manUrl), '')
  const source = gltf.scene
  const clips = opt.raw ? gltf.animations : reshape(source, gltf.animations, SHAPE)
  // stand him 1.95 m tall to the top of the head (the hat comes on top)
  source.updateMatrixWorld(true)
  const top = new Box3().setFromObject(source, true).max.y
  source.scale.multiplyScalar(1.86 / top)
  source.updateMatrixWorld(true)
  // every vertex's rest position in the model's space, for the check and the boot shafts
  const skinned: SkinnedMesh[] = []
  source.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) skinned.push(o as SkinnedMesh) })
  const toModel = source.matrixWorld.clone().invert()
  for (const m of skinned) {
    const pos = m.geometry.attributes.position!
    const rest = new Float32Array(pos.count * 3)
    const v = new V3()
    for (let k = 0; k < pos.count; k++) {
      m.getVertexPosition(k, v).applyMatrix4(m.matrixWorld).applyMatrix4(toModel).multiply(source.scale)
      v.toArray(rest, k * 3)
    }
    m.geometry.setAttribute('aRest', new Float32BufferAttribute(rest, 3))
  }
  const { clone } = await import('three/examples/jsm/utils/SkeletonUtils.js')
  return () => {
    const model = clone(source)
    const root = new Group()
    root.add(model)
    const shirtU = { value: new Color(COLORS.shirt) }
    const mats: Record<string, Material> = {}
    const shirt = flat(COLORS.shirt)
    check(shirt, shirtU)
    const pants = flat(COLORS.pants)
    boots(pants, 0.3, new Color(COLORS.boot))
    const skin = flat(COLORS.skin, 0.75)
    const hair = flat(COLORS.hair)
    mats.Shirt = mats.Shirt2 = shirt
    mats.Pants = pants
    mats.Skin = skin
    mats.Hair2 = hair
    mats.Shoes = mats.Socks = flat(COLORS.boot)
    model.traverse((o) => {
      const m = o as SkinnedMesh
      if (!m.isMesh) return
      m.frustumCulled = false
      m.castShadow = true
      const name = (m.material as Material).name
      if (name === 'Hair') { m.visible = false; return }
      m.material = mats[name] ?? (m.material as Material)
    })
    model.updateMatrixWorld(true)
    const bones: Record<string, Bone> = {}
    model.traverse((o) => { if ((o as Bone).isBone) bones[o.name] = o as Bone })
    /** Builds a rigid piece in the model's rest coordinates (metres, feet at 0, facing +z) and hangs it on a bone. */
    const on = (bone: string, geo: BufferGeometry, m: Material): Mesh => {
      const mesh = new Mesh(geo, m)
      mesh.castShadow = true
      root.add(mesh)
      root.updateMatrixWorld(true)
      bones[bone]!.attach(mesh)
      return mesh
    }

    // face: a big polygonal beard with a moustache and a smile, a bold nose, heavy brows
    const beardM = flat(COLORS.beard)
    // half rings: only the front and the sides, from ear to ear (not behind the neck)
    const arc = (cy: number, cz: number, rx: number, rz: number, n = 9) =>
      Array.from({ length: n }, (_, i) => { const a = (i / (n - 1)) * Math.PI; return new V3(Math.cos(a) * rx, cy, cz + Math.sin(a) * rz) })
    on('Head', hull(
      arc(1.685, 0.02, 0.15, 0.16), arc(1.62, 0.01, 0.165, 0.235), arc(1.55, 0.02, 0.15, 0.24),
      arc(1.48, 0.05, 0.1, 0.2, 7), arc(1.43, 0.1, 0.045, 0.14, 5),
    ), beardM)
    on('Head', hull(ring(0.045, 1.632, 0.24, 0.05, 0.022, 6), ring(-0.045, 1.632, 0.24, 0.05, 0.022, 6), new V3(0, 1.652, 0.25)), beardM)
    const mouth = new Mesh(new TorusGeometry(0.04, 0.012, 4, 10, Math.PI), flat('#5a2418'))
    mouth.rotation.z = Math.PI
    mouth.position.set(0, 1.6, 0.252)
    root.add(mouth)
    root.updateMatrixWorld(true)
    bones.Head!.attach(mouth)
    on('Head', hull(new V3(0, 1.7, 0.205), new V3(0, 1.64, 0.278), new V3(0.036, 1.632, 0.22), new V3(-0.036, 1.632, 0.22), new V3(0, 1.625, 0.235), new V3(0.012, 1.69, 0.215), new V3(-0.012, 1.69, 0.215)), flat('#e8907a', 0.7))
    const browM = flat(COLORS.brow)
    for (const s of [1, -1]) on('Head', hull(ring(s * 0.06, 1.722, 0.19, 0.035, 0.012, 4, Math.PI / 4), ring(s * 0.06, 1.737, 0.188, 0.035, 0.012, 4, Math.PI / 4)), browM)

    // the hat: a tall mustard crown with a ridge and a wide brim
    const hatM = flat(COLORS.hat, 0.7)
    on('Head', hull(ring(0, 1.745, 0.02, 0.17, 0.18, 12), ring(0, 1.84, 0.02, 0.165, 0.175, 12), ring(0, 1.92, 0.02, 0.13, 0.14, 10), ring(0, 1.955, 0.02, 0.06, 0.1, 6)), hatM)
    on('Head', hull(ring(0, 1.735, 0.03, 0.285, 0.3, 14), ring(0, 1.77, 0.03, 0.265, 0.28, 14)), hatM)
    on('Head', hull(ring(0, 1.94, 0.02, 0.03, 0.11, 4, Math.PI / 4), ring(0, 1.98, 0.02, 0.022, 0.085, 4, Math.PI / 4)), hatM)

    // belt with a square buckle
    on('Hips', hull(ring(0, 0.84, -0.012, 0.245, 0.185, 12), ring(0, 0.9, -0.012, 0.25, 0.19, 12)), flat(COLORS.belt))
    on('Hips', hull(ring(0, 0.84, 0.175, 0.05, 0.018, 4, Math.PI / 4), ring(0, 0.9, 0.175, 0.05, 0.018, 4, Math.PI / 4)), flat(COLORS.buckle, 0.4, 0.5))

    // boot tops and soles (the sole under each shoe's own rest outline)
    const bootM = flat(COLORS.boot), soleM = flat(COLORS.sole)
    const shoeBox = { L: new Box3(), R: new Box3() }
    model.traverse((o) => {
      const m = o as SkinnedMesh
      if (!m.isMesh || (m.material as Material) !== mats.Shoes) return
      const rest = m.geometry.attributes.aRest!
      const p = new V3()
      for (let k = 0; k < rest.count; k++) { p.fromBufferAttribute(rest, k); shoeBox[p.x > 0 ? 'L' : 'R'].expandByPoint(p) }
    })
    // the boot top sits round the shin where the trousers turn into leather
    const shin = { L: [] as V3[], R: [] as V3[] }
    model.traverse((o) => {
      const m = o as SkinnedMesh
      if (!m.isMesh || (m.material as Material) !== pants) return
      const rest = m.geometry.attributes.aRest!
      for (let k = 0; k < rest.count; k++) { const p = new V3().fromBufferAttribute(rest, k); if (Math.abs(p.y - 0.3) < 0.04) shin[p.x > 0 ? 'L' : 'R'].push(p) }
    })
    for (const s of ['L', 'R'] as const) {
      const box = shoeBox[s], c = box.getCenter(new V3()), size = box.getSize(new V3())
      const sb = new Box3().setFromPoints(shin[s]), sc = sb.getCenter(new V3()), ss = sb.getSize(new V3())
      on(`LowerLeg${s}`, hull(ring(sc.x, 0.27, sc.z, ss.x * 0.5 + 0.018, ss.z * 0.5 + 0.018, 8), ring(sc.x, 0.335, sc.z, ss.x * 0.5 + 0.024, ss.z * 0.5 + 0.024, 8)), bootM)
      on(`Foot${s}`, hull(ring(c.x, box.min.y - 0.025, c.z, size.x * 0.56, size.z * 0.55, 8), ring(c.x, box.min.y + 0.03, c.z, size.x * 0.57, size.z * 0.56, 8)), soleM)
    }

    // collar flaps and rolled sleeve cuffs, in the shirt's check
    for (const s of [1, -1]) on('Torso', hull(new V3(s * 0.02, 1.43, 0.17), new V3(s * 0.12, 1.5, 0.11), new V3(s * 0.09, 1.52, 0.05), new V3(s * 0.03, 1.47, 0.16), new V3(s * 0.11, 1.48, 0.15)), shirt)
    for (const s of ['L', 'R']) {
      const a = bones[`UpperArm${s}`]!.getWorldPosition(new V3()).applyMatrix4(root.matrixWorld.clone().invert())
      const b = bones[`LowerArm${s}`]!.getWorldPosition(new V3()).applyMatrix4(root.matrixWorld.clone().invert())
      const at = (t: number) => a.clone().lerp(b, t)
      const p0 = at(0.5), p1 = at(0.62)
      on(`UpperArm${s}`, hull(ring(p0.x, p0.y, p0.z, 0.098, 0.098, 8), ring(p1.x, p1.y, p1.z, 0.1, 0.1, 8)), shirt)
    }

    // the axe: a long orange handle and a broad grey head with a bright curved edge
    if (opt.axe !== false) {
      const axe = new Group()
      const handle = flat(COLORS.handle, 0.7), steel = flat(COLORS.steel, 0.45, 0.3), edge = flat(COLORS.edge, 0.3, 0.6)
      axe.add(new Mesh(hull(ring(0, -0.22, 0, 0.034, 0.03, 6), ring(0, 0.62, 0, 0.03, 0.027, 6)), handle))
      axe.add(new Mesh(hull(ring(0, -0.26, 0, 0.04, 0.036, 6), ring(0, -0.21, 0, 0.04, 0.036, 6)), handle))
      const head = new Group()
      head.position.y = 0.58
      axe.add(head)
      head.add(new Mesh(hull(ring(0, -0.08, -0.02, 0.05, 0.06, 4, Math.PI / 4), ring(0, 0.08, -0.02, 0.05, 0.06, 4, Math.PI / 4)), steel))
      const blade = new Outline()
      blade.moveTo(0.03, 0.075)
      blade.lineTo(0.17, 0.07)
      blade.lineTo(0.3, 0.12)
      blade.quadraticCurveTo(0.44, -0.12, 0.31, -0.38)
      blade.lineTo(0.16, -0.24)
      blade.lineTo(0.03, -0.075)
      blade.closePath()
      const bevel = { bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 6 }
      head.add(new Mesh(new ExtrudeGeometry(blade, { depth: 0.04, ...bevel }).translate(0, 0, -0.02).rotateY(-Math.PI / 2), steel))
      const rim = new Outline()
      rim.moveTo(0.3, 0.12)
      rim.quadraticCurveTo(0.44, -0.12, 0.31, -0.38)
      rim.lineTo(0.26, -0.33)
      rim.quadraticCurveTo(0.375, -0.12, 0.26, 0.1)
      rim.closePath()
      head.add(new Mesh(new ExtrudeGeometry(rim, { depth: 0.046, ...bevel }).translate(0, 0, -0.023).rotateY(-Math.PI / 2), edge))
      axe.traverse((o) => { (o as Mesh).castShadow = true })
      // in the right fist, the head down by the boots, the blade forward
      const palm = bones.PalmR!.getWorldPosition(new V3()).applyMatrix4(root.matrixWorld.clone().invert())
      axe.position.set(palm.x - 0.01, palm.y - 0.06, palm.z + 0.04)
      axe.rotation.set(Math.PI - 0.35, 0, 0.12)
      root.add(axe)
      root.updateMatrixWorld(true)
      bones.PalmR!.attach(axe)
    }
    return { root, model, clips }
  }
}
