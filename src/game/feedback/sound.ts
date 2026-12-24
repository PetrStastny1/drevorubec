// Synthesised Web Audio, no files to load: the sounds of the run (chop, coin, jump, bees, the bear …) and two little folk
// tunes played live by a scheduler (a calm one for the menus, a quick one for the run). Sounds and music each have
// their own switch; an ad or the portal can silence everything (forced mute).

/** G major: semitones of the scale degrees from G. */
const SCALE = [0, 2, 4, 5, 7, 9, 11]
const G3 = 196
const hz = (degree: number, octave = 0) => G3 * 2 ** ((SCALE[((degree % 7) + 7) % 7]! + 12 * (Math.floor(degree / 7) + octave)) / 12)
/** The chords under each bar (root degree): G, D, Em, C. */
const CHORDS = [0, 4, 5, 3]
/** The run's tune, one bar per row, eighth notes as scale degrees (null: rest); twice through, the second time higher. */
const RUN_TUNE: (number | null)[][] = [
  [0, 2, 4, 2, 4, 5, 4, 2], [1, null, 1, 2, 4, 2, 1, null], [2, 4, 5, 4, 2, 4, 2, 0], [3, 2, 1, 2, 0, null, null, null],
  [7, 6, 7, 4, 5, 4, 2, 4], [4, null, 5, 6, 7, 6, 4, null], [5, 7, 9, 7, 5, 4, 2, 4], [3, 4, 5, 4, 2, 1, 0, null],
]
/** The menu's tune: slower and sparer. */
const MENU_TUNE: (number | null)[][] = [
  [4, null, 2, null, 0, null, 2, 4], [4, null, null, 5, 4, null, null, null], [2, null, 4, null, 5, null, 4, 2], [3, null, 2, 1, 0, null, null, null],
]

export type MusicMode = 'off' | 'menu' | 'run'

