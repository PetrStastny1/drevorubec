// The lumberjack: Quaternius "Animated Men" (CC0) dressed in a red plaid shirt, a beard, a knitted cap and a felling axe.
// The legs keep running while the upper body swings the axe (separate upper and lower body actions).
import {
  AnimationClip, AnimationMixer, BoxGeometry, Bone, Color, CylinderGeometry, Group, LoopOnce, Mesh, MeshStandardMaterial, Object3D,
  SphereGeometry, Vector3, type AnimationAction, type Material, type SkinnedMesh,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import manUrl from '../../models/man.glb?inline'

const UPPER = ['Abdomen', 'Torso', 'Neck', 'Head', 'Shoulder', 'UpperArm', 'LowerArm', 'Palm', 'MiddleHand', 'Fingers', 'Thumb']
const isUpper = (trackName: string) => UPPER.some((b) => trackName.startsWith(b))
const RIGHT_ARM = ['ShoulderR', 'UpperArmR', 'LowerArmR', 'PalmR', 'MiddleHandR', 'FingersR', 'Thumb1R', 'Thumb2R']
const isRightArm = (trackName: string) => RIGHT_ARM.some((b) => trackName.startsWith(b + '.'))
// carry pose (time into the sword swing, axe orientation in the palm); ?carry=&axe=x,y,z override them while tuning
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()
const axeQ = q.get('axe')?.split(',').map(Number) ?? []
// carried over the right shoulder while running; turned edge-forward for the chop
const TUNE = { carry: Number(q.get('carry') ?? 0.2), ax: axeQ[0] ?? Math.PI / 2, ay: axeQ[1] ?? -Math.PI / 2, az: axeQ[2] ?? 0 }

function bytes(dataUrl: string): ArrayBuffer {
  const text = atob(dataUrl.slice(dataUrl.indexOf(',') + 1))
  const out = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i)
  return out.buffer
}

function part(clip: AnimationClip, upper: boolean, name: string): AnimationClip {
  return new AnimationClip(name, clip.duration, clip.tracks.filter((t) => isUpper(t.name) === upper).map((t) => t.clone()))
}

