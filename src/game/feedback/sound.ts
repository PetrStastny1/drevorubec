// Web Audio: recorded sounds (Kenney's CC0 RPG Audio and Impact Sounds, rubberduck's CC0 wood sounds, CC0 bear growls
// from the U.S. Fish & Wildlife Service) and two recorded CC0 tunes by RandomMind
// (OpenGameArt: "The Old Tower Inn" for the menus, "Minstrel Dance" for the run), loaded after the first tap so the game
// still opens fast; the bees are synthesised. Sounds and music each have their own switch; an ad or the
// portal can silence everything (forced mute). Files in public/audio/ (see THIRD_PARTY_NOTICES.md).

const SAMPLES = ['chop0', 'chop1', 'chop2', 'chop3', 'chop4', 'coin0', 'coin1', 'jump', 'swing', 'land', 'land2', 'thud', 'clang', 'bell', 'punch', 'creak', 'click', 'split', 'bear0', 'bear1'] as const
type SampleName = (typeof SAMPLES)[number]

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
  private buffers = new Map<string, AudioBuffer>()
  private loading = false
  private playing: { name: string; src: AudioBufferSourceNode; gain: GainNode } | null = null
  private coinRun = 0
  private coinAt = 0
  private lastChop = -1
  private hidden = false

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
    if (!this.hidden) void this.ctx?.resume()
    this.load()
  }

  /** The files, once: the sounds first (small), then the menu tune, then the run's. */
  private load(): void {
    if (this.loading || !this.ctx) return
    this.loading = true
    const base = `${import.meta.env.BASE_URL}audio/`
    const get = async (name: string) => {
      try {
        const res = await fetch(`${base}${name}.mp3`)
        const buf = await this.ctx!.decodeAudioData(await res.arrayBuffer())
        this.buffers.set(name, buf)
        if (name === this.mode) this.startTune()
      } catch { /* that one stays silent */ }
    }
    void (async () => {
      await Promise.all(SAMPLES.map(get))
      await get('menu')
      await get('run')
    })()
  }

  setEnabled(on: boolean): void { this.enabled = on; this.apply() }
  setMusic(on: boolean): void { this.musicOn = on; this.apply() }
  setForcedMute(on: boolean): void { this.forced = on; this.apply() }
  private apply(): void {
    if (!this.master || !this.sfx || !this.bus) return
    const t = this.ctx!.currentTime
    this.master.gain.setTargetAtTime(this.forced ? 0 : 0.7, t, 0.05)
    this.sfx.gain.setTargetAtTime(this.enabled ? 1 : 0, t, 0.05)
    this.bus.gain.setTargetAtTime(this.musicOn ? 0.5 * this.duck : 0, t, 0.2)
  }

  /** Which tune plays; rate quickens the run's tune a little (the endless walkway as it speeds up); duck lowers it (paused). */
  /**
   * The page went to the background (minimised, another tab, the app switched away, the page left): the whole audio
   * context stops, music included, whatever screen is showing. It starts again when the page is back in view.
   */
  setHidden(hidden: boolean): void {
    this.hidden = hidden
    if (!this.ctx) return
    if (hidden) void this.ctx.suspend()
    else void this.ctx.resume()
  }

  music(mode: MusicMode, rate = 1, duck = 1): void {
    this.rate = Math.max(1, Math.min(1.12, 1 + (rate - 1) * 0.25))
    this.duck = duck
    if (this.playing && this.ctx) this.playing.src.playbackRate.setTargetAtTime(mode === 'run' ? this.rate : 1, this.ctx.currentTime, 0.5)
    if (mode !== this.mode) { this.mode = mode; this.startTune() }
    this.apply()
  }

  /** Cross-fades to the tune for the mode (or to silence), looping it. */
  private startTune(): void {
    const c = this.ctx, bus = this.bus
    if (!c || !bus) return
    const t = c.currentTime
    if (this.playing && this.playing.name !== this.mode) {
      const old = this.playing
      old.gain.gain.setTargetAtTime(0, t, 0.25)
      old.src.stop(t + 1.5)
      this.playing = null
    }
    if (this.mode === 'off' || this.playing) return
    const buf = this.buffers.get(this.mode)
    if (!buf) return
    const src = c.createBufferSource()
    src.buffer = buf
    src.loop = true
    src.playbackRate.value = this.mode === 'run' ? this.rate : 1
    const gain = c.createGain()
    gain.gain.setValueAtTime(0, t)
    gain.gain.setTargetAtTime(1, t, 0.3)
    src.connect(gain).connect(bus)
    src.start(t)
    this.playing = { name: this.mode, src, gain }
  }

  /** A recorded sound, a little higher or lower each time so repeats do not sound alike. */
  private play(name: SampleName, vol = 1, rate = 1, spread = 0.06): boolean {
    const c = this.ctx, out = this.sfx, buf = this.buffers.get(name)
    if (!c || !out || !buf) return false
    const src = c.createBufferSource()
    src.buffer = buf
    src.playbackRate.value = rate * (1 - spread / 2 + Math.random() * spread)
    const g = c.createGain()
    g.gain.value = vol
    src.connect(g).connect(out)
    src.start()
    return true
  }

  private noise(at: number, len: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'bandpass'): void {
    const c = this.ctx, out = this.sfx
    if (!c || !out) return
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
    src.connect(f).connect(g).connect(out)
    src.start(c.currentTime + at)
  }
  private tone(at: number, len: number, freq: number, to: number, vol: number, type: OscillatorType = 'sine'): void {
    const c = this.ctx, out = this.sfx
    if (!c || !out) return
    const o = c.createOscillator()
    o.type = type
    const t0 = c.currentTime + at
    o.frequency.setValueAtTime(freq, t0)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + len)
    const g = c.createGain()
    g.gain.setValueAtTime(vol, t0)
    g.gain.exponentialRampToValueAtTime(0.001, t0 + len)
    o.connect(g).connect(out)
    o.start(t0)
    o.stop(t0 + len + 0.02)
  }

  /** The axe biting wood: one of five recorded blows (never the same twice in a row), a touch higher in a streak. */
  chop(streak = 0): void {
    let k = Math.floor(Math.random() * 5)
    if (k === this.lastChop) k = (k + 1) % 5
    this.lastChop = k
    this.play(`chop${k}` as SampleName, 0.95, 1 + Math.min(4, streak) * 0.04)
    // the log giving way under the blade
    this.play('split', 0.28, 1.1, 0.2)
  }
  swing(): void { this.play('swing', 0.5, 1.1) }
  jump(): void { this.play('jump', 0.6, 1.15) }
  land(): void { if (!this.play('land2', 0.7)) this.tone(0, 0.12, 110, 55, 0.4) }
  bees(): void { for (const [f, d] of [[220, 0], [233, 0.04], [208, 0.08]] as const) this.tone(d, 0.9, f, f + 20, 0.07, 'sawtooth') }
  /** A tree giving way. */
  creak(): void { this.play('creak', 0.9, 0.8, 0.1) }
  thud(): void { this.play('thud', 1, 0.7) }
  clang(): void { this.play('clang', 0.8); this.play('bell', 0.35, 1.2) }
  /** The bear: one of two recorded grizzly growls (a synthesised one until they have loaded). */
  roar(): void {
    if (this.play(Math.random() < 0.5 ? 'bear0' : 'bear1', 0.45, 0.95, 0.08)) return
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
    g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.12)
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.85)
    o.connect(lp).connect(g).connect(m)
    o.start(t0); lfo.start(t0)
    o.stop(t0 + 0.9); lfo.stop(t0 + 0.9)
    this.noise(0, 0.6, 400, 0.8, 0.3, 'lowpass')
  }
  /** The bear's paw: a punch, the axe splitting and the helmet ringing. */
  maul(): void { this.play('bear1', 0.4, 0.9, 0); this.play('punch', 1); this.play('split', 0.9, 0.8, 0); this.play('clang', 0.8, 0.9) }
  fail(): void { this.play('punch', 0.9, 0.85) }
  /** The finish: a bell and a shower of coins. */
  win(): void { this.play('bell', 0.6, 1.0, 0); this.play('coin0', 0.8, 1, 0) }
  /** Coins: quick ones in a row ring a little higher each time. */
  coin(): void {
    const c = this.ctx
    if (!c) return
    this.coinRun = c.currentTime - this.coinAt < 0.45 ? Math.min(6, this.coinRun + 1) : 0
    this.coinAt = c.currentTime
    this.play('coin1', 0.55, 1.1 + this.coinRun * 0.05, 0.02)
  }
  click(): void { this.play('click', 0.6, 1.2) }
}
