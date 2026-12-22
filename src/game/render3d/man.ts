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
function plaid(m: MeshStandardMaterial): void {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlaid;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlaid = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlaid;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float sc = 9.0;
        float bx = step(0.5, fract(vPlaid.x * sc));
        float by = step(0.5, fract(vPlaid.y * sc + 0.25));
        float k = 0.5 * bx + 0.5 * by;
        vec3 red = vec3(0.62, 0.06, 0.05);
        diffuseColor.rgb = red * (1.0 - 0.72 * k) * (1.0 - 0.3 * bx * by);`,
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
  die(): void
  idle(): void
  /** World position of the axe head, for the iron log gag. */
  axe: Object3D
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
        if (name === 'Shirt') plaid(m)
        if (name === 'Shirt2') m.color = new Color('#2b2320')
        if (name === 'Pants') m.color = new Color('#2f4a6b')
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
    const all = [runLower, runUpper, carry, slashUpper, jump, death, idle]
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
      update(dt) {
        if (swingLeft > 0) {
          swingLeft -= dt
          if (swingLeft <= 0) { carryAxe(); slashUpper.fadeOut(0.15); runUpper.reset().fadeIn(0.15).play(); runUpper.time = runLower.time; carry.reset().fadeIn(0.15).play(); carry.time = TUNE.carry; carry.timeScale = 0 }
        }
        mixer.update(dt)
      },
      run(speed) {
        runLower.timeScale = runUpper.timeScale = speed / 7
      },
      swing() {
        swingLeft = 0.38
        chopAxe()
        runUpper.fadeOut(0.05)
        carry.fadeOut(0.05)
        slashUpper.reset()
        slashUpper.time = 0.32
        slashUpper.timeScale = 1.6
        slashUpper.setEffectiveWeight(1)
        slashUpper.fadeIn(0.05).play()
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
