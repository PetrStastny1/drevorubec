// The hero of Timber Trap after the owner's design: a stocky low-poly lumberjack of soft rounded shapes with short legs,
// a big red beard and a smile, heavy boots, a red-and-black check shirt, a yellow hat and a broad axe. Every limb is its own group, animated in code
// (run, four chops, jump, slide, a fall, standing on the menus). Faces +z, feet at y = 0, about 1.9 m to the hat.
import { Color, OctahedronGeometry, Vector3 as V3, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Shape, SphereGeometry, TorusGeometry, type BufferGeometry, type Material } from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'

export interface Man {
  root: Group
  update(dt: number): void
  run(speed: number): void
  /** A chop; dur: seconds the whole swing takes (the axe lands about 70 % of the way through). */
  swing(dur?: number): void
  /** A jump; air: seconds he will be off the ground, so the clip lasts exactly that long. */
  jump(air?: number): void
  land(): void
  /** The end of a run, played as a comic fall that fits what got him. */
  die(why?: string): void
  /** A short freeze of the swing when the axe bites (the run goes on). */
  bite(): void
  idle(): void
  /** The axe, hidden for the iron log gag. */
  axe: Object3D
  /** Shows the bought gear by its step: 0 basic, 1 Professional (orange), 2 Master Lumberjack (green and gold). */
  dress(gear: { axe: number; helmet: number; boots: number }): void
  /** Puts on a shirt (and its trousers). */
  wear(shirt: string, pants: string): void
  /** Sliding under a branch: lean back low on the planks (eased in and out). */
  slide(on: boolean): void
  /** The helmet took a knock: it flies up and comes back, or is gone when it was the last one. */
  bonk(last: boolean): void
}

