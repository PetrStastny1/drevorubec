// The lumberjack: the owner's design turned into a textured, rigged model in Meshy (with its Mixamo-style clips), plus the
// shop gear (axes, helmets, boots) as separate Meshy models hung on his bones. Files in public/models/, made from the owner's
// pictures (see THIRD_PARTY_NOTICES.md). Legs keep running while the upper body chops (separate upper and lower actions).
import {
  AnimationClip, AnimationMixer, AnimationUtils, Box3, Color, Euler, Group, LoopOnce, LoopRepeat, MathUtils, Matrix4, Quaternion, Vector3,
  VectorKeyframeTrack, type AnimationAction, type Bone, type Material, type Mesh, type MeshStandardMaterial, type Object3D, type SkinnedMesh,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type { Man } from './hero.ts'
import { debugParams } from '../../debug.ts'

const HEIGHT = 1.85
const UPPER = /Spine|Neck|Head|headfront|Shoulder|Arm|Hand/
const BASE = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.BASE_URL : '/'
const url = (name: string) => `${BASE}models/${name}.glb`

// gear placement on the bones, tuned on the design sheet (?gearfit=… overrides while tuning)
const q = debugParams
const fit = (key: string, d: number[]) => (q.get(key)?.split(',').map(Number) ?? d)
// the handle through the curled fingers, head beyond the thumb
const AXE = fit('axefit', [-0.08, -0.04, -0.25, 0, 1.57, 0, 0.85, -1.57])
// the right fist round the handle: every finger joint bent this far about this axis (?grip=angle,axis)
const GRIP = fit('grip', [2.4, 2])
// share of the walkway's speed the feet keep up with (1: no sliding at all)
const STRIDE = fit('stride', [0.8])[0]!
// in a jump: how much the stride slows (share of the run's), and how much of the jump clip's tuck goes on top
const LEAP = fit('leap', [1, 0.35])
const HELMET = fit('helmfit', [0, 0.215, 0.015, 0, 0, 0, 0.65])

/** Drops the forward and sideways drift of the hips, so every clip runs on the spot (the rules move him). */
function inPlace(clip: AnimationClip): AnimationClip {
  for (const t of clip.tracks) {
    if (!t.name.endsWith('Hips.position') || !(t instanceof VectorKeyframeTrack)) continue
    const x0 = t.values[0]!, z0 = t.values[2]!
    // how far the clip carries him forward per second, in the file's own units (to match the legs to the run speed)
    const n = t.values.length
    clip.userData = { drift: Math.hypot(t.values[n - 3]! - x0, t.values[n - 1]! - z0) / clip.duration }
    for (let i = 0; i < t.values.length; i += 3) { t.values[i] = x0; t.values[i + 2] = z0 }
  }
  return clip
}

function part(clip: AnimationClip, upper: boolean, name: string): AnimationClip {
  return new AnimationClip(name, clip.duration, clip.tracks.filter((t) => UPPER.test(t.name.split('.')[0]!) === upper).map((t) => t.clone()))
}

const cut = (clip: AnimationClip, name: string, from: number, to: number) => AnimationUtils.subclip(clip, name, Math.round(from * 30), Math.round(to * 30), 30)

/** Repaints the baked texture: the red check into the shirt colour, the blue jeans into the trousers colour. */
function recolour(m: MeshStandardMaterial, shirt: { value: Color }, pants: { value: Color }, boot: { value: Color }, bootOn: { value: number }, bootTop: number): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uShirt = shirt
    sh.uniforms.uPants = pants
    sh.uniforms.uBoot = boot
    sh.uniforms.uBootOn = bootOn
    sh.uniforms.uBootTop = { value: bootTop }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vBindY; uniform float uBootTop;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBindY = position.y - uBootTop;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uShirt; uniform vec3 uPants; uniform vec3 uBoot; uniform float uBootOn; varying float vBindY;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          // test the hues in sRGB (the texture is sampled linear)
          vec3 c = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));
          float l = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
          // the shirt's red (and its dark checks): red far above green and blue
          if (c.r > 2.2 * c.g + 0.02 && c.r > 2.2 * c.b + 0.02) diffuseColor.rgb = uShirt * (l / 0.55);
          // the jeans: blue above red
          else if (c.b > 1.3 * c.r + 0.02 && c.b > c.g) diffuseColor.rgb = uPants * (l / 0.13);
          // the bought boots: the leather (not the sole) below the boot tops in a new colour
          else if (uBootOn > 0.5 && vBindY < 0.0 && l > 0.06) diffuseColor.rgb = uBoot * (l / 0.2);
        }`)
  }
  m.customProgramCacheKey = () => 'lumberjack-recolour'
}

export async function loadLumberjack(): Promise<() => Man> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const names = ['lumberjack', 'axe_pro', 'axe_master', 'helmet_pro', 'helmet_master'] as const
  const files = await Promise.all(names.map((n) => loader.loadAsync(url(n))))
  const [body, ...gear] = files
  const piece = Object.fromEntries(names.slice(1).map((n, i) => [n, gear[i]!.scene])) as Record<string, Group>
  const clips = new Map(body!.animations.map((c) => [c.name, inPlace(c)]))
  const { clone } = await import('three/examples/jsm/utils/SkeletonUtils.js')
  // the basic axe is the Professional one with a plain wooden handle and steel head
  const source = body!.scene
  source.updateMatrixWorld(true)
  const scale = HEIGHT / new Box3().setFromObject(source, true).getSize(new Vector3()).y
  if (q.has("drift")) (globalThis as Record<string, unknown>).__drift = { scale, run: clips.get("Running")!.userData.drift, fast: clips.get("RunFast")!.userData.drift, hipsScale: source.getObjectByName("mixamorigHips")?.getWorldScale(new Vector3()).x }

  const clip = (name: string) => clips.get(name)!
  const run = clip('Running'), runFast = clip('RunFast')
  // straight into the downswing (the wind-up would make a tap feel late): the blade lands about a tenth of a second in
  // arm raised high overhead, then the blow; the axe meets the log at about 4.3 s
const CHOP = fit('chopcut', [3.62, 4.5])
  const chop = cut(clip('Charged_Axe_Chop'), 'chop', CHOP[0]!, CHOP[1]!)
  const spin = cut(clip('Axe_Spin_Attack'), 'spin', 0.55, 1.35)
  // from the take-off, without the crouch before it
  const jumpClip = cut(clips.get('Jump_Run_inplace') ?? clip('Jump_Run'), 'jump', 0.2, 1.05)

  return () => {
    const model = clone(source)
    model.scale.setScalar(scale)
    const root = new Group()
    root.add(model)
    const shirtU = { value: new Color('#c8231b') }, pantsU = { value: new Color('#2b4166') }
    const bootU = { value: new Color('#3a3a3e') }, bootOn = { value: 0 }
    const mats = new Map<Material, Material>()
    model.traverse((o) => {
      const m = o as SkinnedMesh
      if (!m.isMesh) return
      m.castShadow = true
      m.frustumCulled = false
      const old = m.material as MeshStandardMaterial
      if (!mats.has(old)) {
        const c = old.clone(); c.roughness = 0.8; c.metalness = 0
        m.geometry.computeBoundingBox()
        const bb = m.geometry.boundingBox!
        // the mesh's own up axis is y (Meshy's rig); the boots reach about a sixth of the way up
        recolour(c, shirtU, pantsU, bootU, bootOn, bb.min.y + (bb.max.y - bb.min.y) * 0.155)
        mats.set(old, c)
      }
      m.material = mats.get(old)!
    })
    const bones: Record<string, Bone> = {}
    model.traverse((o) => { if ((o as Bone).isBone) bones[o.name.replace('mixamorig', '')] = o as Bone })

    /** Hangs a copy of a gear model on a bone. It is placed in the rest pose (T-pose) in the model's own metres: at the
     *  bone plus an offset, turned by a rotation (rad), scaled so its longest side is `len`; then it rides the bone. */
    root.updateMatrixWorld(true)
    const at = (b: Bone) => b.getWorldPosition(new Vector3())
    const hang = (bone: Bone, src: Object3D, f: number[]): Group => {
      const g = new Group()
      const c = src.clone(true)
      c.traverse((o) => { if ((o as Mesh).isMesh) (o as Mesh).castShadow = true })
      const box = new Box3().setFromObject(c), size = box.getSize(new Vector3())
      c.position.copy(box.getCenter(new Vector3())).multiplyScalar(-1)
      // an inner turn about the model's own long (x) axis, so an axe's edge can face where it chops
      const spin = new Group()
      spin.rotation.x = f[7] ?? 0
      spin.add(c)
      g.add(spin)
      g.scale.setScalar(f[6]! / Math.max(size.x, size.y, size.z))
      g.rotation.set(f[3]!, f[4]!, f[5]!)
      g.position.copy(at(bone)).add(new Vector3(f[0]!, f[1]!, f[2]!))
      root.add(g)
      root.updateMatrixWorld(true)
      bone.attach(g)
      g.userData.y = g.position.y
      g.userData.rx = g.rotation.x
      g.userData.ws = bone.getWorldScale(new Vector3()).x
      return g
    }
    // the shop's axes: the Meshy ones; the Copper and Forge steps are the same axes in their own finish (below)
    const axeFit = (l: number) => [AXE[0]!, AXE[1]!, AXE[2]!, AXE[3]!, AXE[4]!, AXE[5]!, l, AXE[7]!]
    const axes = ([['axe_pro', 0.85], ['axe_pro', 0.85], ['axe_master', 0.85], ['axe_master', 0.9], ['axe_master', 0.95]] as const).map(([n, l]) => {
      const g = hang(bones.RightHand!, piece[n]!, axeFit(l))
      g.userData.len = l
      // a long axe is held low on its handle
      g.userData.grip = l > 1 ? 0.4 : null
      return g
    })
    // the basic axe: plain wood and steel
    axes[0]!.traverse((o) => {
      const m = o as Mesh
      if (!m.isMesh) return
      const mat = (m.material as MeshStandardMaterial).clone()
      mat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 c = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2)); float l = dot(c, vec3(0.33));
            if (c.r > 1.5 * c.b + 0.05 && c.r > 1.2 * c.g) diffuseColor.rgb = vec3(0.65, 0.25, 0.05) * (l / 0.45);
            else if (l < 0.18) diffuseColor.rgb = vec3(0.5, 0.2, 0.05) * (0.5 + l * 2.0); }`)
      }
      mat.customProgramCacheKey = () => 'axe-basic'
      m.material = mat
    })
    // axes: the handle stays wood and only the head changes. Golden: a gold head on dark walnut; Legendary: a black
    // steel head whose edge glows blue, on a near-black handle
    const axeLook = (g: Group, key: string, wood: string, metal: string, glow: string, glowWarm = false) => {
      g.traverse((o) => {
        const m = o as Mesh
        if (!m.isMesh) return
        const mat = (m.material as MeshStandardMaterial).clone()
        mat.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader
            .replace('#include <map_fragment>', `#include <map_fragment>
              float glowK = 0.0;
              { vec3 c = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.0 / 2.2)); float l = dot(c, vec3(0.33));
                if (c.r > 1.25 * c.b + 0.03 && c.r > 0.9 * c.g) { diffuseColor.rgb = ${wood} * (0.4 + 1.4 * l); ${glowWarm ? 'glowK = 1.0;' : ''} }
                else { diffuseColor.rgb = ${metal} * (0.35 + 1.5 * l); ${glowWarm ? '' : 'glowK = smoothstep(0.55, 0.8, l);'} } }`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
              totalEmissiveRadiance += ${glow} * glowK;`)
        }
        mat.customProgramCacheKey = () => `axe-${key}`
        mat.metalness = 0.35
        mat.roughness = 0.4
        m.material = mat
      })
      return g
    }
    const helmets = [null, hang(bones.Head!, piece.helmet_pro!, HELMET), hang(bones.Head!, piece.helmet_master!, HELMET)]
    // helmets from the Master one: Golden is a gold shell with a dark rim, Legendary a gunmetal shell with a rim that glows blue
    // Copper: a copper shell with a dark rim; Forge: a black iron shell whose rim glows like embers
    helmets.push(axeLook(hang(bones.Head!, piece.helmet_master!, HELMET), 'hcopper', 'vec3(0.18, 0.1, 0.06)', 'vec3(1.05, 0.46, 0.19)', 'vec3(0.0)'), axeLook(hang(bones.Head!, piece.helmet_master!, HELMET), 'hforge', 'vec3(0.6, 0.15, 0.02)', 'vec3(0.13, 0.12, 0.12)', 'vec3(0.9, 0.22, 0.02)', true))
    // and the axes: Copper, a copper head on a dark leather-wrapped handle; Forge, an obsidian-black head with an edge
    // glowing like metal fresh from the fire, on a charred handle
    axeLook(axes[3]!, 'acopper', 'vec3(0.16, 0.09, 0.05)', 'vec3(0.95, 0.42, 0.17)', 'vec3(0.0)')
    axeLook(axes[4]!, 'aforge', 'vec3(0.09, 0.07, 0.06)', 'vec3(0.14, 0.13, 0.14)', 'vec3(1.1, 0.28, 0.02)')
    let gearNow = { axe: 0, helmet: 0, boots: 0 }

    // the run clip twists and rocks the trunk a lot from side to side; on the walkway that reads as wriggling, so the spine
    // keeps only part of its twist and side-bend; the forward lean and the arm swing stay (?calm=k)
    const CALM = fit('calm', [0.5])[0]!
    const spine = [bones.Spine, bones.Spine1, bones.Spine2].filter((b): b is Bone => !!b)
    const spineRest = spine.map((b) => b.quaternion.clone())
    const qRel = new Quaternion(), eRel = new Euler()
    // keeps the forward lean (x), takes part of the twist (y) and the side-bend (z) out
    const untwist = () => spine.forEach((b, i) => {
      const rest = spineRest[i]!
      qRel.copy(rest).invert().multiply(b.quaternion)
      eRel.setFromQuaternion(qRel, 'XZY')
      eRel.y *= 1 - CALM
      eRel.z *= 1 - CALM
      b.quaternion.copy(rest).multiply(qRel.setFromEuler(eRel))
    })
    const fingers = ['Index', 'Middle', 'Ring'].flatMap((f) => [1, 2, 3].map((n) => bones[`RightHand${f}${n}`])).filter((b): b is Bone => !!b)
    const curl = new Quaternion().setFromAxisAngle(new Vector3(GRIP[1] === 0 ? 1 : 0, GRIP[1] === 1 ? 1 : 0, GRIP[1] === 2 ? 1 : 0), GRIP[0]! / 3)
    const mixer = new AnimationMixer(model)
    const act = (c: AnimationClip, once = false): AnimationAction => {
      const a = mixer.clipAction(c)
      if (once) { a.setLoop(LoopOnce, 1); a.clampWhenFinished = true } else a.setLoop(LoopRepeat, Infinity)
      return a
    }
    const runLower = act(part(run, false, 'runL')), runUpper = act(part(run, true, 'runU'))
    const fastLower = act(part(runFast, false, 'fastL')), fastUpper = act(part(runFast, true, 'fastU'))
    const chopUp = act(part(chop, true, 'chopU'), true), spinUp = act(part(spin, true, 'spinU'), true)
    const jump = act(jumpClip, true)
    const slide = act(clip('slide_light'), true)
    const idleA = act(clip('Idle'))
    // standing at a hive: the idle's legs alone, so a chop gets the whole upper body
    const idleLower = act(part(clip('Idle'), false, 'idleL'))
    const cheers = [act(clip('Victory_Cheer')), act(clip('happy_jump_m')), act(clip('victory'))]
    const deaths: Record<string, AnimationAction> = {
      fall: act(clip('Fall1'), true), cover: act(clip('Victory_Cheer'), true),
      // knocked off his feet onto his back (the clip's own return to standing cut off)
      knock: act(cut(clip('BeHit_FlyUp'), 'knock', 0.12, 1.3), true), bees: act(clip('Wave_for_Help_1')),
      stun: act(clip('Look_Around_Dumbfounded'), true),
      // the stumble itself: the clip runs for three and a half seconds before he trips
      trip: act(cut(clip('sliding_stumble'), 'trip', 3.7, 6.2), true), zap: act(clip('Electrocuted_Fall'), true),
    }
    const all = [runLower, runUpper, fastLower, fastUpper, chopUp, spinUp, jump, slide, idleA, idleLower, ...cheers, ...Object.values(deaths)]
    const only = (keep: AnimationAction[], fade: number) => {
      for (const a of all) {
        if (keep.includes(a)) {
          // a fade-out started this very frame still reads full weight: cancel it, or the legs fade away and he glides
          a.enabled = true
          if (!a.isRunning()) { a.setEffectiveWeight(1); a.fadeIn(fade).play() }
          else { const w = a.getEffectiveWeight(); a.stopFading(); if (w < 0.3) a.fadeIn(fade); else a.setEffectiveWeight(1) }
        }
        // a one-shot clip that has finished holds its last pose paused (not 'running') at full weight: fade it too, or
        // the finished jump or slide stays blended over the run and his legs barely move
        else if (a.enabled && a.getEffectiveWeight() > 0) a.fadeOut(fade)
      }
    }
    let fast = false, speedNow = 7, idling = false, airborne = false
    // legs that keep up with the walkway: at timeScale 1 a planted foot slides back at 2.7 m/s in Running and 3.8 m/s
    // in RunFast (measured with ?feet on the sheet); a little under that reads as running, much under as gliding
    const stride = (v: number) => (STRIDE * v) / (fast ? 3.83 : 2.69)
    const legs = () => (fast ? [fastLower, fastUpper] : [runLower, runUpper])
    const startRun = (fade: number) => { idling = false; fast = speedNow > 4.5; only(legs(), fade); for (const a of legs()) a.timeScale = stride(speedNow) }

    let swingLeft = 0, swingDur = 1, chopN = 0, biteT = 0, cheerN = 0
    let slideOn = false, sliding = false
    let bonkT = -1, bonkLast = false, staggerT = 0
    const STAGGER = 0.4
    const SWING = fit('swing', [0.42])[0]!
    const HEAVE = fit('heave', [-0.4, -1.7, 0.5, 0.9])
    const lq = new Quaternion(), lp = new Quaternion(), lax = new Vector3()
    /** Turns a bone about the man's own side-to-side axis (positive: forward and down). */
    const lean = (b: Bone, a: number) => {
      if (!a) return
      b.parent!.updateWorldMatrix(true, false)
      b.parent!.getWorldQuaternion(lp)
      root.getWorldQuaternion(lq)
      lax.set(1, 0, 0).applyQuaternion(lq).applyQuaternion(lp.invert())
      b.quaternion.premultiply(lq.setFromAxisAngle(lax, a))
    }
    // between chops he carries the axe upright in his fist, head up beside his shoulder, whatever his arm does;
    // in a chop it rides the hand as the clip swings it (?carry=out,up,forward,edgeTurn)
    const CARRY = fit('carry', [0.45, 1, 0.35, 0])
    // how far up the handle the fist holds it, from the axe's middle (share of its length)
    const GRIPAT = fit('gripat', [0.3])[0]!
    // the fist's middle: this far from the wrist towards the middle knuckle
    const FIST = fit('fist', [0.6])[0]!
    // and this far (share of the axe's length) into the palm, so the fingers close round the handle
    const PALM = fit('palm', [0.075])[0]!
    let held = false, chopK = 0
    const cDir = new Vector3(), cSide = new Vector3(), cFwd = new Vector3(), cQ = new Quaternion(), bQ = new Quaternion(), rQ = new Quaternion()
    const handSide = Math.sign(model.worldToLocal(at(bones.RightHand!)).x) || -1
    // the axe stays in the fist exactly as it was gripped (the handle through the curled fingers); instead the wrist
    // turns so that handle points where it should: up beside his shoulder when he runs, on along his forearm in a chop
    const hand = bones.RightHand!, fore = hand.parent as Bone
    // the rig may have the middle joints of the fingers or only the base and the tip
    const mid1 = bones.RightHandMiddle1!, mid2 = bones.RightHandMiddle2 ?? bones.RightHandMiddle3!, thumb = bones.RightHandThumb2 ?? bones.RightHandThumb3 ?? bones.RightHandThumb1!
    const fist = new Vector3(), tmp = new Vector3(), hQ = new Quaternion(), hM = new Matrix4(), hX = new Vector3(), hY = new Vector3(), hZ = new Vector3()
    // the handle runs along the curl axis of the fingers, through the middle of the fist, head on the thumb side
    // measured once in the hand's own frame and then kept rigid: the run clip wiggles the fingers, and following them
    // made the blade flicker in his fist
    let gripDir: Vector3 | null = null, gripAt: Vector3 | null = null
    const handle = (out: Vector3) => {
      hand.getWorldQuaternion(bQ)
      if (!gripDir) {
        mid1.getWorldQuaternion(hQ)
        out.set(0, 0, 1).applyQuaternion(hQ).normalize()
        fist.copy(at(hand)).lerp(at(mid2), FIST)
        if (tmp.copy(at(thumb)).sub(fist).dot(out) < 0) out.negate()
        gripDir = out.clone().applyQuaternion(bQ.clone().invert())
        gripAt = hand.worldToLocal(fist.clone())
      }
      out.copy(gripDir).applyQuaternion(bQ)
      fist.copy(gripAt!)
      hand.localToWorld(fist)
      return out
    }
    const carry = (g: Group, k: number) => {
      root.updateWorldMatrix(true, false)
      root.getWorldQuaternion(rQ)
      cDir.set(CARRY[0]! * handSide, CARRY[1]!, CARRY[2]!).normalize().applyQuaternion(rQ)
      // the forearm, elbow to wrist: in a chop the axe goes on along it
      cFwd.copy(at(hand)).sub(at(fore)).normalize()
      cDir.lerp(cFwd, k).normalize()
      // turn the wrist so the handle in the fist points there, and the knuckles (the edge) face the way an axe swings:
      // square to the handle, turning about his side-to-side axis. Upright it faces forward, laid forward it faces
      // down, so a blow always lands edge-first and the axe never twists in his palm
      handle(cSide)
      hZ.copy(fist).sub(at(hand)).addScaledVector(cSide, -tmp.copy(fist).sub(at(hand)).dot(cSide)).normalize()
      hY.crossVectors(hZ, cSide)
      hM.makeBasis(cSide, hY, hZ)
      hQ.setFromRotationMatrix(hM)
      hX.set(1, 0, 0).applyQuaternion(rQ)
      hZ.crossVectors(hX, cDir)
      if (hZ.lengthSq() < 0.04) hZ.set(0, 0, 1).applyQuaternion(rQ)
      hZ.addScaledVector(cDir, -hZ.dot(cDir)).normalize()
      hY.crossVectors(hZ, cDir)
      hM.makeBasis(cDir, hY, hZ)
      cQ.setFromRotationMatrix(hM).multiply(hQ.invert())
      hand.getWorldQuaternion(bQ)
      bQ.premultiply(cQ)
      fore.getWorldQuaternion(cQ)
      hand.quaternion.copy(cQ.invert().multiply(bQ))
      hand.updateWorldMatrix(false, true)
      // and put the axe in the fist: grip at the fist, its middle further up the handle, edge facing the way the knuckles point
      handle(hX)
      hZ.copy(fist).sub(at(hand)).addScaledVector(hX, -tmp.copy(fist).sub(at(hand)).dot(hX)).normalize()
      hY.crossVectors(hZ, hX)
      hM.makeBasis(hX, hY, hZ)
      hQ.setFromRotationMatrix(hM)
      if (CARRY[3]) hQ.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), CARRY[3]!))
      const len = (g.userData.len as number) * root.getWorldScale(tmp).x
      fist.addScaledVector(hX, len * ((g.userData.grip as number | null) ?? GRIPAT)).addScaledVector(hY, PALM * len)
      hand.getWorldQuaternion(bQ)
      g.quaternion.copy(bQ.invert().multiply(hQ))
      g.position.copy(hand.worldToLocal(fist))
    }

    const man: Man = {
      root,
      get axe() { return axes[gearNow.axe] ?? axes[0]! },
      update(dt) {
        if (biteT > 0) { biteT -= dt; dt *= 0.15 }
        // knocked back by the bear's paw, then straight back into his run
        if (staggerT > 0) staggerT -= dt
        if (swingLeft > 0) {
          swingLeft -= dt
          // after the blow: back to the run, or to standing if he is waiting (at a hive)
          if (swingLeft <= 0 && idling) only([idleA], 0.15)
          else if (swingLeft <= 0) { chopUp.fadeOut(0.12); spinUp.fadeOut(0.12); const up = legs()[1]!; up.reset(); up.time = legs()[0]!.time; up.setEffectiveWeight(1); up.fadeIn(0.12).play() }
        }
        if (slideOn !== sliding) {
          sliding = slideOn
          if (sliding) { slide.reset(); slide.time = 0.22; slide.timeScale = 1.4; only([slide], 0.04) } else startRun(0.15)
        }
        if (bonkT >= 0) {
          bonkT += dt
          const k = bonkT, h = helmets[gearNow.helmet]
          if (h) { h.position.y = h.userData.y + (k * 3.2 - k * k * 6) / h.userData.ws; h.rotation.x = h.userData.rx - k * 9 }
          if (bonkT > 0.6) { bonkT = -1; if (h) { h.position.y = h.userData.y; h.rotation.x = h.userData.rx; if (bonkLast) h.visible = false } }
        }
        mixer.update(dt)
        // the clips leave the hand open; close the right fist round the axe handle
        for (const b of fingers) b.quaternion.multiply(curl)
        if (!held && !idling && swingLeft <= 0 && staggerT <= 0) untwist()
        // knocked back by the paw: he rears back with his arms flung up, still running, then gathers himself
        if (staggerT > 0 && !held) {
          const k = Math.sin(Math.PI * (1 - staggerT / STAGGER))
          lean(bones.Spine1 ?? bones.Spine!, -0.6 * k)
          lean(bones.RightArm!, -1.4 * k)
          if (bones.LeftArm) lean(bones.LeftArm, -1.4 * k)
        }
        // a real wood-splitter's blow on top of the clip: he leans back and heaves the axe high over his head,
        // then throws his whole back into it and brings it down hard (?heave=back,raise,forward,strike)
        if (swingLeft > 0 && chopUp.getEffectiveWeight() > 0.3) {
          const p = 1 - swingLeft / swingDur
          const up = Math.exp(-(((p - 0.42) / 0.2) ** 2)), down = Math.exp(-(((p - 0.76) / 0.14) ** 2))
          lean(bones.Spine1 ?? bones.Spine!, HEAVE[0]! * up + HEAVE[2]! * down)
          lean(bones.RightArm!, HEAVE[1]! * up + HEAVE[3]! * down)
          if (bones.LeftArm) lean(bones.LeftArm, 0.6 * HEAVE[1]! * up + 0.6 * HEAVE[3]! * down)
        }
        const chopping = chopUp.getEffectiveWeight() + spinUp.getEffectiveWeight() > 0.3 && swingLeft > 0
        chopK += ((held || chopping ? 1 : 0) - chopK) * Math.min(1, dt * 14)
        { const a = axes[gearNow.axe]; if (a) carry(a, chopK) }
      },
      run(speed) {
        speedNow = speed
        if (!airborne) for (const a of legs()) a.timeScale = stride(speed)
      },
      swing(dur) {
        const spinNow = chopN++ % 5 === 4
        swingLeft = (dur ?? SWING) * (spinNow ? 1.6 : 1)
        swingDur = swingLeft
        // standing (at a hive), the idle clip would average the blow away: swap it for its legs alone, and take a
        // full, slower heave over the head (there is no log rushing up to time it to)
        if (idling) { only([idleLower], 0.05); swingLeft = Math.max(swingLeft, 0.62); swingDur = swingLeft }
        else legs()[1]!.fadeOut(0.04)
        const a = spinNow ? spinUp : chopUp, other = spinNow ? chopUp : spinUp
        if (other.isRunning()) other.fadeOut(0.04)
        a.reset()
        a.timeScale = a.getClip().duration / swingLeft
        a.setEffectiveWeight(1)
        a.fadeIn(0.06).play()
      },
      // the jump clip stretched over the whole time in the air: no frozen end pose to glide in before he lands
      // a running leap: the stride carries on through the air, slowed right down, with a touch of the jump clip's
      // tuck on top; so there is no frozen pose to glide in, and on landing the legs simply speed up again
      jump(air) {
        held = false; swingLeft = 0; airborne = true
        if (!sliding) startRun(0.05)
        jump.reset(); jump.timeScale = air ? jumpClip.duration / air : 1.4
        jump.enabled = true; jump.setEffectiveWeight(LEAP[1]!); jump.play()
        for (const a of legs()) a.timeScale = stride(speedNow) * LEAP[0]!
      },
      land() {
        held = false; sliding = slideOn = false; airborne = false
        if (jump.isScheduled()) jump.fadeOut(0.08)
        // a blow under way (the one that cut the hive down) finishes over the legs as they start to run
        if (swingLeft > 0) {
          const ch = spinUp.getEffectiveWeight() > chopUp.getEffectiveWeight() ? spinUp : chopUp
          idling = false; fast = speedNow > 4.5
          only([legs()[0]!, ch], 0.08)
          for (const a of legs()) a.timeScale = stride(speedNow)
        } else startRun(0.06)
      },
      die(why) {
        held = true
        swingLeft = 0
        // the tree: arms up over his head (the cheer's raised fists, held), then the renderer flattens him
        const k = why === 'tree' ? 'cover' : why === 'gap' || why === 'rot' || why === 'beaver' ? 'fall' : why === 'spill' || why === 'swing' || why === 'branch' || why === 'pile' || why === 'ironrun' || why === 'barrel' || why === 'bear' || why === 'rolltree' || why === 'seesaw' ? 'knock'
          : why === 'bees' || why === 'hive' ? 'bees' : why === 'iron' ? 'stun' : 'trip'
        const a = deaths[k]!
        a.reset(); a.timeScale = k === 'trip' ? 2.3 : k === 'stun' ? 1.3 : k === 'cover' ? 0.15 : k === 'knock' ? 1.1 : 1.2
        if (k === 'cover') a.time = 1.25
        // blended in over a moment, not snapped: in the slow replay a snap reads as a jump in his pose
        only([a], 0.22)
      },
      bite() { biteT = 0.06 },
      idle() { swingLeft = 0; sliding = slideOn = false; idling = true; idleA.reset(); only([idleA], 0.25) },
      dress(g) {
        gearNow = { axe: MathUtils.clamp(g.axe, -1, 4), helmet: MathUtils.clamp(g.helmet, -1, 4), boots: MathUtils.clamp(g.boots, 0, 4) }
        bonkT = -1
        axes.forEach((a, i) => { a.visible = i === gearNow.axe })
        helmets.forEach((h, i) => { if (h) { h.visible = i === gearNow.helmet; h.position.y = h.userData.y; h.rotation.x = h.userData.rx } })
        bootOn.value = gearNow.boots > 0 ? 1 : 0
        bootU.value.set(['#38383c', '#38383c', '#3f7a2c', '#9a5228', '#1d1b1b'][gearNow.boots]!)
      },
      wear(shirt, pants) { shirtU.value.set(shirt); pantsU.value.set(pants) },
      slide(on) { slideOn = on },
      bonk(last) { bonkT = 0; bonkLast = last },
    }
    // the shoulder line's turn (degrees) and tilt, for the capture tools
    const tw = () => { const l = at(bones.LeftArm!), r = at(bones.RightArm!); return `tw:${(Math.atan((r.z - l.z) / (r.x - l.x)) * 57.3).toFixed(1)} tl:${(Math.atan2(r.y - l.y, Math.hypot(r.x - l.x, r.z - l.z)) * 57.3).toFixed(1)}` }
    ;(man as Man & { probe(): unknown }).probe = () => tw() + ' ' + all.filter((x) => x.isScheduled()).map((x) => `${x.getClip().name}:${x.getEffectiveWeight().toFixed(2)}${x.paused ? 'P' : ''}@${x.timeScale.toFixed(2)}`).join(' ')
    ;(man as Man & { stagger(): void }).stagger = () => { swingLeft = 0; staggerT = STAGGER }
    ;(man as Man & { helmet(): Object3D | null }).helmet = () => helmets[gearNow.helmet] ?? null
    ;(man as Man & { cheer(): void }).cheer = () => { held = true; swingLeft = 0; const a = cheers[cheerN++ % cheers.length]!; a.reset(); only([a], 0.2) }
    man.dress(gearNow)
    return man
  }
}