export class Sound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private sfx: GainNode | null = null
  private bus: GainNode | null = null
  private enabled = true
  private musicOn = true
  private forced = false
  private mode: MusicMode = 'off'
  private rate = 1
  private duck = 1
  private nextAt = 0
  private stepN = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private coinRun = 0
  private coinAt = 0

  unlock(): void {
    // iPhone/iPad: play as media, so the volume buttons set the game's loudness and the silent switch does not cut it off
    // (Safari's Audio Session API; other browsers do not have it and ignore this)
    const nav = navigator as Navigator & { audioSession?: { type: string } }
    if (nav.audioSession && nav.audioSession.type !== 'playback') { try { nav.audioSession.type = 'playback' } catch { /* not allowed here */ } }
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext()
        this.master = this.ctx.createGain()
        this.master.connect(this.ctx.destination)
        this.sfx = this.ctx.createGain()
        this.sfx.connect(this.master)
        this.bus = this.ctx.createGain()
        this.bus.connect(this.master)
        this.apply()
      } catch { this.ctx = null }
    }
    void this.ctx?.resume()
    this.startClock()
  }
  setEnabled(on: boolean): void { this.enabled = on; this.apply() }
  setMusic(on: boolean): void { this.musicOn = on; this.apply() }
  setForcedMute(on: boolean): void { this.forced = on; this.apply() }
  private apply(): void {
    if (!this.master || !this.sfx || !this.bus) return
    const t = this.ctx!.currentTime
    this.master.gain.setTargetAtTime(this.forced ? 0 : 0.6, t, 0.05)
    this.sfx.gain.setTargetAtTime(this.enabled ? 1 : 0, t, 0.05)
    this.bus.gain.setTargetAtTime(this.musicOn && this.mode !== 'off' ? 0.42 * this.duck : 0, t, 0.25)
  }

  /** Which tune plays; rate speeds the run's tune up (the endless walkway as it gets faster); duck lowers it (paused). */
  music(mode: MusicMode, rate = 1, duck = 1): void {
    const changed = mode !== this.mode
    this.mode = mode
    this.rate = Math.max(0.8, Math.min(1.35, rate))
    this.duck = duck
    if (changed) this.stepN = 0
    this.apply()
  }

  private startClock(): void {
    if (this.timer || !this.ctx) return
    // a look-ahead scheduler: every 50 ms, book the notes of the next 0.25 s on the audio clock
    this.timer = setInterval(() => {
      const c = this.ctx
      if (!c || c.state !== 'running') return
      if (this.nextAt < c.currentTime) this.nextAt = c.currentTime + 0.05
      while (this.nextAt < c.currentTime + 0.25) {
        if (this.mode !== 'off' && this.musicOn && !this.forced) this.playStep(this.nextAt)
        const bpm = this.mode === 'menu' ? 84 : 128 * this.rate
        this.nextAt += 60 / bpm / 2
        this.stepN++
      }
    }, 50)
  }

  /** One eighth note of the tune: melody, bass, a chord on the off-beats and light drums. */
  private playStep(at: number): void {
    const menu = this.mode === 'menu'
    const tune = menu ? MENU_TUNE : RUN_TUNE
    const bars = tune.length
    const bar = Math.floor(this.stepN / 8) % bars, e = this.stepN % 8
    const root = CHORDS[bar % 4]!
    const eighth = 60 / (menu ? 84 : 128 * this.rate) / 2
    const note = tune[bar]![e]
    if (note !== null && note !== undefined) this.pluck(at, hz(note, 1), menu ? 0.55 : 0.32, menu ? 0.16 : 0.2)
    // the bass: root on the beat, fifth on the next one (oom-pah)
    if (e % 2 === 0) this.bassNote(at, hz(e % 4 === 0 ? root : root + 4, -1), eighth * 1.8, menu ? 0.28 : 0.36)
    // the chord: a soft strum on the off-beats
    else if (!menu || e % 4 === 3) for (const d of [0, 2, 4]) this.pluck(at + d * 0.008, hz(root + d), 0.18, 0.05)
    if (menu) { if (e % 2 === 1) this.hat(at, 0.025); return }
    // drums: a kick on 1 and 3, a brush on 2 and 4, a shaker on every eighth
    if (e === 0 || e === 4) this.kick(at)
    if (e === 2 || e === 6) this.brush(at)
    this.hat(at, e % 2 ? 0.05 : 0.03)
  }

  private env(at: number, len: number, vol: number, bus: GainNode): GainNode {
    const g = this.ctx!.createGain()
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(vol, at + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, at + len)
    g.connect(bus)
    return g
  }
  /** A banjo-like pluck: a bright square and a triangle through a closing filter. */
  private pluck(at: number, f: number, len: number, vol: number): void {
    const c = this.ctx, b = this.bus
    if (!c || !b) return
    const g = this.env(at, len, vol, b)
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(f * 6, at)
    lp.frequency.exponentialRampToValueAtTime(f * 1.5, at + len)
    lp.connect(g)
    for (const [type, k, v] of [['square', 1, 0.35], ['triangle', 2, 0.65]] as const) {
      const o = c.createOscillator()
      o.type = type
      o.frequency.value = f * k
      const og = c.createGain()
      og.gain.value = v
      o.connect(og).connect(lp)
      o.start(at)
      o.stop(at + len + 0.05)
    }
  }
  private bassNote(at: number, f: number, len: number, vol: number): void {
    const c = this.ctx, b = this.bus
    if (!c || !b) return
    const o = c.createOscillator()
    o.type = 'triangle'
    o.frequency.value = f
    o.connect(this.env(at, len, vol, b))
    o.start(at)
    o.stop(at + len + 0.05)
  }
  private kick(at: number): void {
    const c = this.ctx, b = this.bus
    if (!c || !b) return
    const o = c.createOscillator()
    o.frequency.setValueAtTime(120, at)
    o.frequency.exponentialRampToValueAtTime(45, at + 0.12)
    o.connect(this.env(at, 0.16, 0.5, b))
    o.start(at)
    o.stop(at + 0.2)
  }
  private noiseOn(bus: GainNode | null, at: number, len: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'bandpass'): void {
    const c = this.ctx
    if (!c || !bus) return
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
    src.connect(f).connect(g).connect(bus)
    src.start(at)
  }
  private brush(at: number): void { this.noiseOn(this.bus, at, 0.12, 2200, 0.7, 0.22) }
  private hat(at: number, vol: number): void { this.noiseOn(this.bus, at, 0.04, 8000, 1, vol, 'highpass') }

  private noise(at: number, len: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'bandpass'): void {
    if (this.ctx) this.noiseOn(this.sfx, this.ctx.currentTime + at, len, freq, q, vol, type)
  }
  private tone(at: number, len: number, freq: number, to: number, vol: number, type: OscillatorType = 'sine'): void {
    const c = this.ctx, m = this.sfx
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

  /** The axe biting wood: a sharp crack, a hollow knock and a deep thunk, each blow a little different, higher in a streak. */
  chop(streak = 0): void {
    const up = (1 + Math.min(4, streak) * 0.06) * (0.96 + Math.random() * 0.08)
    this.noise(0, 0.04, 3400 * up, 2, 1.0)
    this.noise(0, 0.18, 620 * up, 7, 1.4)
    this.tone(0, 0.18, 170 * up, 60, 0.65, 'triangle')
    this.tone(0.012, 0.08, 480 * up, 330, 0.22, 'square')
  }
  swing(): void { this.noise(0, 0.16, 1800, 0.7, 0.3, 'highpass') }
  /** A whoosh up and a springy little boing. */
  jump(): void { this.noise(0, 0.22, 900, 0.6, 0.35); this.tone(0, 0.2, 280, 640, 0.14, 'triangle') }
  land(): void { this.tone(0, 0.12, 110, 55, 0.4); this.noise(0, 0.08, 300, 1, 0.45, 'lowpass') }
  bees(): void { for (const [f, d] of [[220, 0], [233, 0.04], [208, 0.08]] as const) this.tone(d, 0.9, f, f + 20, 0.09, 'sawtooth') }
  /** A tree giving way: a slow, wobbling creak. */
  creak(): void { for (let i = 0; i < 4; i++) this.tone(i * 0.13, 0.16, 140 + i * 25, 95 + i * 20, 0.22, 'sawtooth') }
  thud(): void { this.tone(0, 0.4, 90, 40, 0.8); this.noise(0, 0.3, 200, 0.7, 0.8, 'lowpass') }
  clang(): void { this.tone(0, 0.7, 880, 860, 0.3, 'square'); this.tone(0, 0.9, 1320, 1300, 0.18); this.tone(0, 1.1, 2210, 2190, 0.08) }
  /** The bear: a low growl that rises to a roar. */
  roar(): void {
    const c = this.ctx, m = this.sfx
    if (!c || !m) return
    const t0 = c.currentTime
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(70, t0)
    o.frequency.linearRampToValueAtTime(130, t0 + 0.35)
    o.frequency.linearRampToValueAtTime(85, t0 + 0.8)
    const lfo = c.createOscillator(), lg = c.createGain()
    lfo.frequency.value = 22; lg.gain.value = 14
    lfo.connect(lg).connect(o.frequency)
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.value = 700
    const g = c.createGain()
    g.gain.setValueAtTime(0.001, t0)
    g.gain.exponentialRampToValueAtTime(0.55, t0 + 0.12)
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.85)
    o.connect(lp).connect(g).connect(m)
    o.start(t0); lfo.start(t0)
    o.stop(t0 + 0.9); lfo.stop(t0 + 0.9)
    this.noise(0, 0.6, 400, 0.8, 0.35, 'lowpass')
  }
  /** The bear's paw: a crack of wood and a ring of the helmet. */
  maul(): void { this.noise(0, 0.12, 2600, 1.5, 1.2); this.thud(); this.clang() }
  fail(): void { this.tone(0, 0.22, 392, 330, 0.25, 'triangle'); this.tone(0.2, 0.45, 311, 150, 0.28, 'triangle') }
  /** A little fanfare: an arpeggio up and a chord. */
  win(): void {
    ;[523, 659, 784, 1047].forEach((f, i) => this.tone(i * 0.09, 0.3, f, f, 0.22, 'triangle'))
    for (const f of [523, 659, 784]) this.tone(0.4, 0.9, f, f, 0.12, 'triangle')
  }
  /** A bell; quick coins in a row ring a little higher each time. */
  coin(): void {
    const c = this.ctx
    if (!c) return
    this.coinRun = c.currentTime - this.coinAt < 0.45 ? Math.min(7, this.coinRun + 1) : 0
    this.coinAt = c.currentTime
    const f = 1319 * 2 ** (SCALE[this.coinRun % 7]! / 12)
    this.tone(0, 0.22, f, f, 0.14)
    this.tone(0, 0.3, f * 2, f * 2, 0.05)
    this.tone(0.05, 0.25, f * 1.5, f * 1.5, 0.06)
  }
  click(): void { this.tone(0, 0.05, 900, 700, 0.15, 'triangle') }
}
