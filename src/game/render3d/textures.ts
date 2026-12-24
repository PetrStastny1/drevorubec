// Small painted canvas textures, made once at start: wood boards, birch bark, pine bark, mist, sign.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three'
import { rng } from '../logic/levels.ts'

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!]
}

function done(c: HTMLCanvasElement, srgb = true): Texture {
  const t = new CanvasTexture(c)
  t.wrapS = t.wrapT = RepeatWrapping
  if (srgb) t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** One board, grain along its length (x), white-based so instance colours tint it. */
export function boardTexture(): Texture {
  const [c, g] = canvas(512, 64)
  const r = rng(11)
  g.fillStyle = '#e9e1d6'
  g.fillRect(0, 0, 512, 64)
  for (let i = 0; i < 40; i++) {
    const y = r() * 64
    g.strokeStyle = `rgba(120,80,50,${0.08 + r() * 0.14})`
    g.lineWidth = 1 + r() * 2
    g.beginPath()
    g.moveTo(0, y)
    for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3 * r())
    g.stroke()
  }
  for (let i = 0; i < 2; i++) {
    const x = 60 + r() * 390, y = 14 + r() * 36
    g.fillStyle = 'rgba(90,55,30,0.45)'
    g.beginPath()
    g.ellipse(x, y, 9, 5, 0, 0, Math.PI * 2)
    g.fill()
  }
  const edge = g.createLinearGradient(0, 0, 0, 64)
  edge.addColorStop(0, 'rgba(60,35,20,0.45)')
  edge.addColorStop(0.12, 'rgba(0,0,0,0)')
  edge.addColorStop(0.88, 'rgba(0,0,0,0)')
  edge.addColorStop(1, 'rgba(60,35,20,0.55)')
  g.fillStyle = edge
  g.fillRect(0, 0, 512, 64)
  return done(c)
}

/** A plank gone soft: the board grain with dark cracks and a few green moss spots. */
export function crackTexture(): Texture {
  const base = boardTexture()
  const src = base.image as HTMLCanvasElement
  const [c, g] = canvas(512, 64)
  g.drawImage(src, 0, 0)
  const r = rng(23)
  g.strokeStyle = 'rgba(35,25,15,0.85)'
  for (let i = 0; i < 7; i++) {
    g.lineWidth = 1.5 + r() * 1.5
    let x = r() * 512, y = r() * 64
    g.beginPath()
    g.moveTo(x, y)
    for (let k = 0; k < 6; k++) { x += 10 + r() * 22; y += (r() - 0.5) * 18; g.lineTo(x, y) }
    g.stroke()
  }
  for (let i = 0; i < 10; i++) {
    g.fillStyle = `rgba(90,120,50,${0.35 + r() * 0.3})`
    g.beginPath()
    g.ellipse(r() * 512, r() * 64, 6 + r() * 10, 3 + r() * 5, r() * 3, 0, Math.PI * 2)
    g.fill()
  }
  base.dispose()
  return done(c)
}

/** White birch bark with black dashes: logs read at a glance against the brown boards. */
export function birchTexture(): Texture {
  const [c, g] = canvas(256, 128)
  const r = rng(5)
  g.fillStyle = '#f1efe9'
  g.fillRect(0, 0, 256, 128)
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(30,28,26,${0.7 + r() * 0.3})`
    g.beginPath()
    g.ellipse(r() * 256, r() * 128, 4 + r() * 16, 1 + r() * 2.5, 0, 0, Math.PI * 2)
    g.fill()
  }
  for (let i = 0; i < 25; i++) {
    g.fillStyle = 'rgba(180,170,150,0.5)'
    g.fillRect(r() * 256, r() * 128, 20 + r() * 40, 1)
  }
  return done(c)
}

/** Rough brown bark for the big trees, stringers and log piles. */
export function barkTexture(): Texture {
  const [c, g] = canvas(128, 256)
  const r = rng(7)
  g.fillStyle = '#8a5b3a'
  g.fillRect(0, 0, 128, 256)
  for (let i = 0; i < 70; i++) {
    const x = r() * 128
    g.strokeStyle = `rgba(${40 + r() * 30},${25 + r() * 15},15,${0.4 + r() * 0.4})`
    g.lineWidth = 1 + r() * 3
    g.beginPath()
    g.moveTo(x, 0)
    for (let y = 0; y <= 256; y += 16) g.lineTo(x + (r() - 0.5) * 6, y)
    g.stroke()
  }
  return done(c)
}

/** Soft cloud blotches for the mist layers far below the walkway (alpha only). */
export function mistTexture(): Texture {
  const [c, g] = canvas(256, 256)
  const r = rng(3)
  for (let i = 0; i < 60; i++) {
    const x = r() * 256, y = r() * 256, rad = 20 + r() * 60
    for (const [dx, dy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad)
      gr.addColorStop(0, 'rgba(255,255,255,0.35)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = gr
      g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2)
    }
  }
  return done(c, false)
}

/** Cut end of a log: rings. */
export function ringsTexture(): Texture {
  const [c, g] = canvas(128, 128)
  g.fillStyle = '#e8c98f'
  g.fillRect(0, 0, 128, 128)
  for (let rad = 6; rad < 64; rad += 6) {
    g.strokeStyle = 'rgba(150,100,50,0.45)'
    g.lineWidth = 2
    g.beginPath()
    g.arc(64, 64, rad, 0, Math.PI * 2)
    g.stroke()
  }
  return done(c)
}

/** A painted wooden sign with a short word. */
export function signTexture(text: string): Texture {
  const [c, g] = canvas(256, 96)
  g.fillStyle = '#7a4a26'
  g.fillRect(0, 0, 256, 96)
  g.strokeStyle = '#4a2a14'
  g.lineWidth = 8
  g.strokeRect(4, 4, 248, 88)
  g.fillStyle = '#ffe9b8'
  g.font = 'bold 56px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, 128, 52)
  const t = done(c)
  t.wrapS = t.wrapT = 1001
  return t
}

/** A soft round glow (white centre fading out), for the sun in the sky. */
export function glowTexture(): Texture {
  const [c, g] = canvas(128, 128)
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(0.18, 'rgba(255,255,255,0.85)')
  gr.addColorStop(0.45, 'rgba(255,255,255,0.22)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  return done(c, false)
}

/** A shaft of light: bright along its middle, fading to the sides and towards its foot. */
export function shaftTexture(): Texture {
  const [c, g] = canvas(64, 256)
  for (let y = 0; y < 256; y++) {
    const gr = g.createLinearGradient(0, 0, 64, 0)
    const a = Math.pow(1 - y / 256, 1.4)
    gr.addColorStop(0, 'rgba(255,255,255,0)')
    gr.addColorStop(0.5, `rgba(255,255,255,${a.toFixed(3)})`)
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, y, 64, 1)
  }
  return done(c, false)
}
