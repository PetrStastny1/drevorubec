// Reshapes the skinned lumberjack after the owner's design while keeping his skin, rig and animations. Each bone gets
// an edit in its own frame (Y runs along the bone): longer or shorter, thicker across (lateral X, depth Z, eased from
// its start to its end), or bigger as a whole. A vertex goes into the frames of the bones that drive it, is edited
// there, and comes back through the bones' new bind frames, blended by skin weight, so seams stay smooth and every
// part follows its stretched parents. Bone offsets (bind, rest and animated) change the same way, so the clips fit.
import { Float32BufferAttribute, Matrix4, Vector3, VectorKeyframeTrack, type AnimationClip, type Bone, type Object3D, type SkinnedMesh } from 'three'

export interface Edit {
  /** Length along the bone. */
  len?: number
  /** Thickness across (X and Z) at the start and the end of the bone. */
  thick?: [number, number]
  /** Extra width (X) and depth (Z) at the start and the end; for the trunk. */
  wide?: [number, number]
  deep?: [number, number]
  /** Uniform size (hands, boots, head). */
  size?: number
  /** Plain X, Y, Z scale (the root: the body and the IK feet hang off it). */
  scale?: [number, number, number]
}

export type Shape = Record<string, Edit>

const lerp = (a: [number, number] | undefined, t: number) => (a ? a[0] + (a[1] - a[0]) * t : 1)

/** Applies `e` to a point in its bone's own frame (bone length `L`). */
function apply(e: Edit | undefined, d: Vector3, L: number): Vector3 {
  if (!e) return d.clone()
  if (e.size) return d.clone().multiplyScalar(e.size)
  if (e.scale) return new Vector3(d.x * e.scale[0], d.y * e.scale[1], d.z * e.scale[2])
  const t = Math.max(0, Math.min(1, d.y / L))
  const th = lerp(e.thick, t)
  return new Vector3(d.x * th * lerp(e.wide, t), d.y * (e.len ?? 1), d.z * th * lerp(e.deep, t))
}

/** Reshapes the meshes of `model` (as loaded) and returns clip copies whose bone offsets match. */
export function reshape(model: Object3D, clips: AnimationClip[], shape: Shape): AnimationClip[] {
  model.updateMatrixWorld(true)
  const meshes: SkinnedMesh[] = []
  model.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) meshes.push(o as SkinnedMesh) })
  const skeleton = meshes[0]!.skeleton
  const bones = skeleton.bones
  const index = new Map(bones.map((b, i) => [b.name, i]))
  const parentOf = (i: number) => { const p = bones[i]!.parent; return p && index.has(p.name) ? index.get(p.name)! : -1 }
  const oldInv = skeleton.boneInverses.map((m) => m.clone())
  const oldBind = oldInv.map((m) => m.clone().invert())
  // each bone's length in its own frame: its child's offset, else its parent's
  const length = bones.map(() => 0)
  bones.forEach((b, i) => {
    // the child that carries on along the bone (the neck, not the shoulders)
    const kids = b.children.filter((c) => (c as Bone).isBone && !c.name.startsWith('Pole')).sort((a, c) => c.position.y - a.position.y)
    if (kids[0] && kids[0].position.y > 0) length[i] = kids[0].position.y
  })
  bones.forEach((_, i) => { if (!length[i]) { const p = parentOf(i); length[i] = p >= 0 ? length[p]! : 1 } })
  const edit = (i: number, d: Vector3) => apply(shape[bones[i]!.name], d, length[i]!)

  // the new bind frames: parents first, each child's bind offset edited in its parent's frame
  const newBind: Matrix4[] = oldBind.map((m) => m.clone())
  const done = new Set<number>()
  const place = (i: number) => {
    if (done.has(i)) return
    done.add(i)
    const p = parentOf(i)
    if (p < 0) return
    place(p)
    const local = oldInv[p]!.clone().multiply(oldBind[i]!)
    local.setPosition(edit(p, new Vector3().setFromMatrixPosition(local)))
    newBind[i] = newBind[p]!.clone().multiply(local)
  }
  bones.forEach((_, i) => place(i))

  // the vertices
  const v = new Vector3(), out = new Vector3(), d = new Vector3()
  for (const mesh of meshes) {
    const g = mesh.geometry
    // the file's positions are quantized (int16): write the reshaped ones as floats
    const q = g.attributes.position!
    const pos = new Float32BufferAttribute(q.count * 3, 3)
    const si = g.attributes.skinIndex!, sw = g.attributes.skinWeight!
    const bind = mesh.bindMatrix, unbind = mesh.bindMatrix.clone().invert()
    for (let k = 0; k < q.count; k++) {
      v.fromBufferAttribute(q, k).applyMatrix4(bind)
      out.set(0, 0, 0)
      let total = 0
      for (let c = 0; c < 4; c++) {
        const w = sw.getComponent(k, c)
        if (w <= 0) continue
        const i = si.getComponent(k, c)
        d.copy(v).applyMatrix4(oldInv[i]!)
        out.add(edit(i, d).applyMatrix4(newBind[i]!).multiplyScalar(w))
        total += w
      }
      if (total > 0) out.multiplyScalar(1 / total)
      else out.copy(v)
      out.applyMatrix4(unbind)
      pos.setXYZ(k, out.x, out.y, out.z)
    }
    g.setAttribute('position', pos)
    g.computeVertexNormals()
    g.computeBoundingBox()
    g.computeBoundingSphere()
  }
  bones.forEach((_, i) => skeleton.boneInverses[i]!.copy(newBind[i]!).invert())

  // rest pose and clips: a bone's offset is edited in its parent's frame
  const parentByName = new Map<string, number>()
  bones.forEach((b, i) => { const p = parentOf(i); if (p >= 0) parentByName.set(b.name, p) })
  bones.forEach((b, i) => { const p = parentOf(i); if (p >= 0) b.position.copy(edit(p, b.position)) })
  const t = new Vector3()
  return clips.map((clip) => {
    const c = clip.clone()
    for (const tr of c.tracks) {
      const dot = tr.name.lastIndexOf('.')
      const p = parentByName.get(tr.name.slice(0, dot))
      if (p === undefined || tr.name.slice(dot + 1) !== 'position' || !(tr instanceof VectorKeyframeTrack)) continue
      for (let k = 0; k < tr.values.length; k += 3) edit(p, t.fromArray(tr.values, k)).toArray(tr.values, k)
    }
    return c
  })
}
