// The treetop walkway, drawn with three.js. Reads the run, never changes it. Logic x is mirrored (three.js looks down +z with +x to the left).
import {
  ACESFilmicToneMapping, AdditiveBlending, AmbientLight, BackSide, BoxGeometry, CircleGeometry, Color, IcosahedronGeometry, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Fog,
  Group, HemisphereLight, MathUtils, PMREMGenerator, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, Object3D, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, BufferGeometry, Float32BufferAttribute, Quaternion, Scene, ShaderMaterial,
  SphereGeometry, SRGBColorSpace, Vector3, WebGLRenderer, ExtrudeGeometry, LatheGeometry, Vector2, Shape as Outline, type Material, type Texture,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { levels, rng, ROLLTREE_FALL, SEESAW_FLIGHT } from '../logic/levels.ts'
import { baitX, bodyHeight, jumpV, BRANCH_LOW, BRANCH_HIGH, dropUnder, HALF, HIVE_HIT, hivePhase, LANE_W, laneBit, LOW, SPILL_ROLL, SWING_PIVOT, SWING_ROPE, swingPos, TREE_CRUSH, TREE_LEN, treeFall, type ObState, type Run } from '../logic/run.ts'
import { barkTexture, birchTexture, boardTexture, crackTexture, glowTexture, mistTexture, ringsTexture, shaftTexture, signTexture } from './textures.ts'
import type { Man } from './hero.ts'
import { debugParams } from '../../debug.ts'
import { loadLumberjack } from './lumberjack.ts'
import { loadKit, type KitName, type Piece } from './kit.ts'
import { Post } from './post.ts'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { t } from '../../i18n/index.ts'
import { themeFor, trackFor, type Crown, type Drift, type Theme } from './themes.ts'

/** The charging bear: its height (m), and the turn that faces the Meshy model down the walkway at you. */
const BEAR_H = 1.45, BEAR_YAW = Math.PI
/** How long the bear's strike shot lasts, in game time (it plays in slow motion). */
export const BEAR_SHOT = 0.5
/** The bear's strike shot in real seconds: the run stands still while the strike plays out slowly (STRIKE_SPEED). */
export const STRIKE = 1.6, STRIKE_SPEED = 0.35
/** The beaver: its height (m), and the turn that points the Meshy model's head down the walkway at you. */
const BEAVER_H = 0.75, BEAVER_YAW = -Math.PI / 2
/** The pieces of an axe the bear snaps in two. */
const AXE_STEEL = new MeshLambertMaterial({ color: '#a7b0ba' }), AXE_WOOD = new MeshLambertMaterial({ color: '#8a5a2b' })

const X = (x: number) => -x
const SIDE = debugParams.has('side')
const CLOSE = debugParams.has('close')
/** Capture only (?cover): a low camera in front of him and to one side, for the store picture. */
const COVER = debugParams.has('cover')
const NOSHAFTS = debugParams.has('noshafts')
const UP = new Vector3(0, 1, 0)
/** Spill: the free lane and the blocked lane next to it, whose top log rolls over. */
const spillLanes = (lanes: number) => {
  const to = [-1, 0, 1].find((l) => !(lanes & laneBit(l))) ?? 0
  const from = to === 0 ? (lanes & 4 ? 1 : -1) : 0
  return { to, from }
}

const BEES = 28
/** The rolling barrel's radius (its hit height in run.ts is a little above twice this). */
const BARREL_R = 0.36

/** Four little yellow stars that circle a dazed head. */
function dizzyStars(): Group {
  const shape = new Outline()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.035 : 0.08
    if (i) shape.lineTo(Math.sin(a) * r, Math.cos(a) * r); else shape.moveTo(0, r)
  }
  const geo = new ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false }).translate(0, 0, -0.01)
  const mat = new MeshBasicMaterial({ color: '#ffd23f' })
  const g = new Group()
  for (let i = 0; i < 4; i++) {
    const st = new Mesh(geo, mat)
    const a = (i / 4) * Math.PI * 2
    st.position.set(Math.cos(a) * 0.3, Math.sin(a * 2) * 0.04, Math.sin(a) * 0.3)
    st.rotation.y = -a
    g.add(st)
  }
  return g
}

/** Cartoon bees for the close-up: a striped yellow-and-black body with a black head and sting, and a pair of see-through wings. */
function beeSwarm(n: number): { body: InstancedMesh; wings: InstancedMesh } {
  const body = new SphereGeometry(1, 12, 9).scale(0.042, 0.038, 0.06)
  const pos = body.attributes.position!
  const cols: number[] = []
  const yellow = new Color('#ffb300'), black = new Color('#140f08')
  for (let i = 0; i < pos.count; i++) {
    // two black bands round a yellow body
    const z = pos.getZ(i) / 0.06
    const band = (z > -0.5 && z < -0.18) || (z > 0.12 && z < 0.42)
    const c = band ? black : yellow
    cols.push(c.r, c.g, c.b)
  }
  body.setAttribute('color', new Float32BufferAttribute(cols, 3))
  const dark = (g: BufferGeometry) => { g.setAttribute('color', new Float32BufferAttribute(new Float32Array(g.attributes.position!.count * 3).fill(0.008), 3)); return g }
  const head = dark(new SphereGeometry(0.028, 8, 6).translate(0, 0.004, 0.062))
  const sting = dark(new ConeGeometry(0.008, 0.03, 5).rotateX(-Math.PI / 2).translate(0, 0, -0.07))
  const geo = mergeGeometries([body.toNonIndexed(), head.toNonIndexed(), sting.toNonIndexed()])!
  const bodies = new InstancedMesh(geo, new MeshLambertMaterial({ vertexColors: true }), n)
  const wing = new CircleGeometry(1, 10).scale(0.05, 0.028, 1).rotateX(-Math.PI / 2)
  const pair = mergeGeometries([wing.clone().translate(0.045, 0, -0.005).rotateY(0.3), wing.clone().translate(-0.045, 0, -0.005).rotateY(-0.3)])!
  const wings = new InstancedMesh(pair, new MeshBasicMaterial({ color: '#eaf6ff', transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false }), n)
  bodies.frustumCulled = wings.frustumCulled = false
  return { body: bodies, wings }
}

/** Mix of two colours, as a CSS hex string. */
function mixColor(a: string, b: string, k: number): string { return '#' + new Color(a).lerp(new Color(b), k).getHexString() }

/** One crown shape per kind of tree, about 2.5 units tall and 1 wide (instances scale it). */
function crownGeometry(kind: Crown): BufferGeometry {
  switch (kind) {
    case 'round':
    case 'blossom':
      return mergeGeometries([
        new SphereGeometry(0.75, 8, 6).translate(0, 0.9, 0),
        new SphereGeometry(0.6, 8, 6).translate(0.35, 1.5, 0.1),
        new SphereGeometry(0.55, 8, 6).translate(-0.35, 1.6, -0.1),
        new SphereGeometry(0.5, 8, 6).translate(0, 2.05, 0),
      ])!
    case 'willow':
      return mergeGeometries([
        new SphereGeometry(0.8, 8, 6).translate(0, 1.8, 0),
        new ConeGeometry(0.95, 1.6, 8, 1, true).translate(0, 0.9, 0),
      ])!
    case 'rock':
      return mergeGeometries([new CylinderGeometry(0.55, 1, 2.55, 7).translate(0, 1.27, 0), new ConeGeometry(0.6, 0.5, 7).translate(0, 2.8, 0)])!
    case 'snowpine':
    case 'pine':
    default:
      return mergeGeometries([
        new ConeGeometry(1, 1.1, 7).translate(0, 0.55, 0),
        new ConeGeometry(0.8, 1.0, 7).translate(0, 1.15, 0),
        new ConeGeometry(0.58, 0.9, 7).translate(0, 1.7, 0),
        new ConeGeometry(0.36, 0.7, 7).translate(0, 2.2, 0),
      ])!
  }
}

interface ObView {
  root: Group
  parts: Object3D[]
  swarm?: Group
}

interface Chip { mesh: Mesh; v: Vector3; spin: Vector3; life: number }

/** The pine on the coins: a paler, brighter gold than the coin. */
export const COIN_PINE = new MeshStandardMaterial({ color: '#ffe27a', roughness: 0.3, metalness: 0.6, emissive: '#a87a08', emissiveIntensity: 0.65 })

/** A gold coin: a raised rim round a sunken face, and a little pine standing out on both faces. */
export function coinGeometry(): BufferGeometry {
  const R = 0.31
  const profile = [[0, 0.028], [R * 0.74, 0.028], [R * 0.8, 0.046], [R * 0.97, 0.046], [R, 0.03], [R, -0.03], [R * 0.97, -0.046], [R * 0.8, -0.046], [R * 0.74, -0.028], [0, -0.028]]
  const disc = new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 28).rotateX(Math.PI / 2).toNonIndexed()
  // the pine: three tiers and a trunk
  const pine = new Outline()
  pine.moveTo(0, 0.17)
  for (const [w, y] of [[0.07, 0.09], [0.035, 0.09], [0.1, 0.0], [0.05, 0.0], [0.13, -0.1]] as const) pine.lineTo(w, y)
  pine.lineTo(0.03, -0.1); pine.lineTo(0.03, -0.16); pine.lineTo(-0.03, -0.16); pine.lineTo(-0.03, -0.1)
  for (const [w, y] of [[-0.13, -0.1], [-0.05, 0.0], [-0.1, 0.0], [-0.035, 0.09], [-0.07, 0.09]] as const) pine.lineTo(w, y)
  pine.lineTo(0, 0.17)
  const front = new ExtrudeGeometry(pine, { depth: 0.03, bevelEnabled: false }).translate(0, 0, 0.018)
  const back = front.clone().rotateY(Math.PI)
  // two groups: the coin (gold) and the pine (a brighter gold, so it reads on the face)
  const g = mergeGeometries([disc, mergeGeometries([front, back])!], true)!
  g.computeVertexNormals()
  return g
}

