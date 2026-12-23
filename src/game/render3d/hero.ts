// The hero of Timber Trap, built from simple flat-shaded blocks: a stocky lumberjack with short legs, a big red beard,
// heavy boots, a red-and-black check shirt, a yellow hat and a big axe. Every limb is its own group, animated in code
// (run, four chops, jump, slide, a fall, standing on the menus). Faces +z, feet at y = 0, about 1.9 m to the hat.
import { BoxGeometry, CanvasTexture, ExtrudeGeometry, Shape, Color, CylinderGeometry, Group, Mesh, MeshLambertMaterial, NearestFilter, Object3D, SphereGeometry, SRGBColorSpace, type BufferGeometry, type Material } from 'three'

export interface Man {
  root: Group
  update(dt: number): void
  run(speed: number): void
  swing(): void
  jump(): void
  land(): void
  die(): void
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

/** Buffalo check: base colour, dark bands both ways, near-black where they cross. */
function checkTexture(base: string): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const g = c.getContext('2d')!
  const b = new Color(base)
  const mid = b.clone().multiplyScalar(0.62).getStyle()
  g.fillStyle = b.getStyle()
  g.fillRect(0, 0, 32, 32)
  g.fillStyle = mid
  g.fillRect(16, 0, 16, 32)
  g.fillRect(0, 16, 32, 16)
  g.fillStyle = b.clone().multiplyScalar(0.2).getStyle()
  g.fillRect(16, 16, 16, 16)
  const t = new CanvasTexture(c)
  t.magFilter = NearestFilter
  t.colorSpace = SRGBColorSpace
  return t
}

const lambert = (color: string, extra: Partial<{ map: CanvasTexture; emissive: string }> = {}) => new MeshLambertMaterial({ color, flatShading: true, ...extra })

const tuneQ = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('carry') : null
/** The carry pose: shoulder x and z, elbow, axe x, y, z (?carry=… overrides it while tuning). */
const CARRY = tuneQ ? tuneQ.split(',').map(Number) : [-0.2, -0.2, -2.3, 2.2, 0, 0]