/** Red-and-black plaid painted in the shader from the model's own (bind pose) position: the model has no UVs. */
function plaid(m: MeshStandardMaterial, shirt: { value: Color }): void {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uShirt = shirt
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlaid;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlaid = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlaid;\nuniform vec3 uShirt;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float sc = 9.0;
        float bx = step(0.5, fract(vPlaid.x * sc));
        float by = step(0.5, fract(vPlaid.y * sc + 0.25));
        float k = 0.5 * bx + 0.5 * by;
        diffuseColor.rgb = uShirt * (1.0 - 0.72 * k) * (1.0 - 0.3 * bx * by);`,
      )
  }
}

export interface Man {
  root: Group
  update(dt: number): void
  run(speed: number): void
  swing(): void
  jump(): void
  land(): void
  die(why?: string): void
  /** A short freeze of the swing when the axe bites (the run goes on). */
  bite(): void
  idle(): void
  /** World position of the axe head, for the iron log gag. */
  axe: Object3D
  /** Shows the bought upgrades: helmet, axe head and boots by their step (0..3). */
  dress(gear: { axe: number; helmet: number; boots: number }): void
  /** Puts on a shirt (and its trousers). */
  wear(shirt: string, pants: string): void
  /** Sliding under a branch: lean back low on the planks (eased in and out). */
  slide(on: boolean): void
  /** The helmet took a knock: it flies up and comes back, or is gone when it was the last one. */
  bonk(last: boolean): void
}

export async function loadMan(): Promise<() => Man> {
  const gltf = await new GLTFLoader().parseAsync(bytes(manUrl), '')
  const source = gltf.scene
  const clips = new Map(gltf.animations.map((c) => [c.name, c]))
  const { clone } = await import('three/examples/jsm/utils/SkeletonUtils.js')

  return () => {
    const model = clone(source) as Group
    const root = new Group()
    root.add(model)
    // shirt colour as the shader takes it (the plaid numbers were picked as sRGB values)
    const shirtU = { value: new Color(0.62, 0.06, 0.05) }
    let pantsMat: MeshStandardMaterial | null = null
    const mats = new Map<string, Material>()
    model.traverse((o) => {
      const mesh = o as SkinnedMesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.frustumCulled = false
      const list = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m0) => {
        const name = m0.name
        if (mats.has(name)) return mats.get(name)!
        const m = (m0 as MeshStandardMaterial).clone()
        m.roughness = 0.85
        m.metalness = 0
        if (name === 'Shirt') plaid(m, shirtU)
        if (name === 'Shirt2') m.color = new Color('#2b2320')
        if (name === 'Pants') { m.color = new Color('#2f4a6b'); pantsMat = m }
        if (name === 'Shoes') m.color = new Color('#4a2d18')
        if (name === 'Socks') m.color = new Color('#6b5a48')
        if (name === 'Hair' || name === 'Hair2') m.color = new Color('#5a3418')
        if (name === 'Skin') m.color = new Color('#d9a07a')
        mats.set(name, m)
        return m
      })
      mesh.material = Array.isArray(mesh.material) ? list : list[0]
    })

    // fit to 1.8 m and face the path (+z)
    model.updateMatrixWorld(true)
    const bones: Record<string, Bone> = {}
    model.traverse((o) => { if ((o as Bone).isBone) bones[o.name] = o as Bone })
    const head = bones.Head
    const palm = bones.PalmR

    const tmp = new Vector3()
    const headY = head ? head.getWorldPosition(tmp).y : 1.7
    const s = 1.62 / Math.max(0.01, headY)
    model.scale.setScalar(s)

    // beard, cap and the axe ride on the bones; sizes are in metres, so undo the bone's world scale
    const attach = (bone: Bone | undefined, obj: Object3D, worldOffset: Vector3) => {
      if (!bone) return
      root.updateMatrixWorld(true)
      const ws = bone.getWorldScale(new Vector3()).x
      obj.scale.multiplyScalar(1 / ws)
      bone.add(obj)
      obj.position.copy(worldOffset).multiplyScalar(1 / ws)
    }
    const hair = mats.get('Hair') ?? new MeshStandardMaterial({ color: '#5a3418' })
    const look = new Group()
    const beard = new Mesh(new SphereGeometry(0.11, 12, 10), hair)
    beard.scale.set(1, 1.05, 0.8)
    beard.position.set(0, -0.02, 0.07)
    look.add(beard)
    beard.castShadow = true
    attach(head, look, new Vector3(0, 0, 0))

    // forestry helmet (bought): dome, brim and a ridge
    const shell = new MeshStandardMaterial({ color: '#f2c230', roughness: 0.35 })
    const helmet = new Group()
    const dome = new Mesh(new SphereGeometry(0.15, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), shell)
    dome.scale.set(1, 0.9, 1.1)
    const brim = new Mesh(new CylinderGeometry(0.175, 0.18, 0.018, 20), shell)
    brim.position.y = 0.005
    brim.scale.set(1, 1, 1.18)
    const ridge = new Mesh(new BoxGeometry(0.03, 0.03, 0.3), shell)
    ridge.position.y = 0.13
    helmet.add(dome, brim, ridge)
    for (const m of [dome, brim, ridge]) m.castShadow = true
    helmet.position.set(0, 0.1, 0.0)
    const helmetHome = new Vector3(0, 0.1, 0)
    const helmetSlot = new Group()
    helmetSlot.add(helmet)
    attach(head, helmetSlot, new Vector3(0, 0, 0))

    // boots (bought): a toe cap over each foot
    const bootMat = new MeshStandardMaterial({ color: '#3a2a1c', roughness: 0.8 })
    const boots: Mesh[] = []
    for (const foot of [bones.FootL, bones.FootR]) {
      const b = new Mesh(new BoxGeometry(0.13, 0.11, 0.25), bootMat)
      b.castShadow = true
      boots.push(b)
      attach(foot, b, new Vector3(0, 0.0, 0.05))
    }

    const axe = new Group()
    const wood = new MeshStandardMaterial({ color: '#c8935a', roughness: 0.7 })
    const red = new MeshStandardMaterial({ color: '#c0281c', roughness: 0.45 })
    const steel = new MeshStandardMaterial({ color: '#e2e6ea', roughness: 0.25, metalness: 0.8 })
    const handle = new Mesh(new CylinderGeometry(0.022, 0.026, 0.95, 8), wood)
    handle.position.y = 0.3
    const head1 = new Mesh(new BoxGeometry(0.05, 0.09, 0.08), red)
    head1.position.set(0, 0.74, 0)
    const cheek = new Mesh(new BoxGeometry(0.03, 0.1, 0.16), red)
    cheek.position.set(0, 0.74, 0.1)
    const edge = new Mesh(new BoxGeometry(0.014, 0.12, 0.04), steel)
    edge.position.set(0, 0.74, 0.19)
    axe.add(handle, head1, cheek, edge)
    for (const m of [handle, head1, cheek, edge]) m.castShadow = true
    let bonkT = -1
    let bonkLast = false
    const dress = (g: { axe: number; helmet: number; boots: number }) => {
      bonkT = -1
      helmet.position.copy(helmetHome)
      helmet.rotation.set(0, 0, 0)
      helmet.visible = g.helmet > 0
      shell.color.set(['#f2c230', '#f2c230', '#ff7a1a', '#f6f3ea'][g.helmet]!)
      red.color.set(['#c0281c', '#2f6fd0', '#26292e', '#e2ae2e'][g.axe]!)
      red.metalness = g.axe >= 2 ? 0.6 : 0
      head1.scale.setScalar(1 + 0.12 * g.axe)
      cheek.scale.setScalar(1 + 0.12 * g.axe)
      for (const b of boots) b.visible = g.boots > 0
      bootMat.color.set(['#3a2a1c', '#5b3a1e', '#2f5d2f', '#b8862e'][g.boots]!)
    }
    dress({ axe: 0, helmet: 0, boots: 0 })
    const axeHolder = new Group()
    axeHolder.add(axe)
    const carryAxe = () => axe.rotation.set(TUNE.ax, TUNE.ay, TUNE.az)
    const chopAxe = () => axe.rotation.set(Math.PI / 2, 0, 0)
    carryAxe()
    attach(palm, axeHolder, new Vector3(0, 0.04, 0))

    const mixer = new AnimationMixer(model)
    const act = (clip: AnimationClip | undefined): AnimationAction | null => (clip ? mixer.clipAction(clip) : null)
    const run = clips.get('run')!, slash = clips.get('swordslash')!
    const runLower = act(part(run, false, 'runLower'))!
    const runUpperClip = part(run, true, 'runUpper')
    runUpperClip.tracks = runUpperClip.tracks.filter((t) => !isRightArm(t.name))
    const runUpper = act(runUpperClip)!
    const carry = act(new AnimationClip('carry', slash.duration, slash.tracks.filter((t) => isRightArm(t.name)).map((t) => t.clone())))!
    carry.play()
    carry.time = TUNE.carry
    carry.timeScale = 0
    const slashUpper = act(part(slash, true, 'slashUpper'))!
    const punchUpper = act(part(clips.get('punch')!, true, 'punchUpper'))!
    punchUpper.setLoop(LoopOnce, 1)
    punchUpper.clampWhenFinished = true
    const jump = act(clips.get('jump'))!
    const death = act(clips.get('death'))!
    const idle = act(clips.get('idle'))!
    slashUpper.setLoop(LoopOnce, 1)
    slashUpper.clampWhenFinished = true
    death.setLoop(LoopOnce, 1)
    death.clampWhenFinished = true
    jump.setLoop(LoopOnce, 1)
    jump.clampWhenFinished = true

    let swingLeft = 0
    let biteLeft = 0
    let slideOn = false, slideK = 0
    const all = [runLower, runUpper, carry, slashUpper, punchUpper, jump, death, idle]
    // four chops, taken in turn so no two in a row look the same: side slash, quick jab, overhead, and now and then a spin
    type Chop = 'slash' | 'jab' | 'overhead' | 'spin'
    const ORDER: Chop[] = ['slash', 'overhead', 'jab', 'slash', 'jab', 'overhead', 'spin']
    let chopN = 0
    let chop: Chop = 'slash'
    const SWING = 0.38
    const torso = bones.Torso
    const body = model
    const only = (keep: AnimationAction[], fade: number) => {
      for (const a of all) {
        if (keep.includes(a)) { if (!a.isRunning() || a.getEffectiveWeight() < 1) { a.enabled = true; a.setEffectiveWeight(1); a.fadeIn(fade).play() } }
        else if (a.isRunning()) a.fadeOut(fade)
      }
    }
    const startRun = () => {
      for (const a of [runLower, runUpper]) { a.reset(); a.setEffectiveWeight(1); a.play() }
      runUpper.time = runLower.time
      carry.reset(); carry.setEffectiveWeight(1); carry.play(); carry.time = TUNE.carry; carry.timeScale = 0
    }

    return {
      root,
      axe: edge,
      dress,
      bonk(last) { bonkT = 0; bonkLast = last },
      bite() { biteLeft = 0.05 },
      slide(on) { slideOn = on },
      wear(shirt, pants) { shirtU.value.set(shirt).convertLinearToSRGB(); pantsMat?.color.set(pants) },
      update(dt) {
        if (bonkT >= 0) {
          bonkT += dt
          const k = bonkT
          helmet.position.set(helmetHome.x, helmetHome.y + k * 3.2 - k * k * 6, helmetHome.z - k * 0.8)
          helmet.rotation.set(-k * 9, 0, k * 4)
          if (bonkT > 0.6) { bonkT = -1; helmet.position.copy(helmetHome); helmet.rotation.set(0, 0, 0); if (bonkLast) helmet.visible = false }
        }
        if (swingLeft > 0) {
          swingLeft -= dt
          if (swingLeft <= 0) { carryAxe(); body.rotation.y = 0; slashUpper.fadeOut(0.15); punchUpper.fadeOut(0.15); runUpper.reset().fadeIn(0.15).play(); runUpper.time = runLower.time; carry.reset().fadeIn(0.15).play(); carry.time = TUNE.carry; carry.timeScale = 0 }
        }
        // the bite: hold the pose for a blink
        if (biteLeft > 0) biteLeft -= dt
        else mixer.update(dt)
        slideK += Math.max(-dt * 8, Math.min(dt * 10, (slideOn ? 1 : 0) - slideK))
        body.rotation.x = -1.15 * slideK
        body.position.y = 0.32 * slideK
        body.position.z = -0.25 * slideK
        // on top of the clip: bend over for the overhead chop, turn round for the spin
        if (swingLeft > 0) {
          const k = 1 - swingLeft / SWING
          if (chop === 'overhead' && torso) torso.rotation.x += Math.sin(k * Math.PI) * 0.7
          if (chop === 'spin') body.rotation.y = k * k * (3 - 2 * k) * Math.PI * 2
        }
      },
      run(speed) {
        runLower.timeScale = runUpper.timeScale = speed / 7
      },
      swing() {
        chop = ORDER[chopN++ % ORDER.length]!
        swingLeft = SWING
        chopAxe()
        runUpper.fadeOut(0.05)
        carry.fadeOut(0.05)
        const a = chop === 'jab' ? punchUpper : slashUpper
        const other = a === slashUpper ? punchUpper : slashUpper
        if (other.isRunning()) other.fadeOut(0.05)
        a.reset()
        a.time = chop === 'jab' ? 0.18 : chop === 'overhead' ? 0.26 : 0.32
        a.timeScale = chop === 'jab' ? 1.5 : 1.6
        a.setEffectiveWeight(1)
        a.fadeIn(0.05).play()
      },
      jump() {
        jump.reset()
        jump.time = 0.15
        only([jump], 0.08)
      },
      land() {
        only([], 0.12)
        startRun()
        runLower.fadeIn(0.12)
        runUpper.fadeIn(0.12)
        carry.reset().fadeIn(0.12).play()
        carry.time = TUNE.carry
        carry.timeScale = 0
      },
      die() {
        swingLeft = 0
        carryAxe()
        death.reset()
        only([death], 0.1)
      },
      idle() {
        swingLeft = 0
        carryAxe()
        idle.reset()
        only([idle], 0.2)
      },
    }
  }
}