export class World {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(55, 1, 0.1, 500)
  private sun = new DirectionalLight('#ffe2b8', 2.4)
  private level = new Group()
  private views: ObView[] = []
  private man!: Man
  private makeMan!: () => Man
  private kit!: Record<KitName, Piece>
  private quality = 1
  /** The glow and the colour grade (null on slow phones: straight to the screen). */
  private post: Post | null = null
  private sunDisc!: Mesh
  private shafts: Mesh[] = []
  private shaftPower = 0
  /** The bear's strike shot runs until this time (world time). */
  private bearShot = -1
  private bearShotSide = 1
  private inShot = false
  private plain = false
  private mats!: Record<string, Material>
  private tex!: Record<string, Texture>
  private chips: Chip[] = []
  private chipGeo = new BoxGeometry(1, 1, 1)
  private shake = 0
  private camPos = new Vector3()
  private snap = true
  private mist: Mesh[] = []
  private leaves: Mesh[] = []
  private time = 0
  /** Per obstacle: how long after the chop the axe lands on that log; blows still to land. */
  private chopLead: number[] = []
  private chopAt: { at: number; streak: number }[] = []
  private coins: InstancedMesh | null = null
  private coinM = new Matrix4()
  private coinQ = new Quaternion()

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    // soft light from all round (a neutral studio), so metal, wood and fur get highlights and the shade is never flat
    const pmrem = new PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.2
    pmrem.dispose()
    this.post = new Post(this.renderer, this.scene, this.camera)
    // ?nopost: the plain picture, for comparing
    if (debugParams.has('nopost')) { this.post = null; this.scene.environment = null; this.plain = true }
  }

  async load(): Promise<void> {
    ;[this.makeMan, this.kit] = await Promise.all([loadLumberjack(), loadKit()])
    this.tex = { crack: crackTexture(), board: boardTexture(), birch: birchTexture(), bark: barkTexture(), mist: mistTexture(), rings: ringsTexture(), sign: signTexture(t('finish')) }
    const bark = this.tex.bark.clone(); bark.repeat.set(2, 14); bark.needsUpdate = true
    const stringer = this.tex.bark.clone(); stringer.repeat.set(1, 30); stringer.needsUpdate = true
    this.mats = {
      board: new MeshStandardMaterial({ map: this.tex.board, roughness: 0.85 }),
      beam: new MeshStandardMaterial({ map: stringer, color: '#b98a66', roughness: 0.9 }),
      post: new MeshStandardMaterial({ color: '#6e4126', roughness: 0.85 }),
      rope: new MeshStandardMaterial({ color: '#d8b27a', roughness: 1 }),
      trunk: new MeshStandardMaterial({ map: bark, roughness: 0.95 }),
      birch: new MeshStandardMaterial({ map: this.tex.birch, roughness: 0.7 }),
      rings: new MeshStandardMaterial({ map: this.tex.rings, roughness: 0.8 }),
      iron: new MeshStandardMaterial({ color: '#5d6a7a', roughness: 0.3, metalness: 0.85, emissive: '#1a2533' }),
      ironBand: new MeshStandardMaterial({ color: '#2c333d', roughness: 0.4, metalness: 0.9 }),
      pileBark: new MeshStandardMaterial({ map: this.tex.bark, color: '#c89a72', roughness: 0.95 }),
      fur: new MeshStandardMaterial({ color: '#6b4426', roughness: 1 }),
      furDark: new MeshStandardMaterial({ color: '#3e2716', roughness: 1 }),
      snout: new MeshStandardMaterial({ color: '#b08a62', roughness: 0.9 }),
      nose: new MeshStandardMaterial({ color: '#141010', roughness: 0.5 }),
      breath: new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false }),
      tooth: new MeshStandardMaterial({ color: '#f6efd8', roughness: 0.5 }),
      shroom: new MeshStandardMaterial({ color: '#f4efe6', roughness: 0.8 }),
      leaf: new MeshLambertMaterial({ color: '#ffffff', flatShading: true }),
      hive: new MeshStandardMaterial({ color: '#e7a92b', roughness: 0.6 }),
      hiveBand: new MeshStandardMaterial({ color: '#9a5a14', roughness: 0.7 }),
      honey: new MeshStandardMaterial({ color: '#ffb31a', roughness: 0.2, emissive: '#5a3000' }),
      lantern: new MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffae3a', emissiveIntensity: 1.4 }),
      chip: new MeshStandardMaterial({ color: '#f3e7cf', roughness: 0.8 }),
      chipDark: new MeshStandardMaterial({ color: '#3a3330', roughness: 0.8 }),
      wood: new MeshStandardMaterial({ color: '#e2b46a', roughness: 0.75 }),
      sign: new MeshStandardMaterial({ map: this.tex.sign, roughness: 0.8 }),
      rot: new MeshStandardMaterial({ map: this.tex.crack, color: '#8f9a6a', roughness: 1 }),
      leafGreen: new MeshLambertMaterial({ color: '#3f8a3a', flatShading: true }),
      rotHint: new MeshStandardMaterial({ map: this.tex.crack, color: '#b8b48c', roughness: 1 }),
      rim: new MeshBasicMaterial({ color: '#2a1a10' }),
      stone: new MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }),
      logDeck: new MeshStandardMaterial({ map: this.tex.bark, color: '#ffffff', roughness: 0.9 }),
      dust: new MeshBasicMaterial({ color: '#fff3dc', transparent: true, opacity: 0.8 }),
      gold: new MeshStandardMaterial({ color: '#ffc63a', roughness: 0.24, metalness: 0.85, emissive: '#8a5a00', emissiveIntensity: 0.45 }),
    }
    this.buildSky()
    this.applyTheme(themeFor(0), 1)
  }

  // ---------- surroundings: sky, light, forest, mist and what drifts in the air, set per level by its theme ----------
  private skyU!: { top: { value: Color }; mid: { value: Color }; bottom: { value: Color } }
  private hemi = new HemisphereLight('#cfe3ff', '#6b4a2b', 1.35)
  private floor!: Mesh
  private env = new Group()
  private drift: Drift = 'leaves'
  private themeKey = ''
  /** How far the forest and its floor run (the level's length; set by build). */
  private envLen = 260
  private theme: Theme = themeFor(0)
  private wasMenu = false
  private heldFor = 0
  private standing = false
  private clouds: InstancedMesh | null = null
  private cloudSeeds: { x: number; y: number; z: number; s: number }[] = []
  private birds: Mesh[] = []
  private punch = 0
  private flung: { o: Object3D; v: Vector3; w: Vector3; life: number }[] = []
  private redressAt = -1
  private slashes: { o: Mesh; life: number }[] = []
  /** Slowed time since the run ended, and the bees that come for him. */
  private deathT = 0
  private replayT = 0
  private dizzy: Group | null = null
  private rotMesh: { mesh: InstancedMesh; mats: Matrix4[] } | null = null
  private sneakMesh: { mesh: InstancedMesh; mats: Matrix4[] } | null = null
  private deathSwarm: { body: InstancedMesh; wings: InstancedMesh } | null = null
  private fill = new DirectionalLight('#fff4e6', 0.6)
  private clothes: [string, string] = ['#c8231b', '#2f4a6b']

  private buildSky(): void {
    const s = this.scene
    s.fog = new Fog('#f2dcb6', 30, 170)
    this.skyU = { top: { value: new Color() }, mid: { value: new Color() }, bottom: { value: new Color() } }
    const sky = new Mesh(
      new SphereGeometry(400, 24, 12),
      new ShaderMaterial({
        side: BackSide, depthWrite: false, fog: false,
        uniforms: this.skyU,
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.15 ? mix(mid, top, clamp((h-0.15)/0.6,0.0,1.0)) : mix(bottom, mid, clamp((h+0.05)/0.2,0.0,1.0)); gl_FragColor = vec4(c,1.0); }',
      }),
    )
    sky.renderOrder = -1
    s.add(sky, this.hemi)
    // the sun itself, a soft disc in the sky the glow picks up, and shafts of its light slanting down between the
    // trees beside the walkway (both follow him along)
    this.sunDisc = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, fog: false, blending: AdditiveBlending }))
    this.sunDisc.renderOrder = -1
    s.add(this.sunDisc)
    const shaft = shaftTexture()
    for (let k = 0; k < 6; k++) {
      const m = new Mesh(new PlaneGeometry(3.5, 26), new MeshBasicMaterial({ map: shaft, transparent: true, opacity: 0.1, depthWrite: false, fog: false, blending: AdditiveBlending, side: DoubleSide }))
      m.userData.k = k
      this.shafts.push(m)
      s.add(m)
    }
    s.add(new AmbientLight('#ffffff', 0.25))
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    const sc = this.sun.shadow.camera
    sc.left = -9; sc.right = 9; sc.top = 12; sc.bottom = -8; sc.near = 1; sc.far = 50
    this.sun.shadow.bias = -0.0008
    s.add(this.sun, this.sun.target, this.fill, this.fill.target)

    // mist layers below the walkway
    for (const [y, a, rep] of [[-6, 0.45, 4], [-12, 0.7, 5], [-20, 0.95, 6]] as const) {
      const t = this.tex.mist.clone(); t.repeat.set(rep, rep * 3); t.needsUpdate = true
      const mesh = new Mesh(new PlaneGeometry(260, 520), new MeshBasicMaterial({ color: '#fff5e8', alphaMap: t, transparent: true, opacity: a, depthWrite: false }))
      mesh.rotation.x = -Math.PI / 2
      mesh.position.set(0, y, 150)
      mesh.userData.alpha = a
      this.mist.push(mesh)
      s.add(mesh)
    }
    this.floor = new Mesh(new PlaneGeometry(600, 900), new MeshBasicMaterial({ color: '#efe0c4' }))
    this.floor.rotation.x = -Math.PI / 2
    this.floor.position.set(0, -30, 150)
    s.add(this.floor, this.env)
    s.add(this.level)
  }

  /** Dresses the scene for a level: colours and light, then a new forest and drift when the place changed. */
  private applyTheme(th: Theme, seed: number): void {
    this.theme = th
    const s = this.scene
    const fog = s.fog as Fog
    fog.color.set(th.horizon); fog.near = th.fogNear; fog.far = th.fogFar
    s.background = new Color(th.horizon)
    this.skyU.top.value.set(th.top); this.skyU.mid.value.set(th.mid); this.skyU.bottom.value.set(th.horizon)
    this.hemi.color.set(th.skyLight); this.hemi.groundColor.set(th.groundLight)
    this.sun.color.set(th.sun); this.sun.intensity = th.sunPower
    this.sun.userData.dir = new Vector3(th.sunSide * 10, 4 + th.sunHigh * 14, -6)
    // the grade follows the light: golden when the sun is low, cool and darker at the edges at night
    const night = MathUtils.clamp((1.8 - th.sunPower) / 0.7, 0, 1)
    const warm = MathUtils.clamp((0.8 - th.sunHigh) / 0.5, 0, 1) * (1 - night)
    this.post?.look(0.35 + warm * 0.65, night, 0.4 + warm * 0.15 + night * 0.25)
    this.scene.environmentIntensity = 0.2 * (1 - night * 0.6)
    ;(this.sunDisc.material as MeshBasicMaterial).color.set(th.sun).multiplyScalar(night > 0.5 ? 0.35 : 0.7)
    for (const m of this.shafts) (m.material as MeshBasicMaterial).color.set(th.sun)
    // shafts only where there is a forest for the light to fall through, strongest with the sun low
    this.shaftPower = this.plain || NOSHAFTS ? 0 : (1 - night) * (0.5 + warm * 0.5) * (th.crown === 'rock' ? 0.4 : 1)
    for (const m of this.mist) {
      const mat = m.material as MeshBasicMaterial
      mat.color.set(th.mist)
      mat.opacity = Math.min(1, (m.userData.alpha as number) * th.mistAlpha)
    }
    ;(this.floor.material as MeshBasicMaterial).color.set(th.floor)
    ;(this.mats.board as MeshStandardMaterial).color.set(th.planks)
    ;(this.mats.rot as MeshStandardMaterial).color.set(new Color('#8f9a6a').multiply(new Color(th.planks)))
    ;(this.mats.rope as MeshStandardMaterial).color.set(th.rope)
    ;(this.mats.post as MeshStandardMaterial).color.set(th.post)
    ;(this.mats.lantern as MeshStandardMaterial).emissiveIntensity = th.lanterns
    const key = `${th.key}:${seed}:${this.envLen}`
    if (key === this.themeKey) return
    this.themeKey = key

    // a new forest
    s.remove(this.env)
    this.env.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); if ((o as InstancedMesh).isInstancedMesh) (o as InstancedMesh).dispose() } })
    this.env = new Group()
    s.add(this.env)
    this.leaves = []
    const r = rng(seed)
    const crown = crownGeometry(th.crown)
    // the far forest and the hills run past the finish too (longer for the long endless legs)
    const span = this.envLen + 140
    const N = Math.round(260 * th.density * Math.max(1, span / 400))
    const crowns = new InstancedMesh(crown, new MeshLambertMaterial({ color: '#ffffff', flatShading: true }), N)
    const trunks = new InstancedMesh(new CylinderGeometry(0.1, 0.16, 1, 6).translate(0, 0.5, 0), new MeshLambertMaterial({ color: th.trunk }), N)
    const m = new Matrix4(), q = new Quaternion(), col = new Color()
    const rocky = th.crown === 'rock'
    for (let i = 0; i < N; i++) {
      const side = r() < 0.5 ? -1 : 1
      // the procedural crowns are only the far forest now; the Meshy trees stand near the path
      const far = true
      const x = side * (34 + r() * 60)
      const z = -40 + r() * span
      const ax = Math.abs(x)
      const top = far ? 6 + r() * 28 : ax < 11 ? -6 + r() * 5 : ax < 18 ? -3 + r() * 12 : 2 + r() * 20
      const base = -42
      const h = top - base
      // rock pillars are one tall crown; trees a crown on a trunk
      const crownH = rocky ? h : Math.min(h * 0.6, 16 + r() * 8)
      const rad = rocky ? 3 + r() * 5 : crownH * (th.crown === 'round' || th.crown === 'blossom' || th.crown === 'willow' ? 0.3 : 0.2 + r() * 0.06)
      q.setFromAxisAngle(UP, r() * Math.PI * 2)
      m.compose(new Vector3(x, base + h - crownH, z), q, new Vector3(rad, crownH / 2.55, rad))
      crowns.setMatrixAt(i, m)
      crowns.setColorAt(i, col.set(th.crownColors[Math.floor(r() * th.crownColors.length)]!).multiplyScalar(0.85 + r() * 0.3))
      m.compose(new Vector3(x, base, z), q, rocky ? new Vector3(0.001, 0.001, 0.001) : new Vector3(rad * 0.9, h - crownH * 0.7, rad * 0.9))
      trunks.setMatrixAt(i, m)
    }
    this.env.add(crowns, trunks)
    this.nearForest(th, r)

    // rolling hills far out at both sides, so the land below has shape, not one flat floor
    const hillGeo = new IcosahedronGeometry(1, 1)
    const NH = Math.max(40, Math.round(40 * (span + 20) / 520))
    const hills = new InstancedMesh(hillGeo, new MeshLambertMaterial({ color: '#ffffff', flatShading: true }), NH)
    for (let i = 0; i < NH; i++) {
      const side = i % 2 ? 1 : -1
      const z = -60 + (i / NH) * (span + 20) + r() * 20
      const rad = 22 + r() * 30
      m.compose(new Vector3(side * (60 + r() * 70), -34 + r() * 10, z), q.setFromAxisAngle(UP, r() * 6), new Vector3(rad * 1.4, rad * (0.55 + r() * 0.5), rad))
      hills.setMatrixAt(i, m)
      hills.setColorAt(i, col.set(th.crown === 'rock' ? th.crownColors[i % th.crownColors.length]! : mixColor(th.floor, th.crownColors[i % th.crownColors.length]!, 0.55)).multiplyScalar(0.8 + r() * 0.3))
    }
    this.env.add(hills)

    // a few soft clouds drifting high up
    const cloudGeo = mergeGeometries([new IcosahedronGeometry(1, 1), new IcosahedronGeometry(0.75, 1).translate(0.9, -0.15, 0.1), new IcosahedronGeometry(0.7, 1).translate(-0.85, -0.2, -0.1)])!
    const cloudMat = new MeshLambertMaterial({ color: th.key.startsWith('night') ? '#5a6a9a' : '#ffffff', flatShading: true, emissive: th.key.startsWith('night') ? '#101830' : th.horizon, emissiveIntensity: 0.35, fog: false })
    this.clouds = new InstancedMesh(cloudGeo, cloudMat, 14)
    this.cloudSeeds = []
    for (let i = 0; i < 14; i++) this.cloudSeeds.push({ x: (r() - 0.5) * 260, y: 34 + r() * 30, z: 40 + r() * 300, s: 5 + r() * 8 })
    this.env.add(this.clouds)

    // birds circling far off
    const birdGeo = new BufferGeometry()
    birdGeo.setAttribute('position', new Float32BufferAttribute([0, 0, 0, -0.6, 0.15, -0.2, 0, 0, 0.25, 0, 0, 0, 0.6, 0.15, -0.2, 0, 0, 0.25], 3))
    birdGeo.computeVertexNormals()
    this.birds = []
    if (!th.key.startsWith('night'))
      for (let i = 0; i < 5; i++) {
        const b = new Mesh(birdGeo, new MeshBasicMaterial({ color: '#3a3330', side: DoubleSide }))
        b.userData = { cx: (r() - 0.5) * 60, cy: 14 + r() * 10, cz: 60 + r() * 120, rr: 6 + r() * 10, ph: r() * 6 }
        this.birds.push(b)
        this.env.add(b)
      }

    // what drifts near the camera
    this.drift = th.drift
    if (th.drift !== 'none') {
      const small = th.drift === 'snow' || th.drift === 'fireflies' || th.drift === 'dust'
      const geo = small ? new PlaneGeometry(0.07, 0.07) : new PlaneGeometry(0.14, 0.2)
      const glow = th.drift === 'fireflies'
      const mats = th.driftColors.map((c) => (glow ? new MeshBasicMaterial({ color: c, side: DoubleSide }) : new MeshLambertMaterial({ color: c, side: DoubleSide })))
      const n = th.drift === 'snow' ? 90 : th.drift === 'fireflies' ? 40 : 30
      for (let i = 0; i < n; i++) {
        const leaf = new Mesh(geo, mats[i % mats.length])
        leaf.position.set((r() - 0.5) * 14, r() * 8, r() * 40)
        leaf.rotation.set(r() * 6, r() * 6, 0)
        if (glow) leaf.scale.setScalar(1.6)
        this.leaves.push(leaf)
        this.env.add(leaf)
      }
    }
  }

  /** The forest floor beside the path and the Meshy trees, plants and rocks on it, in 40 m chunks so the camera can skip the
   *  ones behind it or beyond the fog. */
  private nearForest(th: Theme, r: () => number): void {
    const rocky = th.crown === 'rock'
    const groundY = rocky ? -7 : -0.95
    const winter = th.crown === 'snowpine'
    // forest floor: grass, fallen leaves, snow or rock, a little of the place's light mixed in
    const soil: Record<Crown, string> = { pine: '#7c9a48', round: '#c08a46', snowpine: '#eef3f7', blossom: '#93b862', rock: '#a3876a', willow: '#6e7c42' }
    const ground = new Color(mixColor(soil[th.crown], th.floor, 0.18))
    for (const side of [-1, 1]) {
      // long enough for the level and the view past its finish
      const len = this.envLen + 160
      const geo = new PlaneGeometry(150, len, 30, Math.ceil(len / 5))
      geo.rotateX(-Math.PI / 2)
      const pos = geo.attributes.position!
      const cols: number[] = []
      const c = new Color()
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i)
        // flat by the path, gently rolling further out
        const out = (lx + 75) / 150
        pos.setY(i, (r() - 0.5) * 0.25 + Math.max(0, out - 0.15) * (r() * 3))
        c.copy(ground).multiplyScalar(0.88 + r() * 0.2)
        cols.push(c.r, c.g, c.b)
      }
      geo.setAttribute('color', new Float32BufferAttribute(cols, 3))
      geo.computeVertexNormals()
      const m = new Mesh(geo, new MeshLambertMaterial({ vertexColors: true, flatShading: true }))
      // x of the plane's inner edge sits just outside the deck
      m.position.set(side * (HALF + 0.35 + 75), groundY, -40 + len / 2)
      m.receiveShadow = true
      this.env.add(m)
    }
    const trees: Record<Crown, KitName[]> = {
      pine: ['pine', 'pine', 'tree_green'], round: ['tree_orange', 'tree_yellow', 'tree_orange'], snowpine: ['pine_snow'],
      blossom: ['tree_blossom', 'tree_blossom', 'tree_green'], rock: ['pine', 'tree_orange'], willow: ['tree_green', 'tree_yellow'],
    }
    const plants: KitName[] = winter ? ['boulder', 'stump', 'pine_snow'] : rocky ? ['boulder', 'boulder', 'bush'] : ['mushrooms', 'fern', 'bush', 'stump', 'boulder', 'fern', 'bush']
    // the forest runs well past the finish, so the last stretch has its background too
    const CH = 40, z0 = -40, z1 = this.envLen + 120
    const lists = new Map<string, { kind: KitName; mats: Matrix4[] }>()
    const add = (kind: KitName, x: number, y: number, z: number, h: number) => {
      const key = `${kind}:${Math.floor((z - z0) / CH)}`
      if (!lists.has(key)) lists.set(key, { kind, mats: [] })
      const q = new Quaternion().setFromAxisAngle(UP, r() * Math.PI * 2)
      lists.get(key)!.mats.push(new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(h, h, h)))
    }
    const many = this.quality
    for (const side of [-1, 1]) {
      // an inner row of big trees close by, an outer row further out
      for (let z = z0; z < z1; z += (11 + r() * 6) / many) add(trees[th.crown][Math.floor(r() * trees[th.crown].length)]!, side * (HALF + 3 + r() * 4), groundY, z, 6 + r() * 3.5)
      for (let z = z0; z < z1; z += (11 + r() * 8) / many) add(trees[th.crown][Math.floor(r() * trees[th.crown].length)]!, side * (HALF + 9 + r() * 14), groundY + 0.3, z, 7 + r() * 5)
      // plants and rocks right by the path
      for (let z = z0; z < z1; z += (4.5 + r() * 3.5) / many) {
        const kind = plants[Math.floor(r() * plants.length)]!
        const h = kind === 'boulder' ? (rocky ? 2 + r() * 3 : 0.9 + r() * 0.9) : kind === 'bush' ? 1.1 + r() * 0.7 : kind === 'stump' ? 0.7 + r() * 0.4 : kind === 'pine_snow' ? 2 + r() * 2 : kind === 'fern' ? 0.9 + r() * 0.5 : 0.75 + r() * 0.4
        add(kind, side * (HALF + 1 + r() * 3), groundY, z, h)
        // a second, smaller one further out now and then
        if (r() < 0.5) add(plants[Math.floor(r() * plants.length)]!, side * (HALF + 4.5 + r() * 6), groundY, z + r() * 3, 0.8 + r() * 0.8)
      }
    }
    for (const { kind, mats } of lists.values()) {
      const p = this.kit[kind]
      const im = new InstancedMesh(p.geo, p.mat, mats.length)
      mats.forEach((mm, i) => im.setMatrixAt(i, mm))
      im.computeBoundingSphere()
      // only the hero and the obstacles cast shadows: the forest would draw every tree a second time
      im.castShadow = false
      im.receiveShadow = true
      this.env.add(im)
    }
  }

  // ---------- per level ----------
  /** Where the top of the lumberjack's head is on screen, in CSS pixels. */
  heroOnScreen(): { x: number; y: number } | null {
    if (!this.man) return null
    const p = this.man.root.position.clone().add(new Vector3(0, 2.2, 0)).project(this.camera)
    const r = this.renderer.domElement.getBoundingClientRect()
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height }
  }

  /** For slow phones, a step at a time, none of which recompiles a shader (that froze the game for seconds on a
   * phone): first the picture finish goes, then fewer pixels, a coarser shadow and a sparser forest from the next
   * level on. Returns false when there is nothing left to drop. */
  lowerQuality(): boolean {
    if (this.post) { this.post = null; return true }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25))
    const sh = this.sun.shadow
    sh.mapSize.set(512, 512)
    sh.map?.dispose()
    sh.map = null
    this.quality = 0.6
    this.themeKey = ''
    return false
  }

  /** The shirt and trousers to put on the lumberjack from the next build on. */
  wear(shirt: string, pants: string): void {
    this.clothes = [shirt, pants]
    this.man?.wear(shirt, pants)
  }

  build(run: Run): void {
    this.wasMenu = false
    const index = run.level.look ?? Math.max(0, levels().indexOf(run.level))
    this.envLen = Math.max(260, run.level.finish)
    this.applyTheme(themeFor(index), 7 + index * 131)
    this.scene.remove(this.level)
    this.level.traverse((o) => { if ((o as InstancedMesh).isInstancedMesh) (o as InstancedMesh).dispose() })
    this.level = new Group()
    this.scene.add(this.level)
    this.views = []
    this.chopLead = []
    this.chopAt = []
    for (const c of this.chips) this.scene.remove(c.mesh)
    this.chips = []
    const lv = run.level
    const gaps = lv.obs.filter((o) => o.kind === 'gap')
    const rots = lv.obs.filter((o) => o.kind === 'rot' || o.kind === 'beaver')
    const inGap = (z: number) => gaps.some((g) => z > g.z && z < g.z + g.len)
    const zStart = -16, zEnd = lv.finish + 14
    const r = rng(lv.place * 31 + lv.obs.length)
    const q = new Quaternion(), col = new Color()

    const track = trackFor(index)
    const deckMat = track === 'stone' ? this.mats.stone : this.mats.board
    const tones = track === 'stone' ? ['#b9b3a6', '#a8a295', '#c6c0b2', '#9d978a'] : track === 'trunk' ? ['#8a5a36', '#7d5232', '#93623c'] : ['#c7865a', '#b87a50', '#d19466', '#a96d46']
    // the deck: boards, slats with gaps, round logs, stone slabs, sleepers, or the flat top of one huge trunk
    const step = { boardwalk: 0.31, rope: 0.44, logs: 0.42, stone: 1.05, rails: 0.62, trunk: 1.4 }[track]
    const depth = { boardwalk: 0.27, rope: 0.3, logs: 0.4, stone: 1.0, rails: 0.5, trunk: 1.4 }[track]
    const thick = { boardwalk: 0.1, rope: 0.07, logs: 0.4, stone: 0.3, rails: 0.14, trunk: 0.2 }[track]
    const deckY = -thick / 2 - 0.02
    const boards: Matrix4[] = [], colors: Color[] = []
    const rotBoards: Matrix4[] = []
    const sneakBoards: Matrix4[] = [], sneakColors: Color[] = []
    for (let z = zStart; z < zEnd; z += step) {
      const zc = z + step / 2
      if (inGap(zc)) continue
      let rotMask = 0
      let sneakMask = 0
      for (const o of rots) if (zc > o.z - depth / 2 && zc < o.z + o.len + depth / 2) { rotMask |= o.lanes; if (o.kind === 'beaver' || o.phase) sneakMask |= o.lanes }
      const yaw = (r() - 0.5) * (track === 'stone' ? 0.06 : 0.025)
      q.setFromAxisAngle(UP, yaw)
      const tone = col.set(tones[Math.floor(r() * tones.length)]!).multiplyScalar(0.9 + r() * 0.2).clone()
      const dy = track === 'stone' ? (r() - 0.5) * 0.04 : 0
      if (!rotMask) {
        boards.push(new Matrix4().compose(new Vector3((r() - 0.5) * 0.08, deckY + dy, zc), q, new Vector3(HALF * 2 - 0.1, thick, depth)))
        colors.push(tone)
      } else {
        for (let l = -1; l <= 1; l++) {
          const w = l === 0 ? LANE_W - 0.03 : LANE_W + 0.18
          const mat = new Matrix4().compose(new Vector3(X(l * (LANE_W + 0.1)), deckY, zc), q, new Vector3(w, thick, depth))
          if (sneakMask & laneBit(l)) { sneakBoards.push(mat); sneakColors.push(tone) }
          else if (rotMask & laneBit(l)) rotBoards.push(mat)
          else { boards.push(mat); colors.push(tone) }
        }
      }
    }
    // round logs lie across the path; everything else is a box
    const boardGeo = track === 'logs' ? new CylinderGeometry(0.5, 0.5, 1, 10).rotateZ(Math.PI / 2) : new BoxGeometry(1, 1, 1)
    const im = new InstancedMesh(boardGeo, track === 'logs' ? this.mats.logDeck : deckMat, boards.length)
    boards.forEach((b, i) => { im.setMatrixAt(i, b); im.setColorAt(i, colors[i]!) })
    im.receiveShadow = true
    this.level.add(im)
    if (rotBoards.length) {
      // before the first broken plank only a hint: a little greyer and greener, with cracks; after it, plainly rotten
      const rm = new InstancedMesh(boardGeo, run.seenRotten ? this.mats.rot : this.mats.rotHint, rotBoards.length)
      rotBoards.forEach((b, i) => rm.setMatrixAt(i, b))
      rm.receiveShadow = true
      this.level.add(rm)
      this.rotMesh = { mesh: rm, mats: rotBoards }
    } else this.rotMesh = null
    if (sneakBoards.length) {
      // the beaver's lane and the disguised rotten planks: plain boards to look at
      const sm = new InstancedMesh(boardGeo, track === 'logs' ? this.mats.logDeck : deckMat, sneakBoards.length)
      sneakBoards.forEach((b, i) => { sm.setMatrixAt(i, b); sm.setColorAt(i, sneakColors[i]!) })
      sm.receiveShadow = true
      this.level.add(sm)
      this.sneakMesh = { mesh: sm, mats: sneakBoards }
    } else this.sneakMesh = null

    // solid spans between gaps, and what holds them up and keeps you on them
    const spans: [number, number][] = []
    let s0 = zStart
    for (const g of [...gaps].sort((a, b) => a.z - b.z)) { spans.push([s0, g.z]); s0 = g.z + g.len }
    spans.push([s0, zEnd])
    const posts: Matrix4[] = [], beams: Matrix4[] = [], ropes: Matrix4[] = [], lanterns: Matrix4[] = [], stones: Matrix4[] = [], steel: Matrix4[] = []
    const ropeAt = (a: Vector3, b: Vector3, thick: number) => {
      const mid = a.clone().add(b).multiplyScalar(0.5)
      const dir = b.clone().sub(a)
      q.setFromUnitVectors(UP, dir.clone().normalize())
      ropes.push(new Matrix4().compose(mid, q.clone(), new Vector3(thick, dir.length(), thick)))
    }
    for (const [a, b] of spans) {
      const L = b - a
      if (L < 0.2) continue
      for (const side of [-1, 1]) {
        const px = X(side * (HALF + 0.05))
        if (track === 'boardwalk' || track === 'logs') {
          // stringers under the deck, posts with rope rails (logs: one low log rail)
          beams.push(new Matrix4().compose(new Vector3(X(side * (HALF - 0.12)), -0.3 - (track === 'logs' ? 0.2 : 0), (a + b) / 2), new Quaternion(), new Vector3(0.32, 0.34, L)))
          let n = 0
          const gapZ = track === 'logs' ? 2.6 : 2.1
          for (let z = a + 0.3; z < b - 0.2; z += gapZ, n++) {
            posts.push(new Matrix4().compose(new Vector3(px, track === 'logs' ? 0.25 : 0.5, z), new Quaternion(), new Vector3(track === 'logs' ? 0.2 : 0.13, track === 'logs' ? 0.7 : 1.24, track === 'logs' ? 0.2 : 0.13)))
            if (n % 3 === 1) lanterns.push(new Matrix4().compose(new Vector3(px, track === 'logs' ? 0.72 : 1.32, z), new Quaternion(), new Vector3(0.18, 0.2, 0.18)))
            if (z + gapZ < b - 0.2) {
              if (track === 'logs') ropeAt(new Vector3(px, 0.55, z), new Vector3(px, 0.55, z + gapZ), 0.16)
              else for (const [y, sag] of [[1.08, 0.09], [0.55, 0.06]] as const) {
                const p1 = new Vector3(px, y, z), p2 = new Vector3(px, y, z + gapZ)
                const mid = p1.clone().add(p2).multiplyScalar(0.5); mid.y -= sag
                ropeAt(p1, mid, 0.045); ropeAt(mid, p2, 0.045)
              }
            }
          }
        } else if (track === 'rope') {
          // a rope bridge: two thick hand ropes, thin hangers down to every second slat, tall posts only at the ends
          const hy = 1.15
          for (let z = a; z < b - 0.01; z += 1.6) {
            const z2 = Math.min(b, z + 1.6)
            ropeAt(new Vector3(px, hy, z), new Vector3(px, hy, z2), 0.07)
            ropeAt(new Vector3(px, -0.06, z), new Vector3(px, -0.06, z2), 0.06)
            ropeAt(new Vector3(px, hy, z), new Vector3(px, -0.06, z + 0.8), 0.025)
          }
          for (const z of [a + 0.2, b - 0.2]) {
            posts.push(new Matrix4().compose(new Vector3(px, 0.2, z), new Quaternion(), new Vector3(0.2, 2.4, 0.2)))
            lanterns.push(new Matrix4().compose(new Vector3(px, 1.5, z), new Quaternion(), new Vector3(0.2, 0.22, 0.2)))
          }
        } else if (track === 'stone') {
          // a stone causeway: kerb blocks along the edges, now and then a pillar going down
          for (let z = a + 0.4; z < b - 0.3; z += 1.3)
            stones.push(new Matrix4().compose(new Vector3(px, 0.08, z), new Quaternion().setFromAxisAngle(UP, (r() - 0.5) * 0.2), new Vector3(0.34, 0.34 + r() * 0.12, 0.9)))
        } else if (track === 'rails') {
          // a forest railway: two steel rails on the sleepers, iron posts with a chain
          steel.push(new Matrix4().compose(new Vector3(X(side * 1.15), 0.06, (a + b) / 2), new Quaternion(), new Vector3(0.1, 0.12, L)))
          for (let z = a + 0.5; z < b - 0.3; z += 3) {
            posts.push(new Matrix4().compose(new Vector3(px, 0.45, z), new Quaternion(), new Vector3(0.09, 1.1, 0.09)))
            if (z + 3 < b - 0.3) {
              const p1 = new Vector3(px, 0.95, z), p2 = new Vector3(px, 0.95, z + 3)
              const mid = p1.clone().add(p2).multiplyScalar(0.5); mid.y -= 0.18
              ropeAt(p1, mid, 0.04); ropeAt(mid, p2, 0.04)
            }
          }
          for (let z = a + 2; z < b - 0.3; z += 9) lanterns.push(new Matrix4().compose(new Vector3(px, 1.05, z), new Quaternion(), new Vector3(0.2, 0.22, 0.2)))
        } else if (track === 'trunk') {
          // the top of one enormous fallen trunk: bark sides curving down, a few broken branch stubs
          for (let z = a + 1; z < b - 0.5; z += 5 + r() * 4)
            if (r() < 0.5) posts.push(new Matrix4().compose(new Vector3(px * 1.05, 0.15, z), new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), side * 0.9), new Vector3(0.22, 1.2, 0.22)))
        }
      }
      if (track === 'boardwalk' || track === 'logs' || track === 'rails')
        for (let z = a + 0.6; z < b - 0.3; z += 2.6)
          beams.push(new Matrix4().compose(new Vector3(0, -0.55 - (track === 'logs' ? 0.2 : 0), z), new Quaternion(), new Vector3(HALF * 2 + 0.6, 0.24, 0.26)))
      if (track === 'stone')
        for (let z = a + 3; z < b - 2; z += 9 + r() * 4)
          stones.push(new Matrix4().compose(new Vector3(0, -11, z), new Quaternion().setFromAxisAngle(UP, r()), new Vector3(3.2, 21.4, 2.4)))
      if (track === 'trunk' && L > 0.5) {
        const body = new Mesh(new CylinderGeometry(3.4, 3.4, L, 20, 1, true), this.mats.trunk)
        body.rotation.x = Math.PI / 2
        body.position.set(0, -3.45, (a + b) / 2)
        body.receiveShadow = true
        this.level.add(body)
        for (const end of [a, b]) {
          const ring = new Mesh(new CircleGeometry(3.4, 20), this.mats.rings)
          ring.position.set(0, -3.45, end)
          ring.rotation.y = end === a ? Math.PI : 0
          this.level.add(ring)
        }
      }
    }
    const inst = (geo: BufferGeometry, mat: Material, list: Matrix4[], shadow = false) => {
      if (!list.length) return
      const mesh = new InstancedMesh(geo, mat, list.length)
      list.forEach((x, i) => mesh.setMatrixAt(i, x))
      mesh.castShadow = shadow
      mesh.receiveShadow = true
      this.level.add(mesh)
    }
    inst(new BoxGeometry(1, 1, 1), this.mats.beam, beams)
    inst(new CylinderGeometry(0.5, 0.5, 1, 8), track === 'rails' ? this.mats.iron : track === 'trunk' ? this.mats.trunk : this.mats.post, posts, true)
    inst(new CylinderGeometry(0.5, 0.5, 1, 5), track === 'rails' ? this.mats.iron : this.mats.rope, ropes)
    inst(new SphereGeometry(0.5, 10, 8), this.mats.lantern, lanterns)
    inst(new BoxGeometry(1, 1, 1), this.mats.stone, stones, true)
    inst(new BoxGeometry(1, 1, 1), this.mats.iron, steel)

    // broken ends at the gaps, with a dark torn edge so a gap reads on every track
    for (const g of gaps) {
      for (const z of [g.z, g.z + g.len]) {
        const rim = new Mesh(new BoxGeometry(HALF * 2, 0.16, 0.12), this.mats.rim)
        rim.position.set(0, -0.05, z)
        this.level.add(rim)
      }
      for (const [z, dir] of [[g.z, 1], [g.z + g.len, -1]] as const) {
        for (let i = 0; i < 3; i++) {
          const b = new Mesh(boardGeo, track === 'logs' ? this.mats.logDeck : deckMat)
          b.scale.set(0.9 + r() * 0.5, 0.08, 0.26)
          b.position.set(X((i - 1) * 1.5 + (r() - 0.5) * 0.5), -0.45, z + dir * 0.1)
          b.rotation.set(dir * (0.9 + r() * 0.5), (r() - 0.5) * 0.5, 0)
          this.level.add(b)
        }
      }
    }

    // big support trees beside the walkway, with a little platform and lantern
    let supportCrown: BufferGeometry | undefined
    let side = 1
    for (let z = 6; z < zEnd - 4; z += 16 + r() * 5) {
      if (track === 'stone' || track === 'trunk' || track === 'rope') break
      if (gaps.some((g) => Math.abs(g.z - z) < 4) || lv.obs.some((o) => o.kind === 'tree' && Math.abs(o.z + 7 - z) < 9)) continue
      const tx = X(side * (HALF + 1.8))
      const trunk = new Mesh(new CylinderGeometry(0.75, 0.95, 56, 12), this.mats.trunk)
      trunk.position.set(tx, -14, z)
      trunk.castShadow = true
      this.level.add(trunk)
      const th = this.theme
      const crown = new Mesh(supportCrown ??= crownGeometry(th.crown === 'rock' ? 'pine' : th.crown), new MeshLambertMaterial({ color: th.crown === 'rock' ? '#3a6e45' : th.crownColors[Math.floor(r() * th.crownColors.length)]!, flatShading: true }))
      crown.position.set(tx, 8.5, z)
      crown.scale.set(3.4, 3.6, 3.4)
      crown.castShadow = true
      this.level.add(crown)
      const deck = new Mesh(new CylinderGeometry(1.6, 1.6, 0.12, 16), this.mats.board)
      deck.position.set(tx, -0.12, z)
      deck.receiveShadow = true
      this.level.add(deck)
      side = -side
    }

    // finish gate
    for (const sx of [-1, 1]) {
      const p = new Mesh(new CylinderGeometry(0.18, 0.2, 3.6, 10), this.mats.post)
      p.position.set(X(sx * (HALF + 0.1)), 1.7, lv.finish)
      p.castShadow = true
      this.level.add(p)
    }
    const beam = new Mesh(new BoxGeometry(HALF * 2 + 1, 0.36, 0.36), this.mats.post)
    beam.position.set(0, 3.5, lv.finish)
    const sign = new Mesh(new PlaneGeometry(2.4, 0.9), this.mats.sign)
    sign.position.set(0, 2.85, lv.finish - 0.2)
    sign.rotation.y = Math.PI
    this.level.add(beam, sign)

    for (const s of run.obs) this.views.push(this.obView(s))

    // coins: one instanced mesh, spun every frame, taken ones shrunk away
    const cs = run.level.coins
    if (cs.length) {
      this.coins = new InstancedMesh(coinGeometry(), [this.mats.gold, COIN_PINE], cs.length)
      this.coins.castShadow = true
      this.level.add(this.coins)
    } else this.coins = null

    this.man = this.makeMan()
    this.man.dress(run.gear)
    this.man.wear(...this.clothes)
    this.level.add(this.man.root)
    this.man.land()
    this.snap = true
    // compile every material of the level now, while the level loads, not when a trap first comes into view
    this.renderer.compile(this.scene, this.camera)
  }

  private obView(s: ObState): ObView {
    const o = s.ob
    const root = new Group()
    root.position.set(0, 0, o.z)
    this.level.add(root)
    const parts: Object3D[] = []
    switch (o.kind) {
      case 'log':
      case 'iron': {
        const mat = o.kind === 'log' ? this.mats.birch : this.mats.iron
        for (const sx of [-1, 1]) {
          const half = new Group()
          const body = new Mesh(new CylinderGeometry(0.38, 0.38, HALF, 16), mat)
          body.rotation.z = Math.PI / 2
          body.castShadow = true
          const end = new Mesh(new CylinderGeometry(0.37, 0.37, 0.02, 16), o.kind === 'log' ? this.mats.rings : this.mats.ironBand)
          end.rotation.z = Math.PI / 2
          end.position.x = sx * HALF / 2
          half.add(body, end)
          if (o.kind === 'iron') for (const bx of [0.35, -0.6]) {
            const band = new Mesh(new CylinderGeometry(0.4, 0.4, 0.1, 16), this.mats.ironBand)
            band.rotation.z = Math.PI / 2
            band.position.x = bx * sx
            half.add(band)
          }
          half.position.set(sx * HALF / 2, 0.38, 0)
          root.add(half)
          parts.push(half)
        }
        break
      }
      case 'branch':
      case 'drop': {
        // a bough across the path, its ends in two trunks; the dropping one hangs on ropes from a beam
        const g = new Group()
        const bough = new Mesh(new CylinderGeometry(0.17, 0.24, 2 * HALF + 1.6, 9), this.mats.trunk)
        bough.rotation.z = Math.PI / 2
        bough.castShadow = true
        g.add(bough)
        const r = rng(Math.round(o.z * 10))
        for (let i = 0; i < 7; i++) {
          const tuft = new Mesh(new SphereGeometry(0.32 + r() * 0.2, 7, 6), this.mats.leafGreen)
          tuft.position.set((r() - 0.5) * 2 * HALF * 1.1, 0.2 + r() * 0.25, (r() - 0.5) * 0.5)
          tuft.scale.y = 0.7
          g.add(tuft)
        }
        g.position.y = (o.kind === 'drop' ? BRANCH_HIGH : BRANCH_LOW) + 0.2
        root.add(g)
        parts.push(g)
        if (o.kind === 'drop') {
          const beam = new Mesh(new BoxGeometry(2 * HALF + 2, 0.22, 0.26), this.mats.post)
          beam.position.y = 5.2
          root.add(beam)
          for (const sx of [-1, 1]) {
            const rope = new Mesh(new CylinderGeometry(0.03, 0.03, 1, 5), this.mats.rope)
            rope.position.x = sx * 1.9
            root.add(rope)
            parts.push(rope)
          }
        }
        for (const sx of [-1, 1]) {
          const post = new Mesh(new CylinderGeometry(0.22, 0.28, 7, 8), this.mats.trunk)
          post.position.set(sx * (HALF + 0.9), 2.2, 0)
          post.castShadow = true
          root.add(post)
        }
        break
      }
      case 'swing': {
        // a log on two ropes from a beam high over the path
        const beam = new Mesh(new BoxGeometry(2 * HALF + 2.4, 0.24, 0.28), this.mats.post)
        beam.position.y = SWING_PIVOT + 0.1
        root.add(beam)
        for (const sx of [-1, 1]) {
          const post = new Mesh(new CylinderGeometry(0.2, 0.26, SWING_PIVOT + 4, 8), this.mats.post)
          post.position.set(sx * (HALF + 1.1), (SWING_PIVOT - 4) / 2, 0)
          post.castShadow = true
          root.add(post)
        }
        const arm = new Group()
        arm.position.y = SWING_PIVOT
        for (const dz of [-0.45, 0.45]) {
          const rope = new Mesh(new CylinderGeometry(0.03, 0.03, SWING_ROPE, 5), this.mats.rope)
          rope.position.set(0, -SWING_ROPE / 2, dz)
          arm.add(rope)
        }
        const logm = new Mesh(new CylinderGeometry(0.3, 0.3, 1.5, 12), this.mats.birch)
        logm.rotation.z = Math.PI / 2
        logm.position.y = -SWING_ROPE
        logm.castShadow = true
        for (const sx of [-1, 1]) {
          const cut = new Mesh(new CylinderGeometry(0.29, 0.29, 0.02, 12), this.mats.rings)
          cut.rotation.z = Math.PI / 2
          cut.position.set(sx * 0.76, -SWING_ROPE, 0)
          arm.add(cut)
        }
        arm.add(logm)
        root.add(arm)
        parts.push(arm)
        break
      }
      case 'barrel': {
        // a fat oak barrel with dark iron hoops, standing on its side across the lane, ready to roll at you
        const b = new Group()
        const body = new Mesh(new CylinderGeometry(BARREL_R, BARREL_R, 0.95, 16, 4).rotateZ(Math.PI / 2), this.mats.pileBark)
        const pos = body.geometry.attributes.position!
        // the belly: wider in the middle than at the ends
        for (let k = 0; k < pos.count; k++) { const x = pos.getX(k), f = 1 + 0.14 * (1 - (x / 0.475) ** 2); pos.setY(k, pos.getY(k) * f); pos.setZ(k, pos.getZ(k) * f) }
        body.geometry.computeVertexNormals()
        body.castShadow = true
        b.add(body)
        for (const hx of [-0.36, -0.12, 0.12, 0.36]) {
          const r = BARREL_R * (1 + 0.14 * (1 - (hx / 0.475) ** 2)) + 0.012
          const hoop = new Mesh(new CylinderGeometry(r, r, 0.05, 16, 1, true).rotateZ(Math.PI / 2), this.mats.ironBand)
          hoop.position.x = hx
          b.add(hoop)
        }
        for (const sx of [-1, 1]) {
          const lid = new Mesh(new CylinderGeometry(BARREL_R - 0.02, BARREL_R - 0.02, 0.02, 16).rotateZ(Math.PI / 2), this.mats.rings)
          lid.position.x = sx * 0.476
          b.add(lid)
        }
        b.position.set(X(baitX(o)), BARREL_R, 0)
        root.add(b)
        parts.push(b)
        break
      }
      case 'pile':
      case 'spill': {
        for (let l = -1; l <= 1; l++) if (o.lanes & laneBit(l)) root.add(this.stack(l))
        if (o.kind === 'spill') {
          // the log that rolls off into the free lane, waiting on top of the next stack
          const roller = new Group()
          const logm = new Mesh(new CylinderGeometry(0.26, 0.26, 1.5, 12), this.mats.pileBark)
          logm.rotation.x = Math.PI / 2
          logm.castShadow = true
          const cut = new Mesh(new CylinderGeometry(0.25, 0.25, 0.02, 12), this.mats.rings)
          cut.rotation.x = Math.PI / 2
          cut.position.z = -0.76
          roller.add(logm, cut)
          const { from } = spillLanes(o.lanes)
          roller.position.set(X(from * LANE_W), 1.06, 0)
          root.add(roller)
          parts.push(roller)
        }
        break
      }
      case 'tree': {
        // two trees beside the path; the one on your side falls
        for (const sx of [-1, 1]) {
          const stand = new Mesh(new CylinderGeometry(0.45, 0.55, 40, 10), this.mats.trunk)
          stand.position.set(X(sx * 3.6), -20, 7)
          root.add(stand)
          const pivot = new Group()
          pivot.position.set(X(sx * 3.6), 0, 7)
          // drawn exactly TREE_LEN long and slim, so where it lies is where it hits
          const trunk = new Mesh(new CylinderGeometry(0.28, 0.42, TREE_LEN - 2, 10), this.mats.trunk)
          trunk.position.y = (TREE_LEN - 2) / 2
          trunk.castShadow = true
          const c1 = new Mesh(new ConeGeometry(0.95, 2.8, 8), new MeshLambertMaterial({ color: '#2f6e3a', flatShading: true }))
          c1.position.y = TREE_LEN - 3.2
          const c2 = new Mesh(new ConeGeometry(0.7, 2.2, 8), c1.material)
          c2.position.y = TREE_LEN - 1.1
          c1.castShadow = c2.castShadow = true
          pivot.add(trunk, c1, c2)
          pivot.userData.stand = stand
          root.add(pivot)
          parts.push(pivot)
        }
        break
      }
      case 'bait': {
        const g = new Group()
        const post = new Mesh(new CylinderGeometry(0.05, 0.05, 1.6, 6), this.mats.post)
        post.position.y = 0.8
        // a little hive on the post, honey running down its front: the bait
        const hive = new Mesh(this.kit.hive.geo, this.kit.hive.mat)
        hive.scale.setScalar(0.85)
        hive.position.y = 1.15
        hive.rotation.y = Math.PI
        hive.castShadow = true
        const drip = new Mesh(new SphereGeometry(0.1, 10, 8).scale(1, 1.6, 1), this.mats.honey)
        drip.position.set(0, 1.25, -0.36)
        const pool = new Mesh(new CylinderGeometry(0.28, 0.32, 0.04, 14), this.mats.honey)
        pool.position.set(0, 0.03, -0.2)
        g.add(post, hive, drip, pool)
        g.position.x = X(baitX(o))
        root.add(g)
        parts.push(g)
        const swarm = this.swarm(14)
        swarm.position.set(X(baitX(o)), 2.15, 0)
        root.add(swarm)
        return { root, parts, swarm }
      }
      case 'hive': {
        for (const sx of [-1, 1]) {
          const p = new Mesh(new CylinderGeometry(0.15, 0.17, 3.4, 8), this.mats.post)
          p.position.set(X(sx * (HALF + 0.05)), 1.6, 0)
          root.add(p)
        }
        const bar = new Mesh(new BoxGeometry(HALF * 2 + 0.6, 0.22, 0.22), this.mats.post)
        bar.position.y = 3.2
        root.add(bar)
        const hive = new Group()
        // the Meshy hive, hanging from the bar
        const body = new Mesh(this.kit.hive.geo, this.kit.hive.mat)
        body.scale.setScalar(1.8)
        body.position.y = -1.05
        body.castShadow = true
        hive.add(body)
        // the rope it hangs by
        const rope = new Mesh(new CylinderGeometry(0.03, 0.03, 0.5, 6), this.mats.post)
        rope.position.y = 0.85
        hive.add(rope)
        hive.position.y = 2.2
        root.add(hive)
        parts.push(hive)
        const swarm = this.swarm(26)
        swarm.position.set(0, 2.2, -0.6)
        root.add(swarm)
        return { root, parts, swarm }
      }
      case 'rot': {
        // a disguised rotten plank: sound-looking boards, but three little white mushrooms grow on them
        if (o.phase) for (const [dx, dz, k] of [[-0.25, 0.4, 1], [0.15, 0.9, 0.8], [0.3, 1.5, 0.9]] as const) {
          const m = new Group()
          const stem = new Mesh(new CylinderGeometry(0.035, 0.045, 0.12, 6), this.mats.shroom)
          stem.position.y = 0.06
          const cap = new Mesh(new SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), this.mats.shroom)
          cap.position.y = 0.11
          m.add(stem, cap)
          m.scale.setScalar(k * 2.4)
          m.position.set(X(baitX(o)) + dx, 0.02, dz)
          root.add(m)
        }
        break
      }
      case 'bear': {
        // a grizzly (Meshy) waiting in its lane, then charging at you down the walkway
        const p = this.kit.bear
        const body = new Mesh(p.geo, p.mat)
        body.castShadow = true
        body.scale.setScalar(BEAR_H)
        body.rotation.y = BEAR_YAW
        const bear = new Group()
        bear.add(body)
        bear.position.set(X(baitX(o)), 0, 0)
        root.add(bear)
        parts.push(bear, body)
        break
      }
      case 'beaver': {
        // a beaver (Meshy) sitting on the boards of its lane by the railing, gnawing through them; chips fly
        const side = Math.sign(X(baitX(o)))
        const p = this.kit.beaver
        const body = new Mesh(p.geo, p.mat)
        body.castShadow = true
        body.scale.setScalar(BEAVER_H)
        // along the railing, facing you as you come, so its face and teeth show
        body.rotation.y = BEAVER_YAW
        const beaver = new Group()
        beaver.add(body)
        beaver.position.set(X(baitX(o)) + side * 0.8, 0, o.len * 0.5)
        root.add(beaver)
        parts.push(beaver, body)
        break
      }
      case 'seesaw': {
        // a plank on a little trestle at the railing: one end sticks into the lane, the far end outside holds a log
        const side = Math.sign(X(baitX(o)))
        const g = new Group()
        const trestle = new Mesh(new ConeGeometry(0.32, 0.5, 3), this.mats.post)
        trestle.position.y = 0.25
        g.add(trestle)
        const arm = new Group()
        arm.position.y = 0.52
        const plank = new Mesh(new BoxGeometry(3.4, 0.12, 0.75), this.mats.board)
        plank.castShadow = true
        arm.add(plank)
        const log = new Mesh(new CylinderGeometry(0.32, 0.32, 1.1, 12).rotateX(Math.PI / 2), this.mats.pileBark)
        log.position.set(-side * -1.4, 0.38, 0)
        arm.add(log)
        arm.rotation.z = side * 0.12
        g.add(arm)
        g.position.set(side * (HALF + 0.05), 0, 0)
        root.add(g)
        // the log that flies, once it is catapulted (hidden until then)
        const flyer = new Mesh(new CylinderGeometry(0.32, 0.32, 1.1, 12).rotateX(Math.PI / 2), this.mats.pileBark)
        flyer.visible = false
        root.add(flyer)
        parts.push(arm, log, flyer)
        break
      }
      case 'rolltree': {
        // a bare round trunk standing beside the path; it falls across it and then rolls at you
        const side = o.phase > 0.5 ? 1 : -1
        const pivot = new Group()
        pivot.position.set(side * (HALF + 0.6), 0, 0)
        const trunk = new Mesh(new CylinderGeometry(0.4, 0.46, HALF * 2 + 1.4, 12), this.mats.trunk)
        trunk.position.y = (HALF * 2 + 1.4) / 2
        trunk.castShadow = true
        pivot.add(trunk)
        const crown = new Mesh(new ConeGeometry(1.1, 2.4, 8), this.mats.leafGreen)
        crown.position.y = HALF * 2 + 2.2
        pivot.add(crown)
        root.add(pivot)
        // the rolling log it becomes, across the path (shown once it is down)
        const roller = new Mesh(new CylinderGeometry(0.42, 0.42, HALF * 2 + 0.6, 12).rotateZ(Math.PI / 2), this.mats.trunk)
        roller.position.y = 0.42
        roller.visible = false
        roller.castShadow = true
        root.add(roller)
        parts.push(pivot, roller)
        break
      }
      default:
        break
    }
    return { root, parts }
  }

  /** A stack of three logs in one lane. */
  /** A woodpile in one lane: the Meshy pile turned so the cut ends face the runner. */
  private stack(l: number): Group {
    const g = new Group()
    const p = this.kit.logpile
    const m = new Mesh(p.geo, p.mat)
    m.scale.setScalar(0.95)
    m.rotation.y = Math.PI / 2
    m.castShadow = true
    g.add(m)
    g.position.set(X(l * LANE_W), 0, 0)
    return g
  }

  /** Takes away the boards a test picks, with a puff of splinters for each. */
  private breakBoards(bm: { mesh: InstancedMesh; mats: Matrix4[] }, pick: (p: Vector3) => boolean, mat: Material): void {
    const p = new Vector3(), zero = new Matrix4().makeScale(0, 0, 0)
    bm.mats.forEach((mm, i) => {
      p.setFromMatrixPosition(mm)
      if (mm.elements[0] !== 0 && pick(p)) { bm.mesh.setMatrixAt(i, zero); bm.mats[i] = zero; this.burst(p.clone(), 5, mat, 0.6) }
    })
    bm.mesh.instanceMatrix.needsUpdate = true
  }

  /** A swarm of real little bees (the close-up's bees, drawn bigger) buzzing round the group's origin. */
  private swarm(n: number): Group {
    const g = new Group()
    const b = beeSwarm(n)
    g.add(b.body, b.wings)
    g.userData.bees = b
    g.userData.n = n
    return g
  }

  /** Each bee on its own loop round the swarm's middle, nose along its path, wings a blur. */
  private buzz(g: Group, spread: number): void {
    const b = g.userData.bees as { body: InstancedMesh; wings: InstancedMesh }, n = g.userData.n as number
    const bm = new Matrix4(), bq = new Quaternion(), wq = new Quaternion(), pos = new Vector3(), next = new Vector3(), size = new Vector3(2.2, 2.2, 2.2)
    const flight = (i: number, t: number, out: Vector3) => {
      const a = t * (2.4 + (i % 5) * 0.55) * (i % 2 ? 1 : -1) + i * 1.9, rad = spread * (0.35 + 0.3 * Math.abs(Math.sin(t * 1.3 + i)))
      return out.set(Math.cos(a) * rad, spread * 0.45 * Math.sin(t * 2.7 + i * 0.7), Math.sin(a) * rad)
    }
    for (let i = 0; i < n; i++) {
      flight(i, this.time, pos)
      flight(i, this.time + 0.03, next)
      bm.lookAt(next, pos, UP)
      bq.setFromRotationMatrix(bm)
      bm.compose(pos, bq, size)
      b.body.setMatrixAt(i, bm)
      wq.setFromAxisAngle(new Vector3(0, 0, 1), Math.sin(this.time * 90 + i) * 0.7)
      bm.compose(pos.add(new Vector3(0, 0.08, 0).applyQuaternion(bq)), bq.multiply(wq), size)
      b.wings.setMatrixAt(i, bm)
    }
    b.body.instanceMatrix.needsUpdate = true
    b.wings.instanceMatrix.needsUpdate = true
  }

  private burst(at: Vector3, n: number, mat: Material, power: number): void {
    const r = Math.random
    for (let i = 0; i < n; i++) {
      const mesh = new Mesh(this.chipGeo, mat)
      mesh.scale.set(0.05 + r() * 0.1, 0.03 + r() * 0.03, 0.06 + r() * 0.12)
      mesh.position.copy(at).add(new Vector3((r() - 0.5) * 0.5, r() * 0.3, (r() - 0.5) * 0.3))
      mesh.castShadow = false
      this.scene.add(mesh)
      this.chips.push({ mesh, v: new Vector3((r() - 0.5) * 7, 2.5 + r() * 4, -1 + r() * 3).multiplyScalar(power), spin: new Vector3(r() * 15, r() * 15, r() * 15), life: 0.8 + r() * 0.5 })
    }
  }

  /** The log splits: long splinters of fresh wood and bark spin up high, out to the sides and back towards you. */
  /** Three white claw slashes across the screen at a point, fading fast. */
  private claws(at: Vector3): void {
    for (let k = 0; k < 3; k++) {
      const m = new Mesh(new PlaneGeometry(0.09, 1.5), new MeshBasicMaterial({ color: '#fff7ea', transparent: true, opacity: 1, depthTest: false }))
      m.position.copy(at).add(new Vector3((k - 1) * 0.28, 0, -0.6))
      m.rotation.set(0, Math.PI, -0.7)
      m.renderOrder = 10
      this.scene.add(m)
      this.slashes.push({ o: m, life: 0.32 })
    }
  }

  private splinters(at: Vector3, more: number): void {
    const r = Math.random
    const n = Math.round(18 * more * this.quality)
    for (let i = 0; i < n; i++) {
      const mat = i % 3 === 0 ? this.mats.chipDark : i % 3 === 1 ? this.mats.chip : this.mats.wood
      const mesh = new Mesh(this.chipGeo, mat)
      const big = r() < 0.25
      mesh.scale.set(0.04 + r() * 0.05, 0.03 + r() * 0.03, (big ? 0.28 : 0.12) + r() * 0.2)
      mesh.position.copy(at).add(new Vector3((r() - 0.5) * 0.8, 0.1 + r() * 0.4, (r() - 0.5) * 0.4))
      mesh.rotation.set(r() * 6, r() * 6, r() * 6)
      mesh.castShadow = false
      this.scene.add(mesh)
      const side = r() < 0.5 ? -1 : 1
      this.chips.push({ mesh, v: new Vector3(side * (1.5 + r() * 5), 4.5 + r() * 5.5, -3.5 + r() * 3.5).multiplyScalar(0.8 + 0.2 * more), spin: new Vector3(r() * 22, r() * 22, r() * 22), life: 1.1 + r() * 0.8 })
    }
  }

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h, false)
    this.post?.setSize(w, h, this.renderer.getPixelRatio())
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  /** Draws one frame. menu: slow fly-along view without the run moving. */
  /** A slow-motion replay of the last moments is about to play: he runs again from there, seen from close by. */
  startReplay(): void {
    this.man.land()
    this.snap = true
    this.replayT = 0
  }

  /** In the replay, just before the hit: he reacts to what is coming at him. */
  react(why: string): void { this.man.die(why) }

  render(run: Run, dt: number, deadFor: number, menu: boolean, replay?: string): void {
    this.time += dt
    const t = run.t
    // react to new run events
    for (const e of run.events) {
      if (e === 'plank') {
        // the rotten boards under him break away and fall
        for (const bm of [this.rotMesh, this.sneakMesh]) if (bm) this.breakBoards(bm, (p) => Math.abs(p.z - run.pz) < 1.9 && Math.abs(p.x - X(run.px)) < LANE_W * 0.75, this.mats.rot!)
      }
      if (e === 'beaver') {
        // the gnawed planks of its lane drop away in front of him
        const s = run.obs.find((x) => x.ob.kind === 'beaver' && x.broke && x.t0 === run.t) ?? run.obs.filter((x) => x.ob.kind === 'beaver' && x.broke).pop()
        if (s && this.sneakMesh) {
          const lx = X(baitX(s.ob))
          this.breakBoards(this.sneakMesh, (p) => p.z > s.ob.z - 0.3 && p.z < s.ob.z + s.ob.len + 0.3 && Math.abs(p.x - lx) < LANE_W * 0.75, this.mats.board)
        }
      }
      if (e === 'swing') {
        // the axe goes up, then comes down on the log as he reaches it: the swing is timed to the log it chops
        const k = run.obs.findIndex((s, i) => s.ob.kind === 'log' && s.done && s.t0 > run.t - 0.1 && (replay !== undefined || this.chopLead[i] === undefined))
        const lead = k < 0 ? 0.3 : Math.max(0.12, Math.min(0.45, (run.obs[k]!.ob.z - run.pz - 1.0) / run.level.speed))
        if (k >= 0) this.chopLead[k] = lead
        this.man.swing(lead / 0.72)
      }
      if (e === 'jump') this.man.jump((2 * jumpV(run)) / 30)
      if (e === 'land') this.man.land()
      if (e === 'die') { this.man.die(run.dead ?? undefined); this.shake = 0.35 }
      if (e === 'revive') { this.man.land(); this.snap = true }
      if (e === 'win') { const c = (this.man as Man & { cheer?: () => void }).cheer; if (c) c(); else this.man.idle() }
      if (e === 'bonk') { this.man.bonk(run.shield === 0); this.shake = Math.max(this.shake, 0.25) }
      if (e === 'mauled') {
        // the bear's paw: three claw slashes across him, he is knocked back a step, the helmet flies off spinning and
        // the axe snaps in two (head one way, handle the other); he runs on with empty hands
        const man = this.man as Man & { stagger?: () => void; helmet?: () => Object3D | null }
        man.stagger?.()
        const at = new Vector3(X(run.px), 1.25, run.pz + 0.2)
        this.claws(at)
        const helmet = man.helmet?.()
        if (helmet?.visible) {
          helmet.updateWorldMatrix(true, false)
          const c = helmet.clone()
          helmet.matrixWorld.decompose(c.position, c.quaternion, c.scale)
          this.scene.add(c)
          this.flung.push({ o: c, v: new Vector3(-1.2, 6.5, -1.5), w: new Vector3(11, 3, 6), life: 1.5 })
          helmet.visible = false
        }
        const axe = this.man.axe
        if (axe.visible) {
          axe.updateWorldMatrix(true, false)
          const p = new Vector3().setFromMatrixPosition(axe.matrixWorld)
          const head = new Group()
          const blade = new Mesh(new BoxGeometry(0.06, 0.26, 0.3), AXE_STEEL)
          const stub = new Mesh(new CylinderGeometry(0.035, 0.035, 0.22, 8), AXE_WOOD)
          stub.position.y = -0.14
          head.add(blade, stub)
          head.position.copy(p).add(new Vector3(0, 0.3, 0))
          const handle = new Mesh(new CylinderGeometry(0.035, 0.04, 0.5, 8), AXE_WOOD)
          handle.position.copy(p)
          for (const piece of [head, handle]) { piece.traverse((o) => { o.castShadow = true }); this.scene.add(piece) }
          this.flung.push({ o: head, v: new Vector3(2.6, 5.5, 1.2), w: new Vector3(14, 2, 9), life: 1.5 })
          this.flung.push({ o: handle, v: new Vector3(-2.4, 4, -0.8), w: new Vector3(-9, 4, 12), life: 1.5 })
          axe.visible = false
          this.splinters(p, 1.6)
        }
        this.redressAt = this.time + 0.45
        // the shot: the run stands still while it plays (main.ts); a cut to a low angle from the side, the bear reared
        // over him with its paw coming down, then back to the run
        this.bearShot = this.time + STRIKE * STRIKE_SPEED
        this.man.idle()
        this.bearShotSide = run.obs.some((x) => x.ob.kind === 'bear' && x.broke && (x.bx ?? 0) > run.px) ? 1 : -1
        this.snap = true
        this.burst(at, 26, this.mats.chip, 1.3)
        this.shake = Math.max(this.shake, 0.6)
        this.punch = 1
      }
      if (e === 'coin') this.burst(new Vector3(X(run.px), Math.max(0, run.py) + 1.2, run.pz + 0.4), 8, this.mats.gold, 0.6)
      if (e === 'chop') this.chopAt.push({ at: this.time + (Math.max(0, ...run.obs.map((s, i) => (s.done && s.t0 > run.t - 0.1 ? this.chopLead[i] ?? 0 : 0)))), streak: run.chopStreak })
    }
    // the blow lands: chips fly when the axe meets the log, not when it starts to rise
    const due = this.chopAt.filter((c) => c.at <= this.time)
    this.chopAt = this.chopAt.filter((c) => c.at > this.time)
    for (const c of due) {
      {
        // the axe bites: chips and dark bark fly, a puff of sawdust, a jolt and a little camera punch; bigger in a streak
        const at = new Vector3(X(run.px), 0.6, run.pz + 1.2)
        const more = 1 + Math.min(4, c.streak) * 0.25
        this.burst(at, Math.round(24 * more), this.mats.chip, 1.1 * more)
        this.burst(at, Math.round(10 * more), this.mats.chipDark, 0.9)
        this.splinters(at, more)
        this.burst(at, 12, this.mats.dust, 0.5)
        this.shake = Math.max(this.shake, 0.12 + 0.03 * Math.min(4, c.streak))
        this.punch = 1
        this.man.bite()
      }
    }

    // the lumberjack
    const m = this.man
    m.root.position.set(X(run.px), Math.max(run.py, -30), run.pz)
    m.root.rotation.set(0, run.veering ? -0.6 : 0, 0)
    m.run(run.level.speed)
    // on the menus he stands and faces you; a new level builds him afresh, running
    if (menu && !this.wasMenu) m.idle()
    this.wasMenu = menu
    m.slide(bodyHeight(run) === LOW && !run.dead)
    // held up (waiting at a hive, or at a log he has not chopped yet): he stops and stands instead of running on the spot
    const held = !menu && !run.dead && !run.won && run.py <= 0.001 && run.pz >= run.stopAtZ - 0.01
    this.heldFor = held ? this.heldFor + dt : 0
    if (this.heldFor > 0.12 && !this.standing) { this.standing = true; m.idle() }
    else if (!held && this.standing) { this.standing = false; if (!menu && !run.dead && !run.won && run.py <= 0.001) m.land() }
    m.update(dt)
    // no axe and no helmet for the rest of the level: the bear's paw took them
    if (this.redressAt > 0 && this.time >= this.redressAt) { this.redressAt = -1; m.dress({ ...run.gear, axe: -1, helmet: -1 }) }
    for (const f of this.flung) {
      f.v.y -= 14 * dt
      f.o.position.addScaledVector(f.v, dt)
      f.o.rotation.x += f.w.x * dt; f.o.rotation.y += f.w.y * dt; f.o.rotation.z += f.w.z * dt
      f.life -= dt
      if (f.life <= 0) this.scene.remove(f.o)
    }
    this.flung = this.flung.filter((f) => f.life > 0)
    for (const sl of this.slashes) {
      sl.life -= dt
      ;(sl.o.material as MeshBasicMaterial).opacity = Math.max(0, sl.life / 0.32)
      sl.o.scale.y = 1 + (0.32 - sl.life) * 2
      if (sl.life <= 0) this.scene.remove(sl.o)
    }
    this.slashes = this.slashes.filter((sl) => sl.life > 0)
    // the end of a run, in slow motion: down into the drop, or the bees all over him
    if (this.coins) this.coins.visible = !run.dead && !replay
    // in the bees' replay he stays on the boards (in play he runs off the edge to get away from them)
    if (replay === 'bees' || replay === 'hive') m.root.position.set(Math.max(-(HALF - 0.6), Math.min(HALF - 0.6, m.root.position.x)), Math.max(0, m.root.position.y), m.root.position.z)
    // the little black dots of the traps' swarms would spoil the close-up
    for (const v of this.views) if (v.swarm) v.swarm.visible = !run.dead
    if (run.dead) {
      this.deathT += dt
      const d = this.deathT
      if (run.dead === 'gap' || run.dead === 'rot' || run.dead === 'beaver') {
        // down through the middle of the hole he went in by
        const hole = run.obs.filter((s) => (s.ob.kind === 'gap' || s.ob.kind === 'rot' || s.ob.kind === 'beaver') && s.ob.z < run.pz + 0.5).pop()
        if (hole) m.root.position.z = Math.min(run.pz, hole.ob.z + hole.ob.len * 0.5)
        m.root.position.y = Math.max(-40, (run.dead === 'rot' ? -0.35 : Math.min(run.py, -0.2)) - (run.dead === 'rot' ? 1.6 : 3.2) * d * d)
      }
      // knocked back off what he ran into, so he lands in front of it, not on it
      if (run.dead === 'pile' || run.dead === 'branch' || run.dead === 'swing' || run.dead === 'spill' || run.dead === 'ironrun' || run.dead === 'barrel' || run.dead === 'bear' || run.dead === 'rolltree') m.root.position.z = run.pz - Math.min(1.3, d * 3.5)
      // knocked silly: stars round his head
      if (run.dead === 'ironrun' || run.dead === 'iron' || run.dead === 'pile' || run.dead === 'branch' || run.dead === 'swing' || run.dead === 'barrel' || run.dead === 'bear' || run.dead === 'rolltree' || run.dead === 'seesaw') {
        if (!this.dizzy) { this.dizzy = dizzyStars(); this.level.add(this.dizzy) }
        const head = this.man.root.getObjectByName('mixamorigHead')
        if (head) head.getWorldPosition(this.dizzy.position)
        this.dizzy.position.y += 0.32
        this.dizzy.rotation.y = this.time * 5
      }
      // the tree: a beat with his arms up, then flat as a pancake under the trunk
      if (run.dead === 'tree') {
        const k = Math.min(1, Math.max(0, (d - 0.12) / 0.08))
        m.root.scale.set(1 + 0.35 * k, 1 - 0.72 * k, 1 + 0.35 * k)
      }
      if (run.dead === 'bees' || run.dead === 'hive') {
        // he stays on the boards and swats; the bees buzz round his head and dart in to sting
        m.root.position.set(Math.max(-(HALF - 0.6), Math.min(HALF - 0.6, m.root.position.x)), 0, m.root.position.z)
        if (!this.deathSwarm) { this.deathSwarm = beeSwarm(BEES); this.level.add(this.deathSwarm.body, this.deathSwarm.wings) }
        const hp = m.root.position, bm = new Matrix4(), bq = new Quaternion(), wq = new Quaternion(), pos = new Vector3(), next = new Vector3()
        const flight = (i: number, t: number, out: Vector3) => {
          const a = t * (2.2 + (i % 5) * 0.5) + i * 1.9, rad = 0.38 + 0.32 * Math.abs(Math.sin(t * 1.7 + i))
          // now and then one darts in at him to sting
          const dart = Math.max(0, Math.sin(t * 3.1 + i * 2.3)) ** 6
          return out.set(hp.x + Math.cos(a) * rad * (1 - 0.7 * dart), hp.y + 1.15 + 0.5 * Math.sin(t * 2.9 + i * 0.7) - 0.2 * dart, hp.z + Math.sin(a) * rad * (1 - 0.7 * dart))
        }
        for (let i = 0; i < BEES; i++) {
          flight(i, this.time, pos)
          flight(i, this.time + 0.03, next)
          // nose along the flight path
          bm.lookAt(next, pos, UP)
          bq.setFromRotationMatrix(bm)
          bm.compose(pos, bq, new Vector3(1, 1, 1))
          this.deathSwarm.body.setMatrixAt(i, bm)
          // wings a blur of flapping
          wq.setFromAxisAngle(new Vector3(0, 0, 1), Math.sin(this.time * 90 + i) * 0.7)
          bm.compose(pos.add(new Vector3(0, 0.035, 0).applyQuaternion(bq)), bq.multiply(wq), new Vector3(1, 1, 1))
          this.deathSwarm.wings.setMatrixAt(i, bm)
        }
        this.deathSwarm.body.instanceMatrix.needsUpdate = true
        this.deathSwarm.wings.instanceMatrix.needsUpdate = true
      }
    } else if (this.deathT) {
      this.deathT = 0
      m.root.scale.set(1, 1, 1)
      if (this.deathSwarm) { this.level.remove(this.deathSwarm.body, this.deathSwarm.wings); this.deathSwarm = null }
      if (this.dizzy) { this.level.remove(this.dizzy); this.dizzy = null }
    }

    // obstacles
    run.obs.forEach((s, i) => {
      const v = this.views[i]
      if (!v) return
      const o = s.ob
      if (o.kind === 'log') {
        // whole until chopped, then the halves fly apart; in the replay time runs back, so a chopped log stands whole again
        const k = s.done ? Math.max(0, t - s.t0 - (this.chopLead[i] ?? 0)) : 0
        v.parts.forEach((p, j) => {
          const sx = j === 0 ? -1 : 1
          p.position.set(X(sx * (HALF / 2 + k * 6.5)), 0.38 + k * 5.5 - k * k * 13, k * 3)
          p.rotation.set(-k * 3, sx * k * 1.5, sx * k * 5)
        })
        v.root.visible = k <= 1.4
      }
      // the replay goes back to before something was knocked apart: it stands again (and bursts again when it is hit)
      if (replay && !s.done && !v.root.visible && (o.kind === 'pile' || o.kind === 'spill' || o.kind === 'tree' || o.kind === 'branch' || o.kind === 'drop' || o.kind === 'swing')) v.root.visible = true
      // knocked apart by the helmet: it bursts into chips and is gone
      if (s.done && (o.kind === 'pile' || o.kind === 'spill' || o.kind === 'tree' || o.kind === 'branch' || o.kind === 'drop' || o.kind === 'swing') && v.root.visible) {
        v.root.visible = false
        this.burst(new Vector3(X(run.px), 1, run.pz + 0.8), 26, this.mats.pileBark, 1.4)
        this.burst(new Vector3(X(run.px), 1, run.pz + 0.8), 14, this.mats.chip, 1.2)
      }
      if (o.kind === 'swing') {
        const p = swingPos(s, t)
        // angle back from the position (x = rope·sin a); mirrored like every logic x
        v.parts[0]!.rotation.z = -Math.asin(Math.max(-1, Math.min(1, p.x / SWING_ROPE)))
      }
      if (o.kind === 'drop') {
        const under = dropUnder(s, t)
        v.parts[0]!.position.y = under + 0.2
        for (const rope of v.parts.slice(1)) {
          const top = 5.1, bottom = under + 0.25
          rope.visible = !s.triggered || t - s.t0 < 0.05
          rope.scale.y = top - bottom
          rope.position.y = (top + bottom) / 2
        }
      }
      if (o.kind === 'barrel') {
        const b = v.parts[0]!
        if (s.triggered && s.bz !== undefined) {
          const age = t - s.t0
          // rolling at you, with a little bounce as it hops over into your lane
          const hop = Math.max(0, 1 - Math.abs(age - 0.6) / 0.15) * 0.35
          b.position.set(X(s.bx!), BARREL_R + hop, s.bz - o.z)
          b.rotation.x = (s.bz - o.z) / BARREL_R
        }
        b.visible = !(s.done && s.bz !== undefined && s.bz < run.pz - 6)
      }
      if (o.kind === 'bear') {
        const [bear, body] = v.parts as [Group, Mesh]
        if (s.triggered && s.bz !== undefined) {
          const age = t - s.t0
          // the gallop: a bounding bob and rock, quicker as it gets going
          const g = this.time * 11 + o.z
          bear.position.set(X(s.bx!), Math.abs(Math.sin(g)) * 0.16, s.bz - o.z)
          body.rotation.x = Math.sin(g) * 0.12 * Math.min(1, age * 2)
          // it turns a little towards the lane it swerves into
          bear.rotation.y = Math.max(-0.5, Math.min(0.5, (s.bx! - (s.toX ?? s.bx!)) * 0.4))
          // committed: it lunges, head up and paws forward (the moment to dodge)
          if (s.hopped && !s.broke) { body.rotation.x -= 0.28; bear.position.y += 0.12 }
          // the paw: it rears up as it reaches him, then drops back down and runs on
          if (s.broke) {
            const k = Math.max(0, 1 - Math.abs(s.bz - run.pz) / 2.2)
            body.rotation.x = -1.0 * k
            bear.position.y += 0.75 * k
            // during the shot: up on its hind legs, then the paw swings down across him
            if (this.time < this.bearShot) {
              const p = 1 - (this.bearShot - this.time) / (STRIKE * STRIKE_SPEED)
              const swipe = p < 0.35 ? -p / 0.35 : Math.min(1, (p - 0.35) / 0.15) * 2 - 1
              body.rotation.x = -1.05 + Math.max(0, swipe) * 0.45
              body.rotation.z = swipe * 0.35 * this.bearShotSide
              bear.position.y = 0.8 - Math.max(0, swipe) * 0.3
              // a step off him, so the two do not overlap in the frame
              bear.position.x = X(s.bx! + this.bearShotSide * 0.75)
              bear.position.z = s.bz - o.z + 0.6
            }
          }
        } else {
          // waiting: heavy breathing, the head low
          body.rotation.x = Math.sin(this.time * 2.2 + o.z) * 0.03
        }
        bear.visible = !(s.done && s.bz !== undefined && s.bz < run.pz - 6)
      }
      if (o.kind === 'beaver') {
        const [beaver, body] = v.parts as [Group, Mesh]
        const side = Math.sign(X(baitX(o)))
        if (!s.broke) {
          // gnawing: the head dips into the boards again and again, the body rocking with each bite
          const bite = Math.abs(Math.sin(this.time * 14 + o.z))
          body.rotation.z = 0.15 + bite * 0.18
          beaver.position.y = bite * 0.03
          const dz = o.z - run.pz
          if (dz > 0 && dz < 35 && Math.floor(this.time * 5) !== Math.floor((this.time - dt) * 5)) {
            const at = new Vector3(X(baitX(o)) + side * 0.8, 0.12, o.z + o.len * 0.5 - 0.6)
            this.burst(at, 5, this.mats.chip, 0.5)
          }
        } else {
          // the boards give way: it dives off the side of the walkway
          const k = Math.min(1, (t - s.t0) / 0.6)
          beaver.position.set(X(baitX(o)) + side * (0.8 + k * 1.6), Math.sin(k * Math.PI) * 0.7 - k * k * 2.5, o.len * 0.5)
          body.rotation.z = 0.15 + k * 2.2
        }
      }
      if (o.kind === 'seesaw') {
        const [arm, log, flyer] = v.parts as [Group, Mesh, Mesh]
        const side = Math.sign(X(baitX(o)))
        if (s.triggered) {
          const age = t - s.t0
          arm.rotation.z = side * (0.12 - 0.55 * Math.min(1, age / 0.08))
          log.visible = false
          // the log flies up out of the far end and comes down where he is now
          const k = Math.min(1, age / SEESAW_FLIGHT)
          const from = new Vector3(side * (HALF + 1.4), 0.9, 0)
          const to = new Vector3(X(run.px), Math.max(run.py, 0) + 1.9, run.pz - o.z)
          flyer.visible = !(s.done && !run.dead && age > SEESAW_FLIGHT + 0.6)
          flyer.position.lerpVectors(from, to, k)
          flyer.position.y += Math.sin(k * Math.PI) * 3.2
          flyer.rotation.z = age * 9
          if (age > SEESAW_FLIGHT) {
            // on his head if it got him; bounced off the helmet otherwise
            const after = age - SEESAW_FLIGHT
            flyer.position.set(to.x + (run.dead ? 0 : after * 3), run.dead ? 1.75 - Math.min(1.2, after * 2) : to.y + after * 2 - after * after * 12, to.z)
          }
        }
      }
      if (o.kind === 'rolltree') {
        const [pivot, roller] = v.parts as [Group, Mesh]
        if (s.triggered) {
          const age = t - s.t0
          const side = Math.sign(pivot.position.x)
          const k = Math.min(1, age / ROLLTREE_FALL)
          pivot.rotation.z = side * (Math.PI / 2) * k * k
          if (age >= ROLLTREE_FALL && s.bz !== undefined) {
            pivot.visible = false
            roller.visible = true
            roller.position.z = s.bz - o.z
            roller.rotation.x = (s.bz - o.z) / 0.42
          }
          if (s.done && s.bz !== undefined && s.bz < run.pz - 6) roller.visible = false
        }
      }
      if (o.kind === 'spill' && s.triggered) {
        const k = Math.min(1, (t - s.t0) / SPILL_ROLL)
        const { to, from } = spillLanes(o.lanes)
        const roller = v.parts[0]!
        const x = from + (to - from) * k
        roller.position.set(X(x * LANE_W), 0.26 + 0.8 * (1 - k) + Math.sin(k * Math.PI) * 0.35, 0)
        roller.rotation.z = (to - from) * k * 5
      }
      if (o.kind === 'iron' && s.done) {
        const k = Math.min(1, (t - s.t0) / 0.6)
        this.man.axe.visible = k < 0.05
      }
      if (o.kind === 'tree' && s.triggered) {
        const side = s.baseX < 0 ? 0 : 1
        const pivot = v.parts[side]!
        // the foot is where the rules put it (root sits at o.z)
        pivot.position.set(X(s.baseX), 0, s.baseZ - o.z)
        ;(pivot.userData.stand as Object3D).position.set(X(s.baseX), -20, s.baseZ - o.z)
        const k = treeFall(run, s)
        const wob = !s.landed && (t - s.t0) < (o.warn ? 0.6 : 0) ? Math.sin(t * 60) * 0.1 : 0
        const yaw = Math.atan2(X(s.tipX) - X(s.baseX), s.tipZ - s.baseZ)
        pivot.rotation.set(0, 0, 0)
        pivot.rotateY(yaw)
        pivot.rotateX(k * k * 1.53 + wob)
        if (k >= 1 && !(pivot.userData.thud)) {
          pivot.userData.thud = true
          this.shake = Math.max(this.shake, 0.3)
          this.burst(new Vector3(X(s.tipX * 0.7 + s.baseX * 0.3), 0.4, s.tipZ * 0.7 + s.baseZ * 0.3), 18, this.mats.chip, 1.6)
        }
        // through the rail and off the walkway: it slides sideways and drops into the mist
        if (s.broke) {
          const e = t - s.landedAt - TREE_CRUSH
          pivot.position.y -= e * e * 14
          pivot.position.x += (s.baseX < 0 ? 1 : -1) * X(1) * e * 3
          pivot.rotateZ((s.baseX < 0 ? -1 : 1) * Math.min(1.2, e * 2))
          pivot.visible = e < 2.5
        }
      } else if (o.kind === 'tree' && o.warn) {
        // a faint creak before it falls: the near trees sway a little
        for (const p of v.parts) p.rotation.x = Math.sin(this.time * 2 + o.z) * 0.01
      }
      if (v.swarm) {
        if (v.swarm.visible && o.z - run.pz < 70 && o.z - run.pz > -10) this.buzz(v.swarm, o.kind === 'hive' ? 1.1 : 0.75)
        if (o.kind === 'bait' && s.done) {
          const k = Math.min(1, (t - s.t0) / 0.4)
          v.swarm.scale.setScalar(1 + k * 1.5)
          const target = new Vector3(X(run.px), Math.max(run.py, -20) + 1.6, run.pz - o.z)
          v.swarm.position.lerp(target, 0.2)
        }
        if (o.kind === 'hive') {
          if (s.done) {
            // it drops when the axe cuts the rope, not at the tap
            const k = Math.max(0, t - s.t0 - HIVE_HIT)
            if (k > 0 && !v.parts[0].userData.cut) { v.parts[0].userData.cut = true; this.burst(new Vector3(X(baitX(o)), 2.6, o.z), 10, this.mats.chip, 0.6); this.shake = Math.max(this.shake, 0.15) }
            v.parts[0].position.set(0, Math.max(-0.4, 2.2 - k * k * 12), k * 1.2)
            v.swarm.visible = false
          } else {
            const ph = hivePhase(run)
            const away = ph < 0.5 ? 0 : Math.sin((ph - 0.5) * 2 * Math.PI)
            v.swarm.position.set(X(away * 3.5), 2.2 + away * 3.5, -0.6 + away * 2)
          }
        }
      }
    })

    // coins
    if (this.coins) {
      const cs = run.level.coins
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i]!
        const far = c.z < run.pz - 4 || c.z > run.pz + 90
        const scale = run.taken[i] || far ? 0.0001 : 1
        this.coinQ.setFromAxisAngle(UP, this.time * 3 + c.z * 0.7)
        // a coin the magnet caught is drawn where it is on its way in to him
        const pl = run.pulled?.[i]
        const at = pl ? new Vector3(X(pl[0]), pl[1], pl[2]) : new Vector3(X(c.lane * LANE_W), c.y + Math.sin(this.time * 3 + c.z) * 0.06, c.z)
        this.coinM.compose(at, this.coinQ, new Vector3(scale, scale, scale))
        this.coins.setMatrixAt(i, this.coinM)
      }
      this.coins.instanceMatrix.needsUpdate = true
    }

    // chips
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const c = this.chips[i]
      c.life -= dt
      c.v.y -= 16 * dt
      c.mesh.position.addScaledVector(c.v, dt)
      c.mesh.rotation.x += c.spin.x * dt
      c.mesh.rotation.y += c.spin.y * dt
      c.mesh.rotation.z += c.spin.z * dt
      if (c.mesh.position.y < 0.02 && c.v.y < 0 && Math.abs(c.mesh.position.x) < HALF) { c.mesh.position.y = 0.02; c.v.multiplyScalar(0.35); c.v.y = Math.abs(c.v.y) * 0.4 }
      if (c.life <= 0) { this.scene.remove(c.mesh); this.chips.splice(i, 1) }
    }

    // leaves and mist drift
    const fall = this.drift === 'snow' ? 1.1 : this.drift === 'fireflies' ? 0 : this.drift === 'dust' ? 0.1 : 0.5
    if (this.clouds) {
      const cm = new Matrix4(), cq = new Quaternion()
      this.cloudSeeds.forEach((c, i) => {
        cm.compose(new Vector3(c.x + Math.sin(this.time * 0.02 + i) * 8, c.y, run.pz + c.z * 0.6 + 40), cq, new Vector3(c.s * 1.6, c.s * 0.7, c.s))
        this.clouds!.setMatrixAt(i, cm)
      })
      this.clouds.instanceMatrix.needsUpdate = true
    }
    for (const b of this.birds) {
      const u = b.userData as { cx: number; cy: number; cz: number; rr: number; ph: number }
      const a = this.time * 0.35 + u.ph
      b.position.set(u.cx + Math.cos(a) * u.rr, u.cy + Math.sin(this.time * 1.3 + u.ph) * 0.8, run.pz + u.cz + Math.sin(a) * u.rr)
      b.rotation.set(0, -a, 0)
      b.scale.set(1, 1 + Math.sin(this.time * 9 + u.ph) * 0.9, 1)
    }
    for (const [i, l] of this.leaves.entries()) {
      l.position.x += Math.sin(this.time * 1.3 + i) * 0.5 * dt
      l.position.y -= fall * dt
      if (this.drift === 'fireflies') { l.position.y += Math.sin(this.time * 2 + i * 1.7) * 0.4 * dt; l.lookAt(this.camera.position) }
      else { l.rotation.x += 1.5 * dt; l.rotation.y += 1 * dt }
      if (l.position.y < -3 || l.position.z < run.pz - 6) l.position.set((Math.random() - 0.5) * 14, 8, run.pz + 5 + Math.random() * 35)
    }
    this.mist.forEach((ms, i) => {
      const map = (ms.material as MeshBasicMaterial).alphaMap
      if (map) map.offset.set(this.time * 0.004 * (i + 1), this.time * 0.002)
    })

    // camera
    const portrait = this.camera.aspect < 1
    this.punch = Math.max(0, this.punch - dt * 7)
    this.camera.fov = (portrait ? 64 : 55) - this.punch * 3.5
    // on a tall phone screen: a little closer and lower, looking flatter, so he stands near the bottom and the path ahead is bigger
    const back = portrait ? 5.2 : 5.4, up = portrait ? 3.3 : 3.4, lookY = portrait ? 1.5 : 1
    const py = Math.max(run.py, -6)
    let target = new Vector3(X(run.px) * 0.45, Math.max(0, py) * 0.4 + up, run.pz - back)
    let look = new Vector3(X(run.px) * 0.5, lookY + Math.max(0, py) * 0.3, run.pz + 7)
    if (replay) {
      // the replay: a low, close angle from the side the trap comes at him, drifting in as the moment comes
      this.replayT += dt
      const h = this.man.root.position
      const side = replay === 'tree' ? new Vector3(3.6, 1.4, 3.2) : replay === 'bees' || replay === 'hive' ? new Vector3(1.3, 2.3, -3.4)
        : replay === 'gap' || replay === 'rot' || replay === 'beaver' ? new Vector3(3.2, 1.2, 1.6) : new Vector3(-2.6, 1.3, 3.0)
      // never below the deck: when he drops into a gap the camera stays up at the edge and looks down after him
      const ground = new Vector3(h.x, Math.max(0, h.y), h.z)
      target = ground.clone().add(side.multiplyScalar(1 - Math.min(0.3, this.replayT * 0.7)))
      look = h.clone().add(new Vector3(0, 1.0, replay === 'tree' ? 0.6 : replay === 'bees' || replay === 'hive' ? 2.5 : 0.3))
      // fixed to him: the slow motion is smooth, so a camera that trails behind would only make him slide about the frame
      this.snap = true
    } else if (run.dead && deadFor > 0) {
      // a cut to a close-up that fits what got him, then a slow push in
      const h = this.man.root.position
      const d = this.deathT, push = 1 - Math.min(0.35, d * 0.25)
      const why = run.dead
      let off: Vector3, at: Vector3
      if (why === 'bees' || why === 'hive') { off = new Vector3(1.4, 1.75, 2.7); at = new Vector3(0, 1.3, 0) }
      else if (why === 'gap' || why === 'rot' || why === 'beaver') {
        // from the edge above, looking down after him as he drops away
        // a gap: from beside the walkway, just at deck height, looking in under it as he drops away;
        // a rotten plank: in front of him, low, as he sinks through the boards with his arms up
        off = why !== 'rot' ? new Vector3(3.7 - h.x, 0.15 - h.y, -0.8) : new Vector3(0.8, 1.5 - h.y, 3.3)
        at = why !== 'rot' ? new Vector3(0, 0.5, 0.15) : new Vector3(0, 0.9, 0)
      } else if (why === 'tree' || why === 'spill' || why === 'swing') { off = new Vector3(2.4, 1.5, 1.8); at = new Vector3(0, 0.45, 0.2) }
      else if (why === 'iron') { off = new Vector3(1.3, 1.6, 2.2); at = new Vector3(0, 1.2, 0) }
      else { off = new Vector3(-1.5, 2.0, 2.5); at = new Vector3(0, 0.8, 0) }
      target = h.clone().add(why === 'gap' || why === 'rot' || why === 'beaver' ? off : off.multiplyScalar(push))
      look = h.clone().add(at)
      if (deadFor < 0.05) this.snap = true
    }
    if (!run.dead && this.time < this.bearShot) {
      // the bear's strike: low and in front of him, a little to the side away from the bear, so both are in the frame
      const h = this.man.root.position
      const k = 1 - (this.bearShot - this.time) / (STRIKE * STRIKE_SPEED)
      // from the side the bear is not on, a little ahead, so the bear stands over him in the frame; a slow push in
      target = h.clone().add(new Vector3(-this.bearShotSide * X(1) * (3.4 - k * 0.6), 1.5, 2.2 - k * 0.3))
      look = h.clone().add(new Vector3(this.bearShotSide * X(1) * 0.3, 1.45, 0.7))
      this.inShot = true
    } else if (this.inShot) { this.inShot = false; this.snap = true; if (!run.dead) this.man.land() }
    if (menu) {
      // in front of him, a little below his face, swaying slowly; he stands in the upper half, above the buttons
      target = new Vector3(X(run.px) + Math.sin(this.time * 0.25) * 0.8, 1.5, run.pz + 4.4)
      look = new Vector3(X(run.px) + (portrait ? 0 : 2.2), portrait ? 0.35 : 1.1, run.pz)
    }
    if (CLOSE) {
      target = SIDE ? new Vector3(X(run.px) - 3.2, 1.6, run.pz + 0.2) : new Vector3(X(run.px) - 1.6, 1.9, run.pz - 2.6)
      look = new Vector3(X(run.px), 1.2, run.pz)
      this.snap = true
    }
    if (COVER) {
      // from the side and a little ahead, low: him with the axe up and the log coming at him both in the frame
      target = new Vector3(X(run.px) + 4.4, 1.2, run.pz + 1.6)
      look = new Vector3(X(run.px), 1.25, run.pz + 0.6)
      this.camera.fov = 46
      this.snap = true
    }
    if (this.snap) { this.camPos.copy(target); this.snap = false }
    else this.camPos.lerp(target, 1 - Math.pow(0.0005, dt))
    this.camera.position.copy(this.camPos)
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt)
      // a smooth wobble, not a new random jump every frame (which on a fast screen, or in slow motion, reads as jerking)
      const a = replay ? 0 : this.shake * 0.18, w = this.time * 38
      this.camera.position.add(new Vector3(Math.sin(w) * Math.cos(w * 0.61) * a, Math.sin(w * 1.37 + 1) * a, 0))
    }
    this.camera.lookAt(look)
    // a soft light from the camera, so faces and the front of things are never in the dark
    this.fill.position.copy(this.camera.position)
    this.fill.target.position.copy(look)
    this.camera.updateProjectionMatrix()

    // the sun's shadow follows the lumberjack
    this.sun.target.position.set(0, 0, run.pz + 3)
    const sd = (this.sun.userData.dir as Vector3 | undefined) ?? new Vector3(-8, 14, -6)
    this.sun.position.set(sd.x, sd.y, run.pz + sd.z + 2)

    // the sun disc far out along the light's direction; the shafts beside the walkway ahead of him
    const sdir = (this.sun.userData.dir as Vector3 | undefined) ?? new Vector3(-8, 14, -6)
    const toSun = new Vector3(sdir.x, sdir.y, -Math.abs(sdir.z) * 4 - 60).normalize()
    this.sunDisc.position.copy(this.camera.position).addScaledVector(toSun, 380)
    this.sunDisc.lookAt(this.camera.position)
    this.sunDisc.scale.setScalar(this.plain ? 0.001 : 34)
    for (const m of this.shafts) {
      const k = m.userData.k as number
      const side = k % 2 ? 1 : -1
      // fixed in the forest as he runs past; one that falls behind comes back far ahead
      const z = run.pz + 6 + ((((k * 11 - run.pz) % 66) + 66) % 66)
      m.position.set(side * (HALF + 3 + (k % 3) * 2.5), 6, z)
      m.rotation.set(0, side * 0.4, -Math.sign(sdir.x || 1) * 0.45)
      ;(m.material as MeshBasicMaterial).opacity = this.shaftPower * (0.07 + 0.03 * Math.sin(this.time * 0.7 + k * 1.7))
    }
    if (this.post) this.post.render()
    else this.renderer.render(this.scene, this.camera)
  }
}

