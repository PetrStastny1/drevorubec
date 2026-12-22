// The treetop walkway, drawn with three.js. Reads the run, never changes it. Logic x is mirrored (three.js looks down +z with +x to the left).
import {
  ACESFilmicToneMapping, AmbientLight, BackSide, BoxGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Fog,
  Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, Object3D, PCFSoftShadowMap,
  PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, BufferGeometry, Float32BufferAttribute, Quaternion, Scene, ShaderMaterial,
  SphereGeometry, SRGBColorSpace, Vector3, WebGLRenderer, type Material, type Texture,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { rng } from '../logic/levels.ts'
import { baitX, HALF, hivePhase, LANE_W, laneBit, SPILL_ROLL, treeFall, type ObState, type Run } from '../logic/run.ts'
import { barkTexture, birchTexture, boardTexture, mistTexture, ringsTexture, signTexture } from './textures.ts'
import { loadMan, type Man } from './man.ts'

const X = (x: number) => -x
const SIDE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('side')
const CLOSE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('close')
const UP = new Vector3(0, 1, 0)
/** Spill: the free lane and the blocked lane next to it, whose top log rolls over. */
const spillLanes = (lanes: number) => {
  const to = [-1, 0, 1].find((l) => !(lanes & laneBit(l))) ?? 0
  const from = to === 0 ? (lanes & 4 ? 1 : -1) : 0
  return { to, from }
}

interface ObView {
  root: Group
  parts: Object3D[]
  swarm?: Points
}

interface Chip { mesh: Mesh; v: Vector3; spin: Vector3; life: number }

export class World {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(55, 1, 0.1, 500)
  private sun = new DirectionalLight('#ffe2b8', 2.4)
  private level = new Group()
  private views: ObView[] = []
  private man!: Man
  private makeMan!: () => Man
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
    this.renderer.shadowMap.type = PCFSoftShadowMap
  }

  async load(): Promise<void> {
    this.makeMan = await loadMan()
    this.tex = { board: boardTexture(), birch: birchTexture(), bark: barkTexture(), mist: mistTexture(), rings: ringsTexture(), sign: signTexture('CÍL') }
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
      leaf: new MeshLambertMaterial({ color: '#ffffff', flatShading: true }),
      hive: new MeshStandardMaterial({ color: '#e7a92b', roughness: 0.6 }),
      hiveBand: new MeshStandardMaterial({ color: '#9a5a14', roughness: 0.7 }),
      honey: new MeshStandardMaterial({ color: '#ffb31a', roughness: 0.2, emissive: '#5a3000' }),
      lantern: new MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffae3a', emissiveIntensity: 1.4 }),
      chip: new MeshStandardMaterial({ color: '#f3e7cf', roughness: 0.8 }),
      chipDark: new MeshStandardMaterial({ color: '#3a3330', roughness: 0.8 }),
      sign: new MeshStandardMaterial({ map: this.tex.sign, roughness: 0.8 }),
      rot: new MeshStandardMaterial({ map: this.tex.board, color: '#8f9a6a', roughness: 1 }),
      gold: new MeshStandardMaterial({ color: '#ffc63a', roughness: 0.28, metalness: 0.55, emissive: '#7a5200', emissiveIntensity: 0.6 }),
    }
    this.buildSky()
  }

  // ---------- static surroundings ----------
  private buildSky(): void {
    const s = this.scene
    const horizon = new Color('#f2dcb6')
    s.fog = new Fog(horizon, 30, 170)
    s.background = horizon
    const sky = new Mesh(
      new SphereGeometry(400, 24, 12),
      new ShaderMaterial({
        side: BackSide, depthWrite: false, fog: false,
        uniforms: { top: { value: new Color('#5f9fe0') }, mid: { value: new Color('#a9cdef') }, bottom: { value: horizon } },
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.15 ? mix(mid, top, clamp((h-0.15)/0.6,0.0,1.0)) : mix(bottom, mid, clamp((h+0.05)/0.2,0.0,1.0)); gl_FragColor = vec4(c,1.0); }',
      }),
    )
    sky.renderOrder = -1
    s.add(sky)
    s.add(new HemisphereLight('#cfe3ff', '#6b4a2b', 1.35))
    s.add(new AmbientLight('#ffffff', 0.25))
    this.sun.position.set(-8, 14, -6)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    const sc = this.sun.shadow.camera
    sc.left = -9; sc.right = 9; sc.top = 12; sc.bottom = -8; sc.near = 1; sc.far = 50
    this.sun.shadow.bias = -0.0008
    s.add(this.sun, this.sun.target)

    // the forest: stylised pines rising from the mist far below
    const r = rng(42)
    const crown = mergeGeometries([
      new ConeGeometry(1, 1.1, 7).translate(0, 0.55, 0),
      new ConeGeometry(0.8, 1.0, 7).translate(0, 1.15, 0),
      new ConeGeometry(0.58, 0.9, 7).translate(0, 1.7, 0),
      new ConeGeometry(0.36, 0.7, 7).translate(0, 2.2, 0),
    ])!
    const N = 520
    const crowns = new InstancedMesh(crown, this.mats.leaf, N)
    const trunks = new InstancedMesh(new CylinderGeometry(0.1, 0.16, 1, 6).translate(0, 0.5, 0), new MeshLambertMaterial({ color: '#5a3a24' }), N)
    const m = new Matrix4(), q = new Quaternion(), col = new Color()
    const greens = ['#2f6b3a', '#3b7d3f', '#2a5e45', '#4a8a3a', '#356f4f', '#5c8f3e']
    for (let i = 0; i < N; i++) {
      const side = r() < 0.5 ? -1 : 1
      const far = i > N * 0.7
      const x = side * (far ? 30 + r() * 60 : 5.5 + r() * 26)
      const z = -40 + r() * 360
      const ax = Math.abs(x)
      const top = far ? 6 + r() * 28 : ax < 11 ? -6 + r() * 5 : ax < 18 ? -3 + r() * 12 : 2 + r() * 20
      const base = -42
      const h = top - base
      const crownH = Math.min(h * 0.6, 16 + r() * 8)
      const rad = crownH * (0.2 + r() * 0.06)
      q.setFromAxisAngle(UP, r() * Math.PI * 2)
      m.compose(new Vector3(x, base + h - crownH, z), q, new Vector3(rad, crownH / 2.55, rad))
      crowns.setMatrixAt(i, m)
      crowns.setColorAt(i, col.set(greens[Math.floor(r() * greens.length)]).multiplyScalar(0.85 + r() * 0.3))
      m.compose(new Vector3(x, base, z), q, new Vector3(rad * 0.9, h - crownH * 0.7, rad * 0.9))
      trunks.setMatrixAt(i, m)
    }
    crowns.receiveShadow = false
    s.add(crowns, trunks)

    // mist layers below the walkway
    for (const [y, a, rep] of [[-6, 0.45, 4], [-12, 0.7, 5], [-20, 0.95, 6]] as const) {
      const t = this.tex.mist.clone(); t.repeat.set(rep, rep * 3); t.needsUpdate = true
      const mesh = new Mesh(new PlaneGeometry(260, 520), new MeshBasicMaterial({ color: '#fff5e8', alphaMap: t, transparent: true, opacity: a, depthWrite: false }))
      mesh.rotation.x = -Math.PI / 2
      mesh.position.set(0, y, 150)
      this.mist.push(mesh)
      s.add(mesh)
    }
    const floor = new Mesh(new PlaneGeometry(600, 900), new MeshBasicMaterial({ color: '#efe0c4' }))
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, -30, 150)
    s.add(floor)

    // drifting leaves near the camera
    const leafGeo = new PlaneGeometry(0.14, 0.2)
    const leafMats = ['#d9731f', '#e9a52b', '#9bb03a', '#b8441c'].map((c) => new MeshLambertMaterial({ color: c, side: DoubleSide }))
    for (let i = 0; i < 30; i++) {
      const leaf = new Mesh(leafGeo, leafMats[i % leafMats.length])
      leaf.position.set((r() - 0.5) * 14, r() * 8, r() * 40)
      leaf.rotation.set(r() * 6, r() * 6, 0)
      this.leaves.push(leaf)
      s.add(leaf)
    }
    s.add(this.level)
  }

  // ---------- per level ----------
  build(run: Run): void {
    this.scene.remove(this.level)
    this.level.traverse((o) => { if ((o as InstancedMesh).isInstancedMesh) (o as InstancedMesh).dispose() })
    this.level = new Group()
    this.scene.add(this.level)
    this.views = []
    for (const c of this.chips) this.scene.remove(c.mesh)
    this.chips = []
    const lv = run.level
    const gaps = lv.obs.filter((o) => o.kind === 'gap')
    const rots = lv.obs.filter((o) => o.kind === 'rot')
    const inGap = (z: number) => gaps.some((g) => z > g.z && z < g.z + g.len)
    const zStart = -16, zEnd = lv.finish + 14
    const r = rng(lv.place * 31 + lv.obs.length)
    const q = new Quaternion(), col = new Color()

    // boards across the walkway
    const boards: Matrix4[] = [], colors: Color[] = []
    const rotBoards: Matrix4[] = []
    const tones = ['#c7865a', '#b87a50', '#d19466', '#a96d46']
    for (let z = zStart; z < zEnd; z += 0.31) {
      const zc = z + 0.14
      if (inGap(zc)) continue
      let rotMask = 0
      for (const o of rots) if (zc > o.z && zc < o.z + o.len) rotMask |= o.lanes
      const yaw = (r() - 0.5) * 0.025
      q.setFromAxisAngle(UP, yaw)
      const tone = col.set(tones[Math.floor(r() * tones.length)]).multiplyScalar(0.9 + r() * 0.2).clone()
      if (!rotMask || !run.seenRotten) {
        boards.push(new Matrix4().compose(new Vector3((r() - 0.5) * 0.08, -0.07, zc), q, new Vector3(HALF * 2 - 0.1, 0.1, 0.27)))
        colors.push(tone)
      } else {
        for (let l = -1; l <= 1; l++) {
          const w = l === 0 ? LANE_W - 0.03 : LANE_W + 0.18
          const mat = new Matrix4().compose(new Vector3(X(l * (LANE_W + 0.1)), -0.07, zc), q, new Vector3(w, 0.1, 0.27))
          if (rotMask & laneBit(l)) rotBoards.push(mat)
          else { boards.push(mat); colors.push(tone) }
        }
      }
    }
    const boardGeo = new BoxGeometry(1, 1, 1)
    const im = new InstancedMesh(boardGeo, this.mats.board, boards.length)
    boards.forEach((b, i) => { im.setMatrixAt(i, b); im.setColorAt(i, colors[i]) })
    im.receiveShadow = true
    this.level.add(im)
    if (rotBoards.length) {
      const rm = new InstancedMesh(boardGeo, this.mats.rot, rotBoards.length)
      rotBoards.forEach((b, i) => rm.setMatrixAt(i, b))
      rm.receiveShadow = true
      this.level.add(rm)
    }

    // solid spans between gaps: stringers, posts, ropes, beams below
    const spans: [number, number][] = []
    let s0 = zStart
    for (const g of [...gaps].sort((a, b) => a.z - b.z)) { spans.push([s0, g.z]); s0 = g.z + g.len }
    spans.push([s0, zEnd])
    const posts: Matrix4[] = [], beams: Matrix4[] = [], ropes: Matrix4[] = [], lanterns: Matrix4[] = []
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
        beams.push(new Matrix4().compose(new Vector3(X(side * (HALF - 0.12)), -0.3, (a + b) / 2), new Quaternion(), new Vector3(0.32, 0.34, L)))
        const px = X(side * (HALF + 0.05))
        let n = 0
        for (let z = a + 0.3; z < b - 0.2; z += 2.1, n++) {
          posts.push(new Matrix4().compose(new Vector3(px, 0.5, z), new Quaternion(), new Vector3(0.13, 1.24, 0.13)))
          if (n % 3 === 1) lanterns.push(new Matrix4().compose(new Vector3(px, 1.32, z), new Quaternion(), new Vector3(0.18, 0.2, 0.18)))
          if (z + 2.1 < b - 0.2) {
            for (const [y, sag] of [[1.08, 0.09], [0.55, 0.06]]) {
              const p1 = new Vector3(px, y, z), p2 = new Vector3(px, y, z + 2.1)
              const mid = p1.clone().add(p2).multiplyScalar(0.5); mid.y -= sag
              ropeAt(p1, mid, 0.045); ropeAt(mid, p2, 0.045)
            }
          }
        }
      }
      for (let z = a + 0.6; z < b - 0.3; z += 2.6)
        beams.push(new Matrix4().compose(new Vector3(0, -0.55, z), new Quaternion(), new Vector3(HALF * 2 + 0.6, 0.24, 0.26)))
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
    inst(new CylinderGeometry(0.5, 0.5, 1, 8), this.mats.post, posts, true)
    inst(new CylinderGeometry(0.5, 0.5, 1, 5), this.mats.rope, ropes)
    inst(new SphereGeometry(0.5, 10, 8), this.mats.lantern, lanterns)

    // broken ends at the gaps
    for (const g of gaps) {
      for (const [z, dir] of [[g.z, 1], [g.z + g.len, -1]] as const) {
        for (let i = 0; i < 3; i++) {
          const b = new Mesh(boardGeo, this.mats.board)
          b.scale.set(0.9 + r() * 0.5, 0.08, 0.26)
          b.position.set(X((i - 1) * 1.5 + (r() - 0.5) * 0.5), -0.45, z + dir * 0.1)
          b.rotation.set(dir * (0.9 + r() * 0.5), (r() - 0.5) * 0.5, 0)
          this.level.add(b)
        }
      }
    }

    // big support trees beside the walkway, with a little platform and lantern
    let side = 1
    for (let z = 6; z < zEnd - 4; z += 16 + r() * 5) {
      if (gaps.some((g) => Math.abs(g.z - z) < 4) || lv.obs.some((o) => o.kind === 'tree' && Math.abs(o.z + 7 - z) < 9)) continue
      const tx = X(side * (HALF + 1.8))
      const trunk = new Mesh(new CylinderGeometry(0.75, 0.95, 56, 12), this.mats.trunk)
      trunk.position.set(tx, -14, z)
      trunk.castShadow = true
      this.level.add(trunk)
      const crown = new Mesh(new ConeGeometry(3.4, 7, 8), new MeshLambertMaterial({ color: '#336e3d', flatShading: true }))
      crown.position.set(tx, 12, z)
      const crown2 = new Mesh(new ConeGeometry(2.6, 5, 8), crown.material)
      crown2.position.set(tx, 15.5, z)
      this.level.add(crown, crown2)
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
      const geo = new CylinderGeometry(0.3, 0.3, 0.07, 22)
      geo.rotateX(Math.PI / 2)
      this.coins = new InstancedMesh(geo, this.mats.gold, cs.length)
      this.coins.castShadow = true
      this.level.add(this.coins)
    } else this.coins = null

    this.man = this.makeMan()
    this.man.dress(run.gear)
    this.level.add(this.man.root)
    this.man.land()
    this.snap = true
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
          const trunk = new Mesh(new CylinderGeometry(0.32, 0.45, 9, 10), this.mats.trunk)
          trunk.position.y = 4.5
          trunk.castShadow = true
          const c1 = new Mesh(new ConeGeometry(1.8, 3.2, 8), new MeshLambertMaterial({ color: '#2f6e3a', flatShading: true }))
          c1.position.y = 8
          const c2 = new Mesh(new ConeGeometry(1.3, 2.6, 8), c1.material)
          c2.position.y = 9.8
          c1.castShadow = c2.castShadow = true
          pivot.add(trunk, c1, c2)
          root.add(pivot)
          parts.push(pivot)
        }
        break
      }
      case 'bait': {
        const g = new Group()
        const post = new Mesh(new CylinderGeometry(0.05, 0.05, 1.6, 6), this.mats.post)
        post.position.y = 0.8
        const hive = new Mesh(new SphereGeometry(0.34, 14, 12), this.mats.hive)
        hive.scale.set(1, 1.25, 1)
        hive.position.y = 1.35
        const band = new Mesh(new CylinderGeometry(0.35, 0.35, 0.08, 14), this.mats.hiveBand)
        band.position.y = 1.3
        const drip = new Mesh(new SphereGeometry(0.12, 10, 8), this.mats.honey)
        drip.position.set(0, 0.95, -0.15)
        g.add(post, hive, band, drip)
        g.position.x = X(baitX(o))
        root.add(g)
        parts.push(g)
        const swarm = this.swarm(26)
        swarm.position.set(X(baitX(o)), 1.4, 0)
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
        const body = new Mesh(new SphereGeometry(0.75, 16, 14), this.mats.hive)
        body.scale.set(1.3, 1.1, 1)
        for (const y of [-0.3, 0, 0.3]) {
          const band = new Mesh(new CylinderGeometry(0.78 * Math.cos(y), 0.78 * Math.cos(y), 0.08, 16), this.mats.hiveBand)
          band.scale.set(1.3, 1, 1)
          band.position.y = y
          hive.add(band)
        }
        hive.add(body)
        hive.position.y = 2.2
        root.add(hive)
        parts.push(hive)
        const swarm = this.swarm(60)
        swarm.position.set(0, 2.2, -0.6)
        root.add(swarm)
        return { root, parts, swarm }
      }
      default:
        break
    }
    return { root, parts }
  }

  /** A stack of three logs in one lane. */
  private stack(l: number): Group {
    const g = new Group()
    for (const [dx, y] of [[-0.33, 0.24], [0.33, 0.24], [0, 0.66]]) {
      const logm = new Mesh(new CylinderGeometry(0.24, 0.24, 1.4, 10), this.mats.pileBark)
      logm.rotation.x = Math.PI / 2
      logm.position.set(dx!, y!, 0)
      logm.castShadow = true
      const cut = new Mesh(new CylinderGeometry(0.23, 0.23, 0.02, 10), this.mats.rings)
      cut.rotation.x = Math.PI / 2
      cut.position.set(dx!, y!, -0.71)
      g.add(logm, cut)
    }
    g.position.set(X(l * LANE_W), 0, 0)
    return g
  }

  private swarm(n: number): Points {
    const r = rng(n * 13)
    const pos: number[] = []
    for (let i = 0; i < n; i++) pos.push((r() - 0.5) * 1.4, (r() - 0.5) * 1.0, (r() - 0.5) * 1.4)
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
    return new Points(geo, new PointsMaterial({ color: '#1d1a12', size: 0.09 }))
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

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  /** Draws one frame. menu: slow fly-along view without the run moving. */
  render(run: Run, dt: number, deadFor: number, menu: boolean): void {
    this.time += dt
    const t = run.t
    // react to new run events
    for (const e of run.events) {
      if (e === 'swing') this.man.swing()
      if (e === 'jump') this.man.jump()
      if (e === 'land') this.man.land()
      if (e === 'die') { this.man.die(); this.shake = 0.35 }
      if (e === 'win') this.man.idle()
      if (e === 'bonk') { this.man.bonk(run.shield === 0); this.shake = Math.max(this.shake, 0.25) }
      if (e === 'coin') this.burst(new Vector3(X(run.px), Math.max(0, run.py) + 1.2, run.pz + 0.4), 8, this.mats.gold, 0.6)
      if (e === 'chop') {
        const at = new Vector3(X(run.px), 0.6, run.pz + 1.2)
        this.burst(at, 18, this.mats.chip, 1)
        this.burst(at, 8, this.mats.chipDark, 0.8)
        this.shake = Math.max(this.shake, 0.15)
      }
    }

    // the lumberjack
    const m = this.man
    m.root.position.set(X(run.px), Math.max(run.py, -30), run.pz)
    m.root.rotation.set(0, run.veering ? -0.6 : 0, 0)
    m.run(run.level.speed)
    m.update(dt * (run.hint ? 0.25 : 1))

    // obstacles
    run.obs.forEach((s, i) => {
      const v = this.views[i]
      if (!v) return
      const o = s.ob
      if ((o.kind === 'log') && s.done) {
        const k = t - s.t0
        v.parts.forEach((p, j) => {
          const sx = j === 0 ? -1 : 1
          p.position.set(X(sx * (HALF / 2 + k * 6)), 0.38 + k * 4 - k * k * 12, k * 2)
          p.rotation.z = sx * k * 4
        })
        if (k > 1.4) v.root.visible = false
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
        const pivot = v.parts[side]
        const k = treeFall(run, s)
        const wob = !s.landed && (t - s.t0) < (o.warn ? 0.6 : 0) ? Math.sin(t * 60) * 0.06 : 0
        const yaw = Math.atan2(X(s.tipX) - X(s.baseX), s.tipZ - s.baseZ)
        pivot.rotation.set(0, 0, 0)
        pivot.rotateY(yaw)
        pivot.rotateX(k * k * 1.53 + wob)
        if (k >= 1 && !(pivot.userData.thud)) { pivot.userData.thud = true; this.shake = Math.max(this.shake, 0.3) }
      } else if (o.kind === 'tree' && o.warn) {
        // a faint creak before it falls: the near trees sway a little
        for (const p of v.parts) p.rotation.x = Math.sin(this.time * 2 + o.z) * 0.01
      }
      if (v.swarm) {
        v.swarm.rotation.y = this.time * 5
        v.swarm.rotation.z = this.time * 2
        if (o.kind === 'bait' && s.done) {
          const k = Math.min(1, (t - s.t0) / 0.4)
          v.swarm.scale.setScalar(1 + k * 1.5)
          const target = new Vector3(X(run.px), Math.max(run.py, -20) + 1.6, run.pz - o.z)
          v.swarm.position.lerp(target, 0.2)
        }
        if (o.kind === 'hive') {
          if (s.done) {
            const k = t - s.t0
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
        this.coinM.compose(new Vector3(X(c.lane * LANE_W), c.y + Math.sin(this.time * 3 + c.z) * 0.06, c.z), this.coinQ, new Vector3(scale, scale, scale))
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
      if (c.mesh.position.y < 0.02 && c.v.y < 0 && Math.abs(c.mesh.position.x) < HALF) { c.mesh.position.y = 0.02; c.v.multiplyScalar(0.35); c.v.y = Math.abs(c.v.y) * 0.4 }
      if (c.life <= 0) { this.scene.remove(c.mesh); this.chips.splice(i, 1) }
    }

    // leaves and mist drift
    for (const [i, l] of this.leaves.entries()) {
      l.position.x += Math.sin(this.time * 1.3 + i) * 0.5 * dt
      l.position.y -= 0.5 * dt
      l.rotation.x += 1.5 * dt
      l.rotation.y += 1 * dt
      if (l.position.y < -3 || l.position.z < run.pz - 6) l.position.set((Math.random() - 0.5) * 14, 8, run.pz + 5 + Math.random() * 35)
    }
    this.mist.forEach((ms, i) => {
      const map = (ms.material as MeshBasicMaterial).alphaMap
      if (map) map.offset.set(this.time * 0.004 * (i + 1), this.time * 0.002)
    })

    // camera
    const portrait = this.camera.aspect < 1
    this.camera.fov = portrait ? 66 : 55
    const back = portrait ? 7.2 : 6.6, up = portrait ? 4.6 : 4.0
    const py = Math.max(run.py, -6)
    let target = new Vector3(X(run.px) * 0.45, Math.max(0, py) * 0.4 + up, run.pz - back)
    let look = new Vector3(X(run.px) * 0.5, 1 + Math.max(0, py) * 0.3, run.pz + 7)
    if (run.dead && deadFor > 0) {
      const k = Math.min(1, deadFor / 0.8)
      target = target.lerp(new Vector3(X(run.px) + 1.6, py + 2.2, run.pz - 3.2), k * 0.8)
      look = look.lerp(new Vector3(X(run.px), py + 0.9, run.pz), k)
    }
    if (menu) {
      target = new Vector3(Math.sin(this.time * 0.2) * 1.2, 3.6, run.pz - 6)
      look = new Vector3(0, 1.2, run.pz + 10)
    }
    if (CLOSE) {
      target = SIDE ? new Vector3(X(run.px) - 3.2, 1.6, run.pz + 0.2) : new Vector3(X(run.px) - 1.6, 1.9, run.pz - 2.6)
      look = new Vector3(X(run.px), 1.2, run.pz)
      this.snap = true
    }
    if (this.snap) { this.camPos.copy(target); this.snap = false }
    else this.camPos.lerp(target, 1 - Math.pow(0.0005, dt))
    this.camera.position.copy(this.camPos)
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt)
      const a = this.shake * 0.35
      this.camera.position.add(new Vector3((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, 0))
    }
    this.camera.lookAt(look)
    this.camera.updateProjectionMatrix()

    // the sun's shadow follows the lumberjack
    this.sun.target.position.set(0, 0, run.pz + 3)
    this.sun.position.set(-8, 14, run.pz - 4)

    this.renderer.render(this.scene, this.camera)
  }
}

