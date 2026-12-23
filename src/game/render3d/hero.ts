// The hero of Timber Trap after the owner's design: a stocky low-poly lumberjack of soft rounded shapes with short legs,
// a big red beard and a smile, heavy boots, a red-and-black check shirt, a yellow hat and a broad axe. Every limb is its own group, animated in code
// (run, four chops, jump, slide, a fall, standing on the menus). Faces +z, feet at y = 0, about 1.9 m to the hat.
import { Color, CylinderGeometry, OctahedronGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, Object3D, Shape, SphereGeometry, TorusGeometry, Vector2, type BufferGeometry, type Material } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export interface Man {
  root: Group
  update(dt: number): void
  run(speed: number): void
  swing(): void
  jump(): void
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

/** Soft rounded block, optionally narrower at the top or bottom (top/bottom scale x and z), centred on its middle. */
function soft(w: number, h: number, d: number, r: number, top = 1, bottom = 1, topD = top, bottomD = bottom): BufferGeometry {
  const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2) - 0.001)
  if (top !== 1 || bottom !== 1 || topD !== 1 || bottomD !== 1) {
    const p = g.attributes.position!
    for (let i = 0; i < p.count; i++) {
      const k = (p.getY(i) + h / 2) / h
      p.setX(i, p.getX(i) * (bottom + (top - bottom) * k))
      p.setZ(i, p.getZ(i) * (bottomD + (topD - bottomD) * k))
    }
    g.computeVertexNormals()
  }
  return g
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
        float bx = step(0.5, fract(u / 0.36 + 0.25));
        float by = step(0.5, fract(vChk.y / 0.36 + 0.1));
        vec3 dark = uShirt * 0.38;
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
  const skin = mat('#f2a679')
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
  const hatM = mat('#f0bd3c', 0.7)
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

  const root = new Group()
  const body = new Group()
  root.add(body)
  const hips = new Group()
  hips.position.y = 0.8
  body.add(hips)

  // legs: short and sturdy, the trousers tucked into massive boots
  const leg = (side: number) => {
    const thigh = new Group()
    thigh.position.set(side * 0.15, 0, 0)
    hips.add(thigh)
    part(thigh, soft(0.25, 0.34, 0.27, 0.08, 0.95, 0.88), pants, 0, -0.15, 0)
    const knee = new Group()
    knee.position.y = -0.3
    thigh.add(knee)
    part(knee, soft(0.22, 0.26, 0.24, 0.07, 1, 0.92), pants, 0, -0.11, 0)
    const boot = new Group()
    boot.position.y = -0.24
    knee.add(boot)
    part(boot, soft(0.27, 0.24, 0.28, 0.06, 1.0, 1.05), bootM, 0, -0.06, -0.01)
    part(boot, soft(0.29, 0.07, 0.3, 0.03), bootM, 0, 0.07, -0.01)
    part(boot, soft(0.28, 0.15, 0.24, 0.07, 0.85, 1), bootM, 0, -0.15, 0.15)
    part(boot, soft(0.31, 0.06, 0.5, 0.025), soleM, 0, -0.245, 0.06)
    // work-boot details for the bought sets: toe cap, chunky tread, laces, a cuff and a pull tab
    const extra = new Group()
    boot.add(extra)
    part(extra, soft(0.29, 0.12, 0.15, 0.06, 0.85, 1), toeM, 0, -0.17, 0.22)
    for (let i = 0; i < 4; i++) part(extra, soft(0.32, 0.045, 0.06, 0.015), soleM, 0, -0.285, -0.14 + i * 0.13)
    for (let i = 0; i < 3; i++) part(extra, soft(0.15, 0.025, 0.03, 0.01), trimM, 0, -0.12 + i * 0.05, 0.145)
    part(extra, soft(0.31, 0.08, 0.31, 0.03), cuffM, 0, 0.08, -0.01)
    part(extra, soft(0.06, 0.09, 0.03, 0.012), trimM, 0, 0.15, -0.15)
    extra.visible = false
    return { thigh, knee, boot, extra }
  }
  const legL = leg(1), legR = leg(-1)

  // torso: a belly that tapers in to the belt, a broad chest, the belt and its buckle
  const torso = new Group()
  hips.add(torso)
  part(torso, soft(0.6, 0.14, 0.4, 0.06), pants, 0, -0.01, 0)
  part(torso, soft(0.63, 0.09, 0.43, 0.035), belt, 0, 0.08, 0)
  part(torso, soft(0.13, 0.09, 0.04, 0.015), buckle, 0, 0.08, 0.215)
  part(torso, soft(0.78, 0.56, 0.46, 0.13, 1.08, 0.8, 1.0, 0.86), shirt, 0, 0.38, 0)
  // the open collar: a V of skin with the collar flaps either side
  part(torso, soft(0.16, 0.14, 0.04, 0.03, 1.4, 0.3), skin, 0, 0.6, 0.222)
  for (const sd of [-1, 1]) {
    const flap = part(torso, soft(0.15, 0.06, 0.12, 0.02, 0.7, 1), shirt, sd * 0.1, 0.68, 0.17)
    flap.rotation.set(0.5, 0, sd * 0.5)
  }

  // head: round-cornered, a full beard from ear to ear, brows, a big nose and a smile
  const head = new Group()
  head.position.y = 0.68
  torso.add(head)
  part(head, soft(0.18, 0.1, 0.18, 0.05), skin, 0, 0.03, 0)
  part(head, soft(0.44, 0.44, 0.42, 0.14), skin, 0, 0.27, 0)
  for (const sd of [-1, 1]) part(head, soft(0.06, 0.11, 0.08, 0.03), skinDark, sd * 0.225, 0.27, -0.01)
  // beard: jaw, chin and the sides up to the ears
  part(head, soft(0.48, 0.24, 0.24, 0.1, 1, 0.75), beardM, 0, 0.09, 0.12)
  part(head, soft(0.34, 0.14, 0.18, 0.07, 1, 0.6), beardM, 0, -0.05, 0.17)
  for (const sd of [-1, 1]) part(head, soft(0.09, 0.2, 0.3, 0.04), beardM, sd * 0.205, 0.2, 0.04)
  // moustache over a smile
  for (const sd of [-1, 1]) part(head, soft(0.14, 0.06, 0.07, 0.03), beardM, sd * 0.06, 0.19, 0.235).rotation.z = sd * -0.25
  const smile = part(head, new TorusGeometry(0.06, 0.014, 5, 10, Math.PI), mouthM, 0, 0.15, 0.245)
  smile.rotation.z = Math.PI
  part(head, soft(0.1, 0.11, 0.1, 0.04, 0.7, 1), skinDark, 0, 0.265, 0.235)
  for (const sd of [-1, 1]) {
    part(head, new SphereGeometry(0.031, 8, 6), eyeM, sd * 0.095, 0.335, 0.205)
    part(head, soft(0.12, 0.045, 0.05, 0.02), browM, sd * 0.1, 0.405, 0.205).rotation.z = -sd * 0.14
  }
  // hair at the back under the hat
  part(head, soft(0.45, 0.2, 0.14, 0.06), beardM, 0, 0.3, -0.16)

  // cartoon stars that circle his head after a knock
  const stars = new Group()
  stars.position.y = 0.72
  head.add(stars)
  const starM = new MeshStandardMaterial({ color: '#ffd84a', emissive: '#7a5a00', roughness: 0.5 })
  for (let i = 0; i < 3; i++) {
    const st = new Mesh(new OctahedronGeometry(0.07, 0), starM)
    const a = (i / 3) * Math.PI * 2
    st.position.set(Math.cos(a) * 0.3, Math.sin(a * 2) * 0.03, Math.sin(a) * 0.3)
    stars.add(st)
  }
  stars.visible = false

  // the yellow hat: a brim that turns up a little and a pinched crown
  const hatSlot = new Group()
  hatSlot.position.y = 0.44
  head.add(hatSlot)
  const hat = new Group()
  hatSlot.add(hat)
  const brim = part(hat, new LatheGeometry([new Vector2(0, 0.005), new Vector2(0.2, 0.0), new Vector2(0.31, 0.015), new Vector2(0.36, 0.05), new Vector2(0.355, 0.07), new Vector2(0.3, 0.04), new Vector2(0.2, 0.03), new Vector2(0, 0.03)], 9), hatM)
  brim.scale.set(1, 1, 1.08)
  const crown = part(hat, new LatheGeometry([new Vector2(0, 0.23), new Vector2(0.08, 0.235), new Vector2(0.17, 0.2), new Vector2(0.21, 0.1), new Vector2(0.22, 0.02)], 8), hatM)
  crown.scale.set(1, 1, 1.1)
  part(hat, soft(0.07, 0.05, 0.3, 0.025), hatM, 0, 0.235, 0)

  // the forestry helmet of the bought sets: a rounded shell, a short brim, a ridge, ear defenders on arms
  const helmet = new Group()
  hatSlot.add(helmet)
  const shell = part(helmet, new SphereGeometry(0.255, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2), shellM, 0, -0.02, 0)
  shell.scale.set(1, 0.95, 1.08)
  part(helmet, new CylinderGeometry(0.28, 0.29, 0.035, 14), trimM, 0, -0.03, 0.02)
  part(helmet, soft(0.08, 0.07, 0.44, 0.03), trimM, 0, 0.21, 0)
  for (const sd of [-1, 1]) {
    part(helmet, soft(0.035, 0.2, 0.05, 0.015), cupM, sd * 0.255, -0.13, 0)
    part(helmet, soft(0.08, 0.17, 0.15, 0.06), shellM, sd * 0.27, -0.24, 0)
    part(helmet, soft(0.04, 0.15, 0.13, 0.05), cupM, sd * 0.235, -0.24, 0)
  }
  helmet.visible = false

  // arms: big shoulders in rolled sleeves, thick forearms, fists; the right hand holds the axe
  const arm = (side: number) => {
    const shoulder = new Group()
    shoulder.position.set(side * 0.49, 0.58, 0)
    torso.add(shoulder)
    part(shoulder, soft(0.3, 0.3, 0.29, 0.11, 1, 0.92), shirt, 0, -0.08, 0)
    part(shoulder, soft(0.31, 0.08, 0.3, 0.035), shirt, 0, -0.24, 0)
    const elbow = new Group()
    elbow.position.y = -0.26
    shoulder.add(elbow)
    part(elbow, soft(0.23, 0.28, 0.23, 0.09, 1.0, 0.82), skin, 0, -0.11, 0)
    const hand = new Group()
    hand.position.y = -0.27
    elbow.add(hand)
    part(hand, soft(0.22, 0.19, 0.22, 0.08), skin, 0, -0.04, 0)
    part(hand, soft(0.06, 0.09, 0.07, 0.03), skin, -side * 0.09, -0.0, 0.06)
    return { shoulder, elbow, hand }
  }
  const armL = arm(1), armR = arm(-1)

  // the axe: a long light handle and a wide, flared blade with a curved bright edge; its group sits in the right fist
  const axe = new Group()
  armR.hand.add(axe)
  const handle = part(axe, soft(0.07, 0.92, 0.07, 0.03), handleM, 0, 0.33, 0)
  part(axe, soft(0.085, 0.07, 0.085, 0.03), handleM, 0, -0.11, 0)
  const axeExtra = new Group()
  axe.add(axeExtra)
  for (let i = 0; i < 3; i++) part(axeExtra, soft(0.09, 0.07, 0.09, 0.03), accentM, 0, -0.06 + i * 0.09, 0)
  part(axeExtra, soft(0.095, 0.08, 0.095, 0.03), accentM, 0, 0.6, 0)
  const axeHead = new Group()
  axeHead.position.y = 0.7
  axe.add(axeHead)
  part(axeHead, soft(0.11, 0.17, 0.11, 0.03), steel, 0, 0, -0.01)
  const blade = new Shape()
  blade.moveTo(0.04, 0.07)
  blade.lineTo(0.16, 0.06)
  blade.lineTo(0.3, 0.1)
  blade.quadraticCurveTo(0.42, -0.1, 0.3, -0.34)
  blade.lineTo(0.16, -0.22)
  blade.lineTo(0.04, -0.07)
  blade.closePath()
  const bevel = { bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 8 }
  part(axeHead, new ExtrudeGeometry(blade, { depth: 0.04, ...bevel }).translate(0, 0, -0.02).rotateY(-Math.PI / 2), steel)
  const rim = new Shape()
  rim.moveTo(0.3, 0.1)
  rim.quadraticCurveTo(0.42, -0.1, 0.3, -0.34)
  rim.lineTo(0.255, -0.3)
  rim.quadraticCurveTo(0.36, -0.1, 0.262, 0.085)
  rim.closePath()
  part(axeHead, new ExtrudeGeometry(rim, { depth: 0.046, ...bevel }).translate(0, 0, -0.023).rotateY(-Math.PI / 2), edgeM)
  const cheek = part(axeHead, soft(0.12, 0.08, 0.05, 0.015), accentM, 0, 0.02, 0.07)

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

