import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
const name = new URLSearchParams(location.search).get('f')!
const obj = await new FBXLoader().loadAsync(`/fbx/${name}.fbx`)
const info: string[] = []
obj.traverse((o: any) => { if (o.isMesh) info.push(`${o.name}:${(Array.isArray(o.material) ? o.material : [o.material]).map((m: any) => m.name + '#' + m.color.getHexString()).join(',')}`) })
;(window as any).info = { anims: obj.animations.map((a) => `${a.name}(${a.duration.toFixed(2)})`), meshes: info }
const keep = (new URLSearchParams(location.search).get('keep') ?? '').split(',').filter(Boolean)
if (keep.length) {
  obj.animations = obj.animations.filter((a) => keep.includes(a.name))
  const glb = await new GLTFExporter().parseAsync(obj, { binary: true, animations: obj.animations }) as ArrayBuffer
  const bytes = new Uint8Array(glb); let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  ;(window as any).glb = btoa(s)
}
document.title = 'done'