/** The shirt: big red-and-black buffalo checks painted in the shader from each part's own coordinates. */
function checkMaterial(color: Color): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uShirt = { value: color }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vChk; varying vec3 vChkN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvChk = position; vChkN = normal;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vChk; varying vec3 vChkN; uniform vec3 uShirt;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an = abs(vChkN);
        float u = an.x > an.z ? vChk.z : vChk.x;
        float bx = step(0.62, fract(u / 0.44 + 0.25));
        float by = step(0.62, fract(vChk.y / 0.44 + 0.1));
        vec3 dark = uShirt * 0.45;
        vec3 black = uShirt * 0.1;
        diffuseColor.rgb = bx * by > 0.5 ? black : (bx + by > 0.5 ? dark : uShirt);`)
  }
  return m
}

const tuneQ = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('carry') : null
/** The carry pose: shoulder x and z, elbow, axe x, y, z (?carry=… overrides it while tuning). */
const CARRY = tuneQ ? tuneQ.split(',').map(Number) : [-0.2, -0.2, -2.3, 2.2, 0, 0]

const mat = (color: string, rough = 0.8, metal = 0) => new MeshStandardMaterial({ color, roughness: rough, metalness: metal })

export function makeHero(): Man {
  const skin = mat('#f0a070')
  const skinDark = mat('#e48a5c')
  const beardM = mat('#a24a1c', 0.95)
  const browM = mat('#6a2f12')
  const eyeM = mat('#241612', 0.4)
  const mouthM = mat('#5a1e0c', 0.6)
  const shirtColor = new Color('#c8231b')
  const shirt = checkMaterial(shirtColor)
  const pants = mat('#26365a', 0.9)
  const belt = mat('#3b2416')
  const buckle = mat('#9a948a', 0.4, 0.5)
  const bootM = mat('#7a4a26', 0.85)
  const soleM = mat('#3a2416', 0.9)
  const hatM = mat('#d6a136', 0.75)
  const handleM = mat('#d08a32', 0.7)
  const steel = mat('#6f757c', 0.35, 0.6)
  const edgeM = mat('#e9edf0', 0.25, 0.6)
  // the two gear sets share shapes and change materials: Professional (orange on dark grey), Master (green, dark wood, gold)
  const accentM = mat('#f07a14', 0.6)
  const shellM = mat('#f07a14', 0.55)
  const trimM = mat('#e0a92a', 0.5, 0.3)
  const cupM = mat('#2c2c30', 0.7)
  const toeM = mat('#3a3a3e', 0.8)
  const cuffM = mat('#3a3a3e', 0.8)

  const part = (parent: Object3D, geo: BufferGeometry, m: Material, x = 0, y = 0, z = 0): Mesh => {
    const mesh = new Mesh(geo, m)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    parent.add(mesh)
    return mesh
  }
  // Every piece is a faceted hull around a few rings of points, drawn in the hero's rest pose in metres (feet at 0, facing +z)
  // and then hung on the joint it moves with: that gives the cut low-poly look of the design, not boxes.
  const ring = (cx: number, cy: number, cz: number, rx: number, rz: number, n = 8, turn = Math.PI / 8): V3[] =>
    Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2; return new V3(cx + Math.cos(a) * rx, cy, cz + Math.sin(a) * rz) })
  const hull = (...pts: (V3 | V3[])[]): BufferGeometry => new ConvexGeometry(pts.flat())
  /** A hull drawn in rest-pose coordinates, hung on a joint whose rest position is `at`. */
  const on = (joint: Object3D, at: V3, geo: BufferGeometry, m: Material): Mesh => part(joint, geo.translate(-at.x, -at.y, -at.z), m)
  const flat = (m: MeshStandardMaterial) => { m.flatShading = true; return m }
  for (const m of [skin, skinDark, beardM, browM, pants, belt, bootM, soleM, hatM, handleM, steel, accentM, shellM, trimM, cupM, toeM, cuffM, shirt]) flat(m)

  const root = new Group()
  const body = new Group()
  root.add(body)
  const HIP = new V3(0, 0.82, 0)
  const hips = new Group()
  hips.position.copy(HIP)
  body.add(hips)

  // legs: short and sturdy, the trousers tucked into massive boots
  const leg = (sd: number) => {
    const hipAt = new V3(sd * 0.13, 0.82, 0), kneeAt = new V3(sd * 0.135, 0.52, 0), ankleAt = new V3(sd * 0.14, 0.21, 0)
    const thigh = new Group()
    thigh.position.copy(hipAt).sub(HIP)
    hips.add(thigh)
    on(thigh, hipAt, hull(ring(sd * 0.13, 0.86, 0, 0.15, 0.17), ring(sd * 0.135, 0.52, 0.005, 0.125, 0.135)), pants)
    const knee = new Group()
    knee.position.copy(kneeAt).sub(hipAt)
    thigh.add(knee)
    on(knee, kneeAt, hull(ring(sd * 0.135, 0.55, 0.005, 0.125, 0.135), ring(sd * 0.14, 0.3, 0, 0.12, 0.13)), pants)
    const boot = new Group()
    boot.position.copy(ankleAt).sub(kneeAt)
    knee.add(boot)
    const bx = sd * 0.15
    // shaft, the foot with a rounded toe, a dark sole, and the folded top
    on(boot, ankleAt, hull(ring(bx, 0.33, -0.01, 0.15, 0.155), ring(bx, 0.11, -0.01, 0.16, 0.17), ring(bx, 0.15, 0.17, 0.13, 0.08, 6), ring(bx, 0.05, 0.08, 0.165, 0.26)), bootM)
    on(boot, ankleAt, hull(ring(bx, 0.055, 0.08, 0.172, 0.27), ring(bx, 0.0, 0.08, 0.17, 0.265)), soleM)
    on(boot, ankleAt, hull(ring(bx, 0.36, -0.01, 0.168, 0.172), ring(bx, 0.29, -0.01, 0.168, 0.172)), bootM)
    // work-boot details for the bought sets: toe cap, chunky tread, laces, a cuff and a pull tab
    const extra = new Group()
    boot.add(extra)
    on(extra, ankleAt, hull(ring(bx, 0.16, 0.2, 0.135, 0.085, 6), ring(bx, 0.055, 0.2, 0.17, 0.14)), toeM)
    for (let i = 0; i < 4; i++) on(extra, ankleAt, hull(ring(bx, -0.005, -0.12 + i * 0.13, 0.17, 0.03, 4, Math.PI / 4), ring(bx, -0.04, -0.12 + i * 0.13, 0.16, 0.025, 4, Math.PI / 4)), soleM)
    for (let i = 0; i < 3; i++) on(extra, ankleAt, hull(ring(bx, 0.2 + i * 0.05, 0.16, 0.07, 0.012, 4, Math.PI / 4), ring(bx, 0.215 + i * 0.05, 0.16, 0.07, 0.012, 4, Math.PI / 4)), trimM)
    on(extra, ankleAt, hull(ring(bx, 0.38, -0.01, 0.172, 0.176), ring(bx, 0.3, -0.01, 0.172, 0.176)), cuffM)
    on(extra, ankleAt, hull(ring(bx, 0.46, -0.17, 0.035, 0.012, 4), ring(bx, 0.36, -0.17, 0.035, 0.012, 4)), trimM)
    extra.visible = false
    return { thigh, knee, boot, extra }
  }
  const legL = leg(1), legR = leg(-1)

  // torso: seat and belt, then the shirt widening from the waist to a big barrel chest and broad shoulders
  const torso = new Group()
  hips.add(torso)
  on(torso, HIP, hull(ring(0, 0.9, 0, 0.27, 0.19), ring(0, 0.72, -0.01, 0.255, 0.18)), pants)
  on(torso, HIP, hull(ring(0, 0.895, 0, 0.278, 0.198, 10), ring(0, 0.825, 0, 0.278, 0.198, 10)), belt)
  on(torso, HIP, hull(ring(0, 0.88, 0.2, 0.065, 0.012, 4, Math.PI / 4), ring(0, 0.84, 0.2, 0.065, 0.012, 4, Math.PI / 4)), buckle)
  on(torso, HIP, hull(ring(0, 0.89, 0, 0.262, 0.186), ring(0, 1.08, 0.005, 0.32, 0.21), ring(0, 1.27, 0.01, 0.38, 0.235), ring(0, 1.38, 0, 0.33, 0.21), ring(0, 1.44, 0, 0.2, 0.15)), shirt)
  // open collar: a V of skin, two collar flaps
  on(torso, HIP, hull(new V3(-0.075, 1.4, 0.17), new V3(0.075, 1.4, 0.17), new V3(0, 1.27, 0.215), new V3(-0.06, 1.38, 0.2), new V3(0.06, 1.38, 0.2)), skin)
  for (const sd of [-1, 1]) on(torso, HIP, hull(new V3(sd * 0.02, 1.27, 0.225), new V3(sd * 0.09, 1.41, 0.185), new V3(sd * 0.17, 1.4, 0.12), new V3(sd * 0.15, 1.33, 0.2), new V3(sd * 0.09, 1.36, 0.215)), shirt)

  // head: a broad block with a big beard from ear to ear, brows, a triangle nose and a smile
  const NECK = new V3(0, 1.38, 0)
  const head = new Group()
  head.position.copy(NECK).sub(HIP)
  head.scale.setScalar(1.1)
  torso.add(head)
  on(head, NECK, hull(ring(0, 1.36, 0, 0.1, 0.1, 6)), skin)
  on(head, NECK, hull(ring(0, 1.44, 0, 0.165, 0.165), ring(0, 1.62, 0, 0.205, 0.2), ring(0, 1.79, -0.005, 0.18, 0.18)), skin)
  for (const sd of [-1, 1]) on(head, NECK, hull(ring(sd * 0.205, 1.62, -0.01, 0.03, 0.05, 6), ring(sd * 0.215, 1.56, -0.01, 0.025, 0.04, 6)), skinDark)
  on(head, NECK, hull(
    new V3(-0.215, 1.62, -0.03), new V3(0.215, 1.62, -0.03), new V3(-0.218, 1.6, 0.11), new V3(0.218, 1.6, 0.11),
    new V3(-0.21, 1.47, 0.19), new V3(0.21, 1.47, 0.19), new V3(-0.17, 1.36, 0.2), new V3(0.17, 1.36, 0.2), new V3(-0.09, 1.29, 0.19), new V3(0.09, 1.29, 0.19),
    new V3(0, 1.26, 0.17), new V3(-0.18, 1.33, 0.04), new V3(0.18, 1.33, 0.04), new V3(-0.21, 1.45, -0.06), new V3(0.21, 1.45, -0.06), new V3(0, 1.45, 0.26), new V3(0, 1.34, 0.24),
  ), beardM)
  // the face above the beard: a lighter cheek band so the eyes and smile sit in skin
  on(head, NECK, hull(new V3(-0.16, 1.66, 0.19), new V3(0.16, 1.66, 0.19), new V3(-0.15, 1.57, 0.205), new V3(0.15, 1.57, 0.205), new V3(-0.12, 1.66, 0.17), new V3(0.12, 1.57, 0.18)), skin)
  for (const sd of [-1, 1]) on(head, NECK, hull(new V3(0, 1.555, 0.252), new V3(sd * 0.13, 1.545, 0.215), new V3(sd * 0.12, 1.515, 0.225), new V3(0, 1.525, 0.258), new V3(sd * 0.05, 1.56, 0.24)), beardM)
  const smile = part(head, new TorusGeometry(0.065, 0.016, 5, 10, Math.PI), mouthM, 0, 1.49 - NECK.y, 0.245)
  smile.rotation.z = Math.PI
  on(head, NECK, hull(new V3(0, 1.67, 0.205), new V3(-0.045, 1.565, 0.22), new V3(0.045, 1.565, 0.22), new V3(0, 1.555, 0.285)), skinDark)
  for (const sd of [-1, 1]) {
    part(head, new SphereGeometry(0.027, 8, 6), eyeM, sd * 0.078, 1.645 - NECK.y, 0.198)
    on(head, NECK, hull(new V3(sd * 0.03, 1.69, 0.205), new V3(sd * 0.14, 1.705, 0.19), new V3(sd * 0.14, 1.735, 0.185), new V3(sd * 0.04, 1.72, 0.205), new V3(sd * 0.09, 1.71, 0.22)), browM)
  }
  // hair at the back under the hat
  on(head, NECK, hull(ring(0, 1.72, -0.06, 0.2, 0.15), ring(0, 1.55, -0.1, 0.16, 0.1)), beardM)

  // cartoon stars that circle his head after a knock
  const stars = new Group()
  stars.position.y = 1.98 - NECK.y
  head.add(stars)
  const starM = new MeshStandardMaterial({ color: '#ffd84a', emissive: '#7a5a00', roughness: 0.5 })
  for (let i = 0; i < 3; i++) {
    const st = new Mesh(new OctahedronGeometry(0.07, 0), starM)
    const a = (i / 3) * Math.PI * 2
    st.position.set(Math.cos(a) * 0.3, Math.sin(a * 2) * 0.03, Math.sin(a) * 0.3)
    stars.add(st)
  }
  stars.visible = false

  // the mustard hat: a wide eight-sided brim, a tapered crown with a ridge on top
  const HAT = new V3(0, 1.72, 0)
  const hatSlot = new Group()
  hatSlot.position.copy(HAT).sub(NECK)
  head.add(hatSlot)
  const hat = new Group()
  hatSlot.add(hat)
  on(hat, HAT, hull(ring(0, 1.735, 0.01, 0.36, 0.39, 8, Math.PI / 8), ring(0, 1.7, 0.01, 0.35, 0.38, 8, Math.PI / 8), ring(0, 1.76, 0.01, 0.2, 0.22)), hatM)
  on(hat, HAT, hull(ring(0, 1.74, 0, 0.22, 0.24), ring(0, 1.9, 0, 0.175, 0.195), new V3(0, 1.99, 0.13), new V3(0, 1.99, -0.14), new V3(-0.06, 1.97, 0), new V3(0.06, 1.97, 0)), hatM)
  on(hat, HAT, hull(new V3(-0.04, 2.0, 0.12), new V3(0.04, 2.0, 0.12), new V3(-0.04, 2.0, -0.13), new V3(0.04, 2.0, -0.13), new V3(0, 1.93, 0.2), new V3(0, 1.93, -0.21)), hatM)

  // the forestry helmet of the bought sets: a rounded shell, a short brim, a ridge, ear defenders on arms
  const helmet = new Group()
  hatSlot.add(helmet)
  on(helmet, HAT, hull(ring(0, 1.69, 0.01, 0.255, 0.28, 10), ring(0, 1.84, 0, 0.22, 0.24, 10), ring(0, 1.93, 0, 0.12, 0.14, 8)), shellM)
  on(helmet, HAT, hull(ring(0, 1.695, 0.03, 0.285, 0.31, 10), ring(0, 1.67, 0.03, 0.285, 0.31, 10)), trimM)
  on(helmet, HAT, hull(new V3(-0.035, 1.955, 0.16), new V3(0.035, 1.955, 0.16), new V3(-0.035, 1.955, -0.18), new V3(0.035, 1.955, -0.18), new V3(0, 1.87, 0.25), new V3(0, 1.87, -0.27)), trimM)
  for (const sd of [-1, 1]) {
    on(helmet, HAT, hull(ring(sd * 0.245, 1.7, 0, 0.018, 0.03, 4), ring(sd * 0.245, 1.55, 0, 0.018, 0.03, 4)), cupM)
    on(helmet, HAT, hull(ring(sd * 0.255, 1.53, 0, 0.04, 0.085, 8), ring(sd * 0.3, 1.53, 0, 0.04, 0.085, 8)), shellM)
  }
  helmet.visible = false

  // arms: big shoulders in rolled sleeves, thick forearms, square fists; the right hand holds the axe
  const arm = (sd: number) => {
    const shAt = new V3(sd * 0.42, 1.32, 0), elAt = new V3(sd * 0.46, 1.04, 0), wrAt = new V3(sd * 0.48, 0.74, 0.01)
    const shoulder = new Group()
    shoulder.position.copy(shAt).sub(HIP)
    torso.add(shoulder)
    on(shoulder, shAt, hull(ring(sd * 0.37, 1.43, 0, 0.09, 0.12), ring(sd * 0.43, 1.37, 0, 0.14, 0.155), ring(sd * 0.452, 1.29, 0, 0.165, 0.168), ring(sd * 0.456, 1.21, 0, 0.158, 0.158)), shirt)
    on(shoulder, shAt, hull(ring(sd * 0.457, 1.24, 0, 0.17, 0.17), ring(sd * 0.458, 1.18, 0, 0.17, 0.17)), shirt)
    // big bare upper arm under the rolled sleeve
    on(shoulder, shAt, hull(ring(sd * 0.458, 1.2, 0, 0.14, 0.14, 7), ring(sd * 0.462, 1.05, 0, 0.125, 0.125, 7)), skin)
    const elbow = new Group()
    elbow.position.copy(elAt).sub(shAt)
    shoulder.add(elbow)
    on(elbow, elAt, hull(ring(sd * 0.462, 1.06, 0, 0.12, 0.12, 7), ring(sd * 0.47, 0.92, 0.005, 0.145, 0.14, 7), ring(sd * 0.48, 0.76, 0.01, 0.105, 0.1, 7)), skin)
    const hand = new Group()
    hand.position.copy(wrAt).sub(elAt)
    elbow.add(hand)
    on(hand, wrAt, hull(ring(sd * 0.48, 0.76, 0.01, 0.11, 0.11, 6), ring(sd * 0.485, 0.62, 0.015, 0.125, 0.125, 6), ring(sd * 0.48, 0.56, 0.02, 0.095, 0.1, 6)), skin)
    on(hand, wrAt, hull(ring(sd * 0.425, 0.7, 0.09, 0.04, 0.04, 5), ring(sd * 0.435, 0.62, 0.11, 0.035, 0.035, 5)), skin)
    return { shoulder, elbow, hand }
  }
  const armL = arm(1), armR = arm(-1)

  // the axe: a long light handle and a wide, flared blade with a curved bright edge; its group sits in the right fist
  const axe = new Group()
  axe.position.set(0, -0.09, 0.01)
  armR.hand.add(axe)
  const handle = part(axe, hull(ring(0, -0.12, 0, 0.038, 0.038, 6), ring(0, 0.8, 0, 0.033, 0.033, 6)), handleM)
  part(axe, hull(ring(0, -0.15, 0, 0.046, 0.046, 6), ring(0, -0.09, 0, 0.046, 0.046, 6)), handleM)
  const axeExtra = new Group()
  axe.add(axeExtra)
  for (let i = 0; i < 3; i++) part(axeExtra, hull(ring(0, -0.085 + i * 0.09, 0, 0.047, 0.047, 6), ring(0, -0.035 + i * 0.09, 0, 0.047, 0.047, 6)), accentM)
  part(axeExtra, hull(ring(0, 0.57, 0, 0.05, 0.05, 6), ring(0, 0.63, 0, 0.05, 0.05, 6)), accentM)
  const axeHead = new Group()
  axeHead.position.y = 0.7
  axe.add(axeHead)
  part(axeHead, hull(ring(0, -0.09, -0.01, 0.055, 0.06, 4, Math.PI / 4), ring(0, 0.09, -0.01, 0.055, 0.06, 4, Math.PI / 4)), steel)
  const blade = new Shape()
  blade.moveTo(0.04, 0.07)
  blade.lineTo(0.16, 0.06)
  blade.lineTo(0.3, 0.1)
  blade.quadraticCurveTo(0.42, -0.1, 0.3, -0.34)
  blade.lineTo(0.16, -0.22)
  blade.lineTo(0.04, -0.07)
  blade.closePath()
  const bevel = { bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 6 }
  part(axeHead, new ExtrudeGeometry(blade, { depth: 0.04, ...bevel }).translate(0, 0, -0.02).rotateY(-Math.PI / 2), steel)
  const rim = new Shape()
  rim.moveTo(0.3, 0.1)
  rim.quadraticCurveTo(0.42, -0.1, 0.3, -0.34)
  rim.lineTo(0.255, -0.3)
  rim.quadraticCurveTo(0.36, -0.1, 0.262, 0.085)
  rim.closePath()
  part(axeHead, new ExtrudeGeometry(rim, { depth: 0.046, ...bevel }).translate(0, 0, -0.023).rotateY(-Math.PI / 2), edgeM)
  const cheek = part(axeHead, hull(ring(0, 0.06, 0.07, 0.06, 0.025, 4, Math.PI / 4), ring(0, -0.02, 0.07, 0.06, 0.025, 4, Math.PI / 4)), accentM)

  // ---------- poses ----------
  let phase = 0, runSpeed = 7
  let mode: 'run' | 'jump' | 'die' | 'idle' = 'run'
  let swingT = -1
  const SWING = 0.38
  type Chop = 'slash' | 'overhead' | 'jab' | 'spin'
  const ORDER: Chop[] = ['slash', 'overhead', 'jab', 'slash', 'jab', 'overhead', 'spin']
  let chopN = 0, chop: Chop = 'slash'
  let dieKind: 'fall' | 'squash' | 'bees' | 'stun' | 'trip' = 'trip'
  let biteT = 0
  let dieT = 0, slideOn = false, slideK = 0, time = 0
  let bonkT = -1, bonkLast = false, helmetStep = 0
  const ease = (k: number) => k * k * (3 - 2 * k)
  const lerp = (a: number, b: number, k: number) => a + (b - a) * k
  /** Three keys over the swing: wind up, strike, follow through, eased in between. */
  const key3 = (k: number, a: number, b: number, c: number) => (k < 0.45 ? lerp(a, b, ease(k / 0.45)) : lerp(b, c, ease((k - 0.45) / 0.55)))

  function pose(dt: number): void {
    time += dt
    // reset to a neutral stance, then add the motion
    body.position.set(0, 0, 0)
    body.rotation.set(0, 0, 0)
    torso.rotation.set(0, 0, 0)
    head.rotation.set(0, 0, 0)
    for (const l of [legL, legR]) { l.thigh.rotation.set(0, 0, 0); l.knee.rotation.set(0, 0, 0); l.boot.rotation.set(0, 0, 0) }
    for (const a of [armL, armR]) { a.shoulder.rotation.set(0, 0, 0); a.elbow.rotation.set(0, 0, 0); a.hand.rotation.set(0, 0, 0) }

    if (mode === 'die') {
      dieT += dt
      const k = ease(Math.min(1, dieT / 0.55))
      const w = Math.sin(dieT * 26)
      stars.visible = false
      if (dieKind === 'fall') {
        // over the edge: a moment of windmilling arms and kicking legs, eyes wide
        armL.shoulder.rotation.set(-2.6 + w * 0.7, 0, 0.5)
        armR.shoulder.rotation.set(-2.6 - w * 0.7, 0, -0.5)
        legL.thigh.rotation.x = -0.6 + w * 0.6
        legR.thigh.rotation.x = -0.6 - w * 0.6
        legL.knee.rotation.x = legR.knee.rotation.x = 0.9
        body.rotation.x = -0.3 * k
        head.rotation.x = -0.3
      } else if (dieKind === 'squash') {
        // flattened by the tree, then a wobble; stars go round
        const sq = Math.min(1, dieT / 0.12)
        body.scale.set(1 + 0.45 * sq, 1 - 0.72 * sq + Math.sin(dieT * 18) * 0.04 * sq, 1 + 0.45 * sq)
        stars.visible = dieT > 0.3
      } else if (dieKind === 'bees') {
        // swatting at the swarm with both hands, hopping, then toppling over
        armL.shoulder.rotation.set(-2.8 + w * 0.9, 0, 0.6)
        armR.shoulder.rotation.set(-2.8 - w * 0.9, 0, -0.6)
        armL.elbow.rotation.x = armR.elbow.rotation.x = -1.2
        body.position.y = Math.abs(Math.sin(dieT * 14)) * 0.15 * (1 - k)
        body.rotation.z = 1.3 * ease(Math.max(0, Math.min(1, (dieT - 0.5) / 0.4)))
      } else if (dieKind === 'stun') {
        // the axe bounced back: he shakes like a bell, then sits down with stars
        body.rotation.z = Math.sin(dieT * 40) * 0.12 * Math.max(0, 1 - dieT * 1.5)
        const sit = ease(Math.max(0, Math.min(1, (dieT - 0.45) / 0.3)))
        body.position.y = -0.42 * sit
        for (const l of [legL, legR]) { l.thigh.rotation.x = -1.4 * sit; l.knee.rotation.x = 0.3 * sit }
        armL.shoulder.rotation.z = 0.5; armR.shoulder.rotation.z = -0.5
        stars.visible = dieT > 0.5
      } else {
        // tripped: a flying faceplant, arms out, legs up, stars round his head
        body.rotation.x = 1.5 * k
        body.position.set(0, 0.25 * k, 0.6 * k)
        armL.shoulder.rotation.set(-2.6 * k, 0, 0.5 * k)
        armR.shoulder.rotation.set(-2.6 * k, 0, -0.5 * k)
        legL.thigh.rotation.x = 0.7 * k
        legR.thigh.rotation.x = 0.4 * k
        legL.knee.rotation.x = legR.knee.rotation.x = 1.2 * k
        stars.visible = dieT > 0.45
      }
      if (stars.visible) stars.rotation.y += dt * 5
      return
    }
    body.scale.set(1, 1, 1)
    stars.visible = false
    if (mode === 'idle') {
      // standing, the axe hanging from the right hand, breathing
      const b = Math.sin(time * 2.2)
      torso.position.y = 0.006 * b
      torso.scale.set(1 + 0.008 * b, 1, 1 + 0.008 * b)
      armL.shoulder.rotation.z = 0.12
      armL.elbow.rotation.x = -0.15
      armR.shoulder.rotation.z = -0.15
      armR.shoulder.rotation.x = -0.15
      armR.elbow.rotation.x = -0.35
      axe.rotation.set(0.25, 0, Math.PI)
      head.rotation.y = Math.sin(time * 0.6) * 0.15
      return
    }
    torso.position.y = 0
    torso.scale.set(1, 1, 1)

    if (mode === 'jump') {
      legL.thigh.rotation.x = -1.0; legL.knee.rotation.x = 1.3
      legR.thigh.rotation.x = -0.5; legR.knee.rotation.x = 1.0
      armL.shoulder.rotation.set(-2.2, 0, 0.3)
      torso.rotation.x = 0.15
    } else {
      // the run: legs and the free arm swing, the body bobs and leans in
      phase += dt * runSpeed * 1.55
      const s = Math.sin(phase)
      legL.thigh.rotation.x = -s * 0.85
      legR.thigh.rotation.x = s * 0.85
      legL.knee.rotation.x = Math.max(0, Math.sin(phase + 1.4)) * 1.35 + 0.1
      legR.knee.rotation.x = Math.max(0, Math.sin(phase + 1.4 + Math.PI)) * 1.35 + 0.1
      legL.boot.rotation.x = -legL.thigh.rotation.x * 0.3
      legR.boot.rotation.x = -legR.thigh.rotation.x * 0.3
      armL.shoulder.rotation.x = s * 0.75
      armL.elbow.rotation.x = -0.9
      body.position.y = Math.abs(Math.cos(phase)) * 0.07
      torso.rotation.x = 0.16
      torso.rotation.y = s * 0.08
    }

    if (swingT >= 0) {
      const k = Math.min(1, swingT / SWING)
      axe.rotation.set(Math.PI / 2, 0, 0)
      if (chop === 'slash') {
        // high over the right shoulder, diagonally down across the body
        armR.shoulder.rotation.set(key3(k, -0.6, -2.7, -0.7), 0, key3(k, -0.3, -0.5, 0.6))
        armR.elbow.rotation.x = key3(k, -1.4, -1.1, -0.2)
        torso.rotation.y = key3(k, 0, 0.45, -0.5)
      } else if (chop === 'overhead') {
        // both hands high above the head, then straight down in front, bending over
        armR.shoulder.rotation.set(key3(k, -0.8, -3.0, -0.9), 0, 0)
        armR.elbow.rotation.x = key3(k, -1.2, -0.5, -0.1)
        armL.shoulder.rotation.set(key3(k, 0, -2.8, -0.9), 0, -0.25)
        torso.rotation.x = key3(k, 0.16, -0.25, 0.6)
      } else if (chop === 'jab') {
        // a short, quick chop straight ahead
        armR.shoulder.rotation.set(key3(k, -0.8, -1.9, -1.2), 0, 0)
        armR.elbow.rotation.x = key3(k, -1.8, -1.6, -0.1)
        torso.rotation.y = key3(k, 0, -0.3, 0.2)
      } else {
        // the spin: a full turn with the axe held out flat
        body.rotation.y = ease(k) * Math.PI * 2
        armR.shoulder.rotation.set(-1.5, 0, key3(k, 0, -0.6, 0))
        armR.elbow.rotation.x = -0.1
      }
    } else {
      // carried over the right shoulder, edge forward
      armR.shoulder.rotation.set(CARRY[0]!, 0, CARRY[1]!)
      armR.elbow.rotation.x = CARRY[2]!
      axe.rotation.set(CARRY[3]!, CARRY[4]!, CARRY[5]!)
    }

    // slide: lean right back low on the planks, legs out in front
    slideK += Math.max(-dt * 8, Math.min(dt * 10, (slideOn ? 1 : 0) - slideK))
    if (slideK > 0.001) {
      body.rotation.x = lerp(body.rotation.x, -1.1, slideK)
      body.position.y = lerp(body.position.y, 0.3, slideK)
      for (const l of [legL, legR]) { l.thigh.rotation.x = lerp(l.thigh.rotation.x, -0.25, slideK); l.knee.rotation.x = lerp(l.knee.rotation.x, 0.15, slideK) }
      armL.shoulder.rotation.x = lerp(armL.shoulder.rotation.x, -2.4, slideK)
    }
  }

  const hatHome = hat.position.clone()
  return {
    root,
    axe,
    update(dt) {
      // the axe bites: hold the swing still for a moment, which makes the chop feel solid
      if (biteT > 0) { biteT -= dt; dt = 0 }
      if (swingT >= 0) { swingT += dt; if (swingT > SWING) swingT = -1 }
      pose(dt)
      if (bonkT >= 0) {
        bonkT += dt
        const k = bonkT
        const worn = helmetStep > 0 ? helmet : hat
        worn.position.set(hatHome.x, hatHome.y + k * 3.2 - k * k * 6, hatHome.z - k * 0.8)
        worn.rotation.set(-k * 9, 0, k * 4)
        if (bonkT > 0.6) {
          bonkT = -1
          worn.position.copy(hatHome)
          worn.rotation.set(0, 0, 0)
          if (bonkLast && helmetStep > 0) { helmet.visible = false; hat.visible = true }
        }
      }
    },
    run(speed) { runSpeed = speed },
    swing() { chop = ORDER[chopN++ % ORDER.length]!; swingT = 0 },
    jump() { if (mode !== 'die') mode = 'jump' },
    land() { mode = 'run'; dieT = 0 },
    die(why) {
      mode = 'die'; dieT = 0; swingT = -1
      dieKind = why === 'gap' || why === 'rot' ? 'fall' : why === 'tree' ? 'squash' : why === 'bees' || why === 'hive' ? 'bees' : why === 'iron' ? 'stun' : 'trip'
    },
    bite() { biteT = 0.07 },
    idle() { mode = 'idle'; swingT = -1 },
    dress(g) {
      bonkT = -1
      for (const h of [hat, helmet]) { h.position.copy(hatHome); h.rotation.set(0, 0, 0) }
      helmetStep = g.helmet
      // helmet: the yellow hat, then the orange forestry helmet, then dark green with gold trim
      hat.visible = g.helmet === 0
      helmet.visible = g.helmet > 0
      shellM.color.set(g.helmet === 2 ? '#3f6b34' : '#f07a14')
      trimM.color.set(g.helmet === 2 || g.boots === 2 ? '#e0a92a' : '#f07a14')
      cupM.color.set('#2c2c30')
      // axe: the broad axe; a composite handle with orange grip and a wider edge; forged, dark wood and gold
      axeExtra.visible = cheek.visible = g.axe > 0
      handleM.color.set(['#d08a32', '#3a3a3e', '#6e3b1e'][g.axe]!)
      accentM.color.set(g.axe === 2 ? '#e0a92a' : '#f07a14')
      steel.color.set(['#6f757c', '#55595f', '#44474c'][g.axe]!)
      axeHead.scale.set(1 + 0.12 * g.axe, 1 + 0.1 * g.axe, 1 + 0.16 * g.axe)
      handle.scale.set(1 + 0.15 * g.axe, 1, 1 + 0.15 * g.axe)
      // boots: plain brown; brown with a grey toe cap and orange laces; green with brown caps and gold laces
      for (const l of [legL, legR]) l.extra.visible = g.boots > 0
      bootM.color.set(['#7a4a26', '#7a4a26', '#3f6b34'][g.boots]!)
      toeM.color.set(g.boots === 2 ? '#6e3b1e' : '#3a3a3e')
      cuffM.color.set(g.boots === 2 ? '#5a3418' : '#3a3a3e')
    },
    wear(shirtC, pantsC) {
      shirtColor.set(shirtC)
      pants.color.set(pantsC)
    },
    slide(on) { slideOn = on },
    bonk(last) { bonkT = 0; bonkLast = last },
  }
}

/** The same factory shape the glTF man had, so the world can swap one for the other. */
export async function loadHero(): Promise<() => Man> {
  return () => makeHero()
}

