// Packs the lumberjack model into src/models/man.glb (bundled into the script): Quaternius "Animated Men" Smooth_Male_Shirt,
// CC0, exported from FBX by tools/sheet/fbx-run.ts with the clips run, jump, runningjump, swordslash, punch, death, idle.
// Usage: npm run models  (MAN=/tmp/man-raw.glb)
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, quantize, resample, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const MAN = process.env.MAN ?? '/tmp/man-raw.glb'
await MeshoptDecoder.ready
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const man = await io.read(MAN)
for (const animation of man.getRoot().listAnimations()) animation.setName(animation.getName().replace('HumanArmature|Man_', '').toLowerCase())
// The FBX export splits the body into ~190 primitives; merge them into one primitive per material (9 draw calls).
for (const mesh of man.getRoot().listMeshes()) {
  const byMat = new Map<unknown, ReturnType<typeof mesh.listPrimitives>>()
  for (const p of mesh.listPrimitives()) {
    const k = p.getMaterial()
    if (!byMat.has(k)) byMat.set(k, [])
    byMat.get(k)!.push(p)
  }
  for (const [, prims] of byMat) {
    if (prims.length < 2) continue
    const first = prims[0]
    // the exporter writes one shared vertex buffer and one index range per material group: just join the index ranges
    const shared = prims.every((p) => p.getAttribute('POSITION') === first.getAttribute('POSITION'))
    if (!shared) continue
    const idx: number[] = []
    for (const p of prims) { const a = p.getIndices()!.getArray()!; for (let j = 0; j < a.length; j++) idx.push(a[j]) }
    first.getIndices()!.setArray(new Uint32Array(idx))
    for (const p of prims.slice(1)) { mesh.removePrimitive(p); p.dispose() }
  }
}
await man.transform(resample(), dedup(), prune(), weld(), quantize())
await io.write('src/models/man.glb', man)
console.log(`man.glb: ${man.getRoot().listAnimations().map((a) => a.getName()).join(', ')}`)
