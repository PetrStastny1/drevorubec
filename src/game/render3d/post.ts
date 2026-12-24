// The finish on the picture. The scene is drawn to the screen exactly as before; then the frame is copied, a soft
// glow is made from its brightest parts (sun, coins, lanterns, snow) at a quarter of the size, and the frame is drawn
// back with the glow, a colour grade (a little more contrast and colour, warm lights, cool shadows) and a vignette.
// Working on the finished picture keeps the game's look and its colours as they were tuned. Slow phones skip it.
import {
  FramebufferTexture, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget,
  type Camera, type Texture, type WebGLRenderer,
} from 'three'

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

/** The bright parts, softly cut above a threshold (in display colours). */
const BRIGHT = `
  uniform sampler2D src; uniform float threshold; varying vec2 vUv;
  void main(){ vec3 c = texture2D(src, vUv).rgb; float l = max(c.r, max(c.g, c.b));
    float k = smoothstep(threshold, threshold + 0.2, l); gl_FragColor = vec4(c * k, 1.0); }`

/** A 9-tap blur along one direction. */
const BLUR = `
  uniform sampler2D src; uniform vec2 dir; varying vec2 vUv;
  void main(){
    vec3 c = texture2D(src, vUv).rgb * 0.227;
    c += (texture2D(src, vUv + dir * 1.385).rgb + texture2D(src, vUv - dir * 1.385).rgb) * 0.316;
    c += (texture2D(src, vUv + dir * 3.231).rgb + texture2D(src, vUv - dir * 3.231).rgb) * 0.070;
    gl_FragColor = vec4(c, 1.0); }`

/** The frame with its glow, graded. warm: 0 neutral … 1 golden hour; night: cooler shade, darker edges. */
const FINAL = `
  uniform sampler2D src; uniform sampler2D glow; uniform float strength; uniform float warm; uniform float night;
  uniform float vignette; uniform float aspect; varying vec2 vUv;
  void main(){
    vec3 c = texture2D(src, vUv).rgb;
    // the glow adds light without blowing out what is already bright
    vec3 g = texture2D(glow, vUv).rgb * strength;
    c = 1.0 - (1.0 - c) * (1.0 - g);
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    // a gentle S-curve for contrast, and a touch more colour
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
    c = mix(vec3(l), c, 1.08);
    // split toning: warm light, cool shade
    vec3 hi = mix(vec3(1.0), vec3(1.05, 1.0, 0.92), warm);
    vec3 lo = mix(vec3(0.97, 0.99, 1.04), vec3(0.9, 0.95, 1.1), night);
    c *= mix(lo, hi, smoothstep(0.2, 0.8, l));
    // the vignette: the corners darken, the middle where he runs stays bright
    vec2 d = (vUv - vec2(0.5, 0.52)) * vec2(aspect, 1.0) * 1.5;
    c *= 1.0 - (vignette + night * 0.12) * smoothstep(0.3, 1.1, dot(d, d));
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }`

export class Post {
  private frame: FramebufferTexture | null = null
  private a = new WebGLRenderTarget(1, 1, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false })
  private b = new WebGLRenderTarget(1, 1, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false })
  private quad = new Mesh(new PlaneGeometry(2, 2))
  private quadScene = new Scene()
  private quadCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private bright = new ShaderMaterial({ vertexShader: VERT, fragmentShader: BRIGHT, uniforms: { src: { value: null }, threshold: { value: 0.78 } }, depthTest: false, depthWrite: false })
  private blur = new ShaderMaterial({ vertexShader: VERT, fragmentShader: BLUR, uniforms: { src: { value: null }, dir: { value: new Vector2() } }, depthTest: false, depthWrite: false })
  private final = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: FINAL, depthTest: false, depthWrite: false,
    uniforms: { src: { value: null }, glow: { value: null }, strength: { value: 0.5 }, warm: { value: 0.5 }, night: { value: 0 }, vignette: { value: 0.22 }, aspect: { value: 0.56 } },
  })

  private renderer: WebGLRenderer
  private scene: Scene
  private camera: Camera

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    this.renderer = renderer
    this.scene = scene
    this.camera = camera
    this.quad.frustumCulled = false
    this.quadScene.add(this.quad)
  }

  setSize(w: number, h: number, pixelRatio: number): void {
    const W = Math.max(1, Math.round(w * pixelRatio)), H = Math.max(1, Math.round(h * pixelRatio))
    this.frame?.dispose()
    this.frame = new FramebufferTexture(W, H)
    const qw = Math.max(1, W >> 2), qh = Math.max(1, H >> 2)
    this.a.setSize(qw, qh)
    this.b.setSize(qw, qh)
    this.final.uniforms.aspect!.value = w / h
  }

  /** warm 0..1 (midday … sunset), night 0..1, glow strength. */
  look(warm: number, night: number, glow: number): void {
    this.final.uniforms.warm!.value = warm
    this.final.uniforms.night!.value = night
    this.final.uniforms.strength!.value = glow
  }

  private pass(mat: ShaderMaterial, to: WebGLRenderTarget | null): void {
    this.quad.material = mat
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.quadScene, this.quadCam)
  }

  render(): void {
    const r = this.renderer
    r.setRenderTarget(null)
    r.render(this.scene, this.camera)
    if (!this.frame) return
    r.copyFramebufferToTexture(this.frame)
    this.bright.uniforms.src!.value = this.frame as Texture
    this.pass(this.bright, this.a)
    for (const [from, to, x, y] of [[this.a, this.b, 1, 0], [this.b, this.a, 0, 1], [this.a, this.b, 2, 0], [this.b, this.a, 0, 2]] as const) {
      this.blur.uniforms.src!.value = from.texture
      ;(this.blur.uniforms.dir!.value as Vector2).set(x / from.width, y / from.height)
      this.pass(this.blur, to)
    }
    this.final.uniforms.src!.value = this.frame
    this.final.uniforms.glow!.value = this.a.texture
    this.pass(this.final, null)
  }
}
