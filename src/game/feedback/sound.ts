// Synthesised Web Audio: chop, swing, jump, land, bees, thud, fail, win. No files to load.
export class Sound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private enabled = true
  private forced = false

  unlock(): void {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext()
        this.master = this.ctx.createGain()
        this.master.connect(this.ctx.destination)
        this.apply()
      } catch { this.ctx = null }
    }
    void this.ctx?.resume()
  }
  setEnabled(on: boolean): void { this.enabled = on; this.apply() }
  setForcedMute(on: boolean): void { this.forced = on; this.apply() }
  private apply(): void { if (this.master) this.master.gain.value = this.enabled && !this.forced ? 0.6 : 0 }

  private noise(at: number, len: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'bandpass'): void {
    const c = this.ctx, m = this.master
    if (!c || !m) return
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2
    const src = c.createBufferSource()
    src.buffer = buf
    const f = c.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    const g = c.createGain()
    g.gain.value = vol
    src.connect(f).connect(g).connect(m)
    src.start(c.currentTime + at)
  }
  private tone(at: number, len: number, freq: number, to: number, vol: number, type: OscillatorType = 'sine'): void {
    const c = this.ctx, m = this.master
    if (!c || !m) return
    const o = c.createOscillator()
    o.type = type
    const t0 = c.currentTime + at
    o.frequency.setValueAtTime(freq, t0)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + len)
    const g = c.createGain()
    g.gain.setValueAtTime(vol, t0)
    g.gain.exponentialRampToValueAtTime(0.001, t0 + len)
    o.connect(g).connect(m)
    o.start(t0)
    o.stop(t0 + len + 0.02)
  }
  /** The axe biting wood: a sharp crack, a deep thunk and a woody knock, a touch higher in a streak. */
  chop(streak = 0): void {
    const up = 1 + Math.min(4, streak) * 0.06
    this.noise(0, 0.05, 3200 * up, 2, 1.0, 'bandpass')
    this.noise(0, 0.14, 900, 1.2, 1.1)
    this.tone(0, 0.16, 190 * up, 70, 0.6, 'triangle')
    this.tone(0.02, 0.09, 520 * up, 380, 0.25, 'square')
  }
  swing(): void { this.noise(0, 0.15, 2400, 0.8, 0.25, 'highpass') }
  jump(): void { this.tone(0, 0.18, 300, 620, 0.2, 'triangle') }
  land(): void { this.noise(0, 0.08, 300, 1, 0.5, 'lowpass') }
  bees(): void { this.tone(0, 0.9, 220, 240, 0.12, 'sawtooth'); this.tone(0.05, 0.9, 233, 260, 0.1, 'sawtooth') }
  /** A tree giving way: a slow, wobbling creak. */
  creak(): void { for (let i = 0; i < 4; i++) this.tone(i * 0.13, 0.16, 140 + i * 25, 95 + i * 20, 0.22, 'sawtooth') }
  thud(): void { this.tone(0, 0.4, 90, 40, 0.8); this.noise(0, 0.3, 200, 0.7, 0.8, 'lowpass') }
  clang(): void { this.tone(0, 0.6, 880, 860, 0.35, 'square'); this.tone(0, 0.6, 1320, 1300, 0.2) }
  fail(): void { this.tone(0, 0.35, 330, 160, 0.3, 'triangle') }
  win(): void { [523, 659, 784, 1047].forEach((f, i) => this.tone(i * 0.1, 0.3, f, f, 0.25, 'triangle')) }
  coin(): void { this.tone(0, 0.08, 1320, 1320, 0.16, 'square'); this.tone(0.07, 0.16, 1760, 1760, 0.14, 'square') }
  click(): void { this.tone(0, 0.05, 900, 700, 0.15, 'triangle') }
}
