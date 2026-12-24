// The environment kit: trees, plants, rocks and obstacle props made in Meshy from the owner's forest picture
// (public/models/, see THIRD_PARTY_NOTICES.md). Each comes as one geometry and one textured material, standing on y = 0
// with its height 1, ready for instancing.
import { Box3, Matrix4, Vector3, type BufferGeometry, type Material, type Mesh, type MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

export const KIT = ['tree_yellow', 'tree_green', 'tree_orange', 'tree_blossom', 'pine', 'pine_snow', 'mushrooms', 'fern', 'boulder', 'stump', 'bush', 'birch_log', 'logpile', 'post', 'hive', 'bear', 'beaver'] as const
export type KitName = (typeof KIT)[number]
export interface Piece { geo: BufferGeometry; mat: Material; /** Width and depth for a height of 1. */ w: number; d: number }

const BASE = import.meta.env?.BASE_URL ?? '/'

export async function loadKit(): Promise<Record<KitName, Piece>> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const out = {} as Record<KitName, Piece>
  await Promise.all(KIT.map(async (name) => {
    const g = await loader.loadAsync(`${BASE}models/${name}.glb`)
    g.scene.updateMatrixWorld(true)
    let mesh: Mesh | null = null
    g.scene.traverse((o) => { if (!mesh && (o as Mesh).isMesh) mesh = o as Mesh })
    const m = mesh as unknown as Mesh
    const geo = m.geometry.clone().applyMatrix4(m.matrixWorld)
    const box = new Box3().setFromBufferAttribute(geo.attributes.position as never)
    const size = box.getSize(new Vector3())
    // stand it on the ground at the origin, one unit tall
    geo.applyMatrix4(new Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2))
    geo.applyMatrix4(new Matrix4().makeScale(1 / size.y, 1 / size.y, 1 / size.y))
    geo.computeBoundingSphere()
    const mat = (m.material as MeshStandardMaterial).clone()
    mat.roughness = 0.9
    mat.metalness = 0
    out[name] = { geo, mat, w: size.x / size.y, d: size.z / size.y }
  }))
  return out
}