export function makeHero(): Man {
  const skin = lambert('#ffbf8a')
  const skinDark = lambert('#f29a66')
  const beardM = lambert('#b5561e')
  const browM = lambert('#6e3414')
  const eyeM = lambert('#2a1a14')
  const shirtTex = checkTexture('#d42a1e')
  const shirt = lambert('#ffffff', { map: shirtTex })
  const pants = lambert('#26385c')
  const belt = lambert('#3b2416')
  const buckle = lambert('#8f8a7e')
  const bootM = lambert('#7a4a26')
  const soleM = lambert('#3a2416')
  const hatM = lambert('#e2b02c')
  const handleM = lambert('#d08a32')
  const steel = lambert('#6f757c')
  const edgeM = lambert('#eef2f4')
  // the two gear sets share shapes and change materials: Professional (orange on dark grey), Master (green, dark wood, gold)
  const accentM = lambert('#f07a14')
  const shellM = lambert('#f07a14')
  const trimM = lambert('#e0a92a')
  const cupM = lambert('#2c2c30')
  const toeM = lambert('#3a3a3e')
  const cuffM = lambert('#3a3a3e')

  const box = (parent: Object3D, w: number, h: number, d: number, m: Material, x = 0, y = 0, z = 0, geo?: BufferGeometry): Mesh => {
    const mesh = new Mesh(geo ?? new BoxGeometry(w, h, d), m)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    parent.add(mesh)
    return mesh
  }

  const root = new Group()
  const body = new Group()
  root.add(body)
  const hips = new Group()
  hips.position.y = 0.74
  body.add(hips)

  // legs: short and sturdy, in massive boots
  const leg = (side: number) => {
    const thigh = new Group()
    thigh.position.set(side * 0.15, 0, 0)
    hips.add(thigh)
    box(thigh, 0.22, 0.3, 0.24, pants, 0, -0.15, 0)
    const knee = new Group()
    knee.position.y = -0.29
    thigh.add(knee)
    box(knee, 0.2, 0.26, 0.22, pants, 0, -0.12, 0)
    const boot = new Group()
    boot.position.y = -0.26
    knee.add(boot)
    box(boot, 0.27, 0.2, 0.25, bootM, 0, -0.08, 0)
    box(boot, 0.27, 0.13, 0.2, bootM, 0, -0.12, 0.17)
    box(boot, 0.29, 0.05, 0.46, soleM, 0, -0.19, 0.08)
    box(boot, 0.3, 0.05, 0.27, bootM, 0, 0.02, 0)
    // work-boot details for the bought sets: toe cap, chunky tread, laces, a cuff and a pull tab
    const extra = new Group()
    boot.add(extra)
    box(extra, 0.285, 0.12, 0.13, toeM, 0, -0.12, 0.25)
    box(extra, 0.31, 0.09, 0.5, soleM, 0, -0.205, 0.08)
    for (let i = 0; i < 4; i++) box(extra, 0.31, 0.04, 0.05, soleM, 0, -0.26, -0.13 + i * 0.12)
    for (let i = 0; i < 3; i++) box(extra, 0.15, 0.025, 0.03, trimM, 0, -0.03 + i * 0.05 - 0.1, 0.133)
    box(extra, 0.31, 0.07, 0.28, cuffM, 0, 0.04, 0)
    box(extra, 0.06, 0.08, 0.03, trimM, 0, 0.1, -0.13)
    extra.visible = false
    return { thigh, knee, boot, extra }
  }
  const legL = leg(1), legR = leg(-1)

  // torso: belt, belly, a broad chest
  const torso = new Group()
  hips.add(torso)
  box(torso, 0.6, 0.12, 0.4, pants, 0, -0.02, 0)
  box(torso, 0.63, 0.09, 0.42, belt, 0, 0.07, 0)
  box(torso, 0.13, 0.08, 0.03, buckle, 0, 0.07, 0.215)
  box(torso, 0.62, 0.28, 0.4, shirt, 0, 0.25, 0)
  box(torso, 0.76, 0.3, 0.44, shirt, 0, 0.52, 0)
  // collar: a little V of skin with the shirt folded either side
  box(torso, 0.16, 0.12, 0.02, skin, 0, 0.62, 0.222)
  for (const s of [-1, 1]) box(torso, 0.12, 0.06, 0.06, shirt, s * 0.1, 0.68, 0.2).rotation.z = s * 0.4

  // head: a block with a big beard, brows and a smile, under a yellow hat
  const head = new Group()
  head.position.y = 0.68
  torso.add(head)
  box(head, 0.16, 0.08, 0.16, skin, 0, 0.03, 0)
  box(head, 0.46, 0.4, 0.4, skin, 0, 0.26, 0)
  for (const s of [-1, 1]) box(head, 0.05, 0.1, 0.07, skinDark, s * 0.245, 0.26, -0.01)
  box(head, 0.5, 0.24, 0.16, beardM, 0, 0.14, 0.16)
  box(head, 0.34, 0.13, 0.13, beardM, 0, 0.01, 0.2)
  for (const s of [-1, 1]) box(head, 0.08, 0.22, 0.32, beardM, s * 0.22, 0.2, 0.04)
  box(head, 0.24, 0.06, 0.05, beardM, 0, 0.235, 0.225)
  box(head, 0.14, 0.03, 0.02, eyeM, 0, 0.17, 0.245)
  box(head, 0.1, 0.11, 0.1, skinDark, 0, 0.29, 0.23)
  for (const s of [-1, 1]) {
    box(head, 0.06, 0.07, 0.02, eyeM, s * 0.1, 0.35, 0.201)
    box(head, 0.14, 0.045, 0.05, browM, s * 0.105, 0.415, 0.2).rotation.z = -s * 0.12
  }
  box(head, 0.46, 0.16, 0.12, beardM, 0, 0.3, -0.17)

  const hatSlot = new Group()
  hatSlot.position.y = 0.45
  head.add(hatSlot)
  const hat = new Group()
  hatSlot.add(hat)
  box(hat, 0, 0, 0, hatM, 0, 0, 0, new CylinderGeometry(0.33, 0.34, 0.04, 9))
  const dome = box(hat, 0, 0, 0, hatM, 0, 0.02, 0, new SphereGeometry(0.21, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2))
  dome.scale.set(1, 0.85, 1.05)
  box(hat, 0.05, 0.05, 0.36, hatM, 0, 0.19, 0)
  // the forestry helmet of the bought sets: a taller shell, a short brim, a ridge, ear defenders on arms
  const helmet = new Group()
  hatSlot.add(helmet)
  const shell = box(helmet, 0, 0, 0, shellM, 0, -0.02, 0, new SphereGeometry(0.25, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2))
  shell.scale.set(1, 0.95, 1.08)
  box(helmet, 0, 0, 0, trimM, 0, -0.03, 0.02, new CylinderGeometry(0.28, 0.29, 0.035, 10))
  box(helmet, 0.07, 0.07, 0.42, trimM, 0, 0.2, 0)
  for (const sd of [-1, 1]) {
    box(helmet, 0.035, 0.2, 0.05, cupM, sd * 0.255, -0.13, 0)
    const cup = box(helmet, 0, 0, 0, shellM, sd * 0.265, -0.24, 0, new CylinderGeometry(0.085, 0.085, 0.07, 8))
    cup.rotation.z = Math.PI / 2
    const pad = box(helmet, 0, 0, 0, cupM, sd * 0.235, -0.24, 0, new CylinderGeometry(0.075, 0.075, 0.04, 8))
    pad.rotation.z = Math.PI / 2
  }
  helmet.visible = false

  // arms: big shoulders, rolled sleeves, fists; the right hand holds the axe
  const arm = (side: number) => {
    const shoulder = new Group()
    shoulder.position.set(side * 0.46, 0.6, 0)
    torso.add(shoulder)
    box(shoulder, 0.22, 0.28, 0.22, shirt, 0, -0.1, 0)
    box(shoulder, 0.24, 0.07, 0.24, shirt, 0, -0.25, 0)
    const elbow = new Group()
    elbow.position.y = -0.27
    shoulder.add(elbow)
    box(elbow, 0.17, 0.24, 0.17, skin, 0, -0.11, 0)
    const hand = new Group()
    hand.position.y = -0.27
    elbow.add(hand)
    box(hand, 0.18, 0.16, 0.18, skin, 0, -0.02, 0)
    return { shoulder, elbow, hand }
  }
  const armL = arm(1), armR = arm(-1)

  // the axe: a long handle, a heavy head with a bright edge; its group sits in the right fist
  const axe = new Group()
  armR.hand.add(axe)
  // a broad felling axe: a long light handle and a wide, flared blade with a curved bright edge
  const handle = box(axe, 0.065, 0.9, 0.065, handleM, 0, 0.33, 0)
  box(axe, 0.08, 0.06, 0.08, handleM, 0, -0.1, 0)
  // set details: grip bands at the end, a collar under the head
  const axeExtra = new Group()
  axe.add(axeExtra)
  for (let i = 0; i < 3; i++) box(axeExtra, 0.085, 0.07, 0.085, accentM, 0, -0.06 + i * 0.09, 0)
  box(axeExtra, 0.09, 0.08, 0.09, accentM, 0, 0.6, 0)
  const axeHead = new Group()
  axeHead.position.y = 0.7
  axe.add(axeHead)
  box(axeHead, 0.1, 0.16, 0.1, steel, 0, 0, -0.01)
  const cheek = box(axeHead, 0.11, 0.08, 0.05, accentM, 0, 0.02, 0.07)
  const blade = new Shape()
  blade.moveTo(0.04, 0.07)
  blade.lineTo(0.16, 0.06)
  blade.lineTo(0.3, 0.1)
  blade.quadraticCurveTo(0.42, -0.1, 0.3, -0.34)
  blade.lineTo(0.16, -0.22)
  blade.lineTo(0.04, -0.07)
  blade.closePath()
  const bladeGeo = new ExtrudeGeometry(blade, { depth: 0.05, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -0.025).rotateY(-Math.PI / 2)
  box(axeHead, 0, 0, 0, steel, 0, 0, 0, bladeGeo)
  const rim = new Shape()
  rim.moveTo(0.3, 0.1)
  rim.quadraticCurveTo(0.42, -0.1, 0.3, -0.34)
  rim.lineTo(0.255, -0.3)
  rim.quadraticCurveTo(0.36, -0.1, 0.262, 0.085)
  rim.closePath()
  const rimGeo = new ExtrudeGeometry(rim, { depth: 0.056, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -0.028).rotateY(-Math.PI / 2)
  box(axeHead, 0, 0, 0, edgeM, 0, 0, 0, rimGeo)

  // ---------- poses ----------
  let phase = 0, runSpeed = 7
  let mode: 'run' | 'jump' | 'die' | 'idle' = 'run'
  let swingT = -1
  const SWING = 0.38
  type Chop = 'slash' | 'overhead' | 'jab' | 'spin'
  const ORDER: Chop[] = ['slash', 'overhead', 'jab', 'slash', 'jab', 'overhead', 'spin']
  let chopN = 0, chop: Chop = 'slash'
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
      body.rotation.x = -1.45 * k
      body.position.set(0, 0.22 * k, -0.5 * k)
      armL.shoulder.rotation.z = 1.2 * k
      armR.shoulder.rotation.z = -1.2 * k
      legL.thigh.rotation.x = -0.4 * k
      return
    }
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
    die() { mode = 'die'; dieT = 0; swingT = -1 },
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
    wear(shirtColor, pantsColor) {
      const old = shirt.map
      shirt.map = checkTexture(shirtColor)
      shirt.needsUpdate = true
      old?.dispose()
      pants.color.set(pantsColor)
    },
    slide(on) { slideOn = on },
    bonk(last) { bonkT = 0; bonkLast = last },
  }
}

/** The same factory shape the glTF man had, so the world can swap one for the other. */
export async function loadHero(): Promise<() => Man> {
  return () => makeHero()
}

