// The browser layer: loop, input (tap and swipes on the whole screen, keys), screens and HUD, sound, save, portal SDK.
import '../styles/main.css'
import { endless, ENDLESS_LEG, levels, LEVEL_COUNT, type Level } from '../game/logic/levels.ts'
import { DT, startRun, step, type Act, type Run } from '../game/logic/run.ts'
import { botAct } from '../game/logic/bot.ts'
import { NO_GEAR, revive } from '../game/logic/run.ts'
import { themeFor } from '../game/render3d/themes.ts'
import { dailyGift, OUTFITS, starsFor } from '../game/logic/rewards.ts'
import { buy, ITEMS, maxStep, nextPrice, opensAt, type Item } from '../game/logic/shop.ts'
import { STRIKE, STRIKE_SPEED, World } from '../game/render3d/world.ts'
import { Sound } from '../game/feedback/sound.ts'
import { loadSave, writeSave } from '../game/storage/save.ts'
import { setLanguage, t } from '../i18n/index.ts'
import { icon } from '../ui/icons.ts'
import { createPlatform } from '../platform/index.ts'
import { DEBUG, debugParams } from '../debug.ts'

type Screen = 'title' | 'levels' | 'settings' | 'shop' | 'play' | 'pause' | 'dead' | 'won'

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T
const canvas = $<HTMLCanvasElement>('#world')
const hud = $<HTMLDivElement>('#hud')
const screenEl = $<HTMLDivElement>('#screen')
const platform = createPlatform()
const sound = new Sound()
const save = loadSave()
const all = levels()
const params = new URLSearchParams(location.search)
const testMode = DEBUG && debugParams.has('test')
/** ?test&step: the clock only moves when a capture script calls lj.advance(frames), for videos at true speed. */
const stepped = testMode && params.has('step')
let fakeNow = 0

let world: World
let run: Run
let levelIdx = Math.min(save.unlocked, LEVEL_COUNT - 1)
let screen: Screen = 'title'
let deadFor = 0
/** Seconds of the slow-motion death shot before the card: the full shot the first time a trap gets him, a short one after. */
const DEATH_FULL = Number(debugParams.get('cine') ?? 1.2), DEATH_QUICK = 0.6
let DEATH_SHOT = DEATH_FULL
/** Traps that have already had their full replay this session. */
const replayed = new Set<string>()
/** Two snapshots of the run blended: numbers in between, everything else from the first. */
function mix(a: unknown, b: unknown, f: number): unknown {
  if (typeof a === 'number') return typeof b === 'number' ? a + (b - a) * f : a
  if (Array.isArray(a)) return a.map((x, k) => mix(x, (b as unknown[] | undefined)?.[k], f))
  if (a && typeof a === 'object') {
    const o: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(a)) o[k] = k === 'events' || k === 'level' || k === 'ob' ? v : mix(v, (b as Record<string, unknown> | undefined)?.[k], f)
    return o
  }
  return a
}

/** The last moments of the run, kept to replay in slow motion when he dies (the trap coming at him, then the hit). */
const REPLAY_SEC = 1.0, REPLAY_SPEED = 0.4
let history: { snap: Run; dt: number }[] = []
let replay: { frames: { snap: Run; dt: number }[]; i: number; acc: number; why: string; reacted: boolean; speed: number } | null = null
/** A copy of the run for the replay: its own numbers and obstacle states, the level shared; only the events of this one step. */
const snapshot = (r: Run, events: Run['events']): Run => ({
  ...r,
  gear: { ...r.gear },
  taken: r.taken.slice(),
  pulled: r.pulled.map((p) => (p ? [p[0], p[1], p[2]] : null)),
  obs: r.obs.map((o) => ({ ...o })),
  events,
})
let acc = 0
let queued: Act = 'none'
let bot = debugParams.has('bot')
let gamesPlayed = 0
let shopTab: 'gear' | 'shirts' = 'gear'
/** Stars of the last win, for its card. */
let lastStars = 0
/** Today in the player's own time zone, as the daily gift counts days. */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const outfitOf = (id: string) => OUTFITS.find((o) => o.id === id) ?? OUTFITS[0]!
const starRow = (n: number, cls = '') => `<span class="stars ${cls}">${[0, 1, 2].map((k) => `<i class="${k < n ? 'on' : ''}">${icon('star')}</i>`).join('')}</span>`
/** An ad is on screen (or a level is being started behind one): every input waits. */
let adRunning = false
/** Reset asks twice. */
let resetArmed = false
/** Doubled coins already taken on this win screen. */
let doubled = false
const keyboard = typeof matchMedia !== 'undefined' && matchMedia('(pointer: fine)').matches && !('ontouchstart' in window)
const adHooks = { started: () => { adRunning = true; sound.setForcedMute(true) }, ended: () => sound.setForcedMute(platform.forcedMute()) }
/** The run's coins are added to the save once, when it ends. */
let banked = false
const ITEM_ICON = { axe: 'axe', helmet: 'hardHat', boots: 'footprints', magnet: 'magnet', luck: 'clover', wind: 'heartPulse' } as const satisfies Record<Item, string>
/** Items that come in the named sets (Professional … Legendary); the rest are named by step. */
const SETS: Item[] = ['axe', 'helmet', 'boots']

/** The endless walkway under way: its seed, the leg he is on, and the metres run before this leg. */
let endlessRun: { seed: number; leg: number; dist0: number } | null = null
const endlessDist = () => Math.floor((endlessRun?.dist0 ?? 0) + Math.max(0, run.pz))

function newRun(i: number, play = false, lv?: Level): void {
  levelIdx = i
  // the level after a bear smashed his axe is run with the old basic one; then his own again
  const old = play && save.oldAxe
  run = startRun(lv ?? all[i], save.seenRotten, old ? { ...save.gear, axe: 0 } : save.gear)
  if (old) { save.oldAxe = false; writeSave(save) }
  banked = false
  strikeFor = 0
  world.build(run)
  deadFor = 0
  acc = 0
}

// ---------- screens ----------
function render(html: string, cls = 'veil'): void {
  screenEl.innerHTML = html ? `<div class="layer ${cls}">${html}</div>` : ''
}

function show(next: Screen): void {
  document.body.classList.remove('cine')
  skipHint(false)
  screen = next
  // the tune follows the screen: the quick one while running (quieter when paused), the calm one in the menus, none on the cards
  sound.music(next === 'play' || next === 'pause' ? 'run' : next === 'dead' || next === 'won' ? 'off' : 'menu', run ? run.level.speed / 7 : 1, next === 'pause' ? 0.35 : 1)
  hud.hidden = !(next === 'play' || next === 'dead')
  if (next === 'play') platform.gameplayStart()
  else platform.gameplayStop()
  if (next !== 'settings') resetArmed = false
  const next1 = Math.min(save.unlocked, LEVEL_COUNT - 1)
  switch (next) {
    case 'title': {
      // the first gift waits until the first level is done, so a new player starts by playing
      const gift = save.unlocked > 0 ? dailyGift(save.dailyLast, save.dailyStreak, today()) : null
      render(`
        <div class="logo"><h1>${t('title')}</h1></div>
        <div class="stack">
          <button class="btn go" data-act="play">${icon('play')} ${t('play')}<small>${t('level', { n: next1 + 1 })}</small></button>
          ${(save.stars[LEVEL_COUNT - 1] ?? 0) > 0 ? `<button class="btn go endless" data-act="endless">${icon('infinity')} ${t('endless')}<small>${save.endlessBest ? t('endless.best', { n: save.endlessBest }) : t('endless.new')}</small></button>` : ''}
          <button class="btn shopbtn" data-act="shop">${icon('store')} ${t('shop')}</button>
          <button class="btn" data-act="levels">${icon('map')} ${t('levels')}</button>
          <button class="btn" data-act="settings">${icon('settings')} ${t('settings')}</button>
        </div>
        <div class="wood">${icon('coins', 'gold')} ${save.coins}</div>
        ${gift ? `<div class="gift-veil"><div class="card gift">
          <div class="giftpic">${icon('gift')}</div>
          <h2>${t('gift.title')}</h2>
          <p>${t('gift.day', { n: gift.streak })}</p>
          <div class="gain">${icon('coins', 'gold')} +${gift.coins}</div>
          <button class="btn go" data-act="gift">${icon('check')} ${t('gift.take')}</button>
        </div></div>` : ''}`, 'title')
      break
    }
    case 'levels': {
      const page = Math.floor(levelPage)
      const cells = []
      for (let k = 0; k < 20; k++) {
        const i = page * 20 + k
        if (i >= LEVEL_COUNT) break
        const open = i <= save.unlocked
        cells.push(`<button class="cell ${open ? (i === save.unlocked ? 'next' : '') : 'locked'}" ${open ? `data-level="${i}"` : 'disabled'} aria-label="${t('level', { n: i + 1 })}">${open ? `${i + 1}${save.stars[i] ? starRow(save.stars[i]!, 'mini') : ''}` : icon('lock')}</button>`)
      }
      render(`
        <div class="head"><button class="round" data-act="back" aria-label="${t('back')}">${icon('arrowLeft')}</button><h2>${t('levels')}</h2></div>
        <div class="grid">${cells.join('')}</div>
        <div class="row">
          <button class="btn small" data-act="prev" ${page === 0 ? 'disabled style="opacity:.4"' : ''}>${icon('chevronLeft')}</button>
          <div class="wood">${page * 20 + 1}–${Math.min(LEVEL_COUNT, page * 20 + 20)}</div>
          <button class="btn small" data-act="nextpage" ${page >= 4 ? 'disabled style="opacity:.4"' : ''}>${icon('chevronRight')}</button>
        </div>`)
      break
    }
    case 'settings':
      render(`
        <div class="card">
          <h2>${t('settings')}</h2>
          <button class="btn" data-act="sound">${icon(save.sound ? 'volume2' : 'volumeX')} ${t('sound')}: ${t(save.sound ? 'on' : 'off')}</button>
          <button class="btn" data-act="music">${icon(save.music ? 'music' : 'volumeX')} ${t('music')}: ${t(save.music ? 'on' : 'off')}</button>
          <div class="help">
            <div>${icon('hand')} ${t(keyboard ? 'keys.chop' : 'help.chop')}</div>
            <div>${icon('arrowBigUp')} ${t(keyboard ? 'keys.jump' : 'help.jump')}</div>
            <div>${icon('moveHorizontal')} ${t(keyboard ? 'keys.dodge' : 'help.dodge')}</div>
            <div>${icon('arrowBigDown')} ${t(keyboard ? 'keys.slide' : 'help.slide')}</div>
            <div>${icon('coins')} ${t('help.coins')}</div>
          </div>
          <button class="btn small ${resetArmed ? 'danger' : ''}" data-act="reset">${t(resetArmed ? 'resetSure' : 'resetProgress')}</button>
          <button class="btn small" data-act="back">${icon('arrowLeft')} ${t('back')}</button>
        </div>`)
      break
    case 'shop': {
      const gearRows = ITEMS.map((it) => {
        const price = nextPrice(save.gear, it)
        const pips = Array.from({ length: maxStep(it) }, (_, k) => `<i class="${k < save.gear[it] ? 'on' : ''}"></i>`).join('')
        const lockedTo = opensAt(save.gear, it, save.unlocked + 1)
        const btn = price === null
          ? `<span class="maxed">${icon('check')} ${t('maxed')}</span>`
          : lockedTo !== null ? `<span class="maxed locked">${icon('lock')} ${t('level', { n: lockedTo })}</span>`
          : `<button class="btn small buy" data-act="buy" data-item="${it}" ${save.coins < price ? 'disabled' : ''}>${icon('coins')} ${price}</button>`
        const step = save.gear[it]
        const shown = price === null ? step : step + 1
        const name = SETS.includes(it) ? `${t(`item.${it}`)} · ${t(`set.${shown}`)}` : maxStep(it) > 1 ? `${t(`item.${it}`)} ${shown}` : t(`item.${it}`)
        return `<div class="item ${SETS.includes(it) ? `set${shown}` : 'extra'}"><span class="pic">${icon(ITEM_ICON[it])}</span><div class="what"><b>${name}</b><small>${t(`item.${it}.${shown}`)}</small><span class="pips">${pips}</span></div>${btn}</div>`
      }).join('')
      const shirtRows = OUTFITS.map((o) => {
        const owned = save.outfits.includes(o.id)
        const btn = save.outfit === o.id
          ? `<span class="maxed">${icon('check')} ${t('wearing')}</span>`
          : !owned && o.opens && save.unlocked + 1 < o.opens ? `<span class="maxed locked">${icon('lock')} ${t('level', { n: o.opens })}</span>`
          : owned
            ? `<button class="btn small" data-act="wear" data-item="${o.id}">${icon('shirt')} ${t('wear')}</button>`
            : `<button class="btn small buy" data-act="buyshirt" data-item="${o.id}" ${save.coins < o.price ? 'disabled' : ''}>${icon('coins')} ${o.price}</button>`
        return `<div class="item"><span class="pic swatch" style="--shirt:${o.shirt};--pants:${o.pants}">${icon('shirt')}</span><div class="what"><b>${t(`item.shirt.${o.id}`)}</b></div>${btn}</div>`
      }).join('')
      render(`
        <div class="head"><button class="round" data-act="back" aria-label="${t('back')}">${icon('arrowLeft')}</button><h2>${t('shop')}</h2><div class="wood purse">${icon('coins', 'gold')} ${save.coins}</div></div>
        <div class="tabs"><button class="tab ${shopTab === 'gear' ? 'on' : ''}" data-act="tab" data-item="gear">${icon('axe')} ${t('tab.gear')}</button><button class="tab ${shopTab === 'shirts' ? 'on' : ''}" data-act="tab" data-item="shirts">${icon('shirt')} ${t('tab.shirts')}</button></div>
        <div class="card shop">${shopTab === 'gear' ? gearRows : shirtRows}</div>`)
      break
    }
    case 'play':
      render('', '')
      renderHud()
      break
    case 'pause':
      render(`
        <div class="card">
          <h2>${t('pause')}</h2>
          <button class="btn go" data-act="resume">${icon('play')} ${t('resume')}</button>
          <button class="btn" data-act="retry">${icon('rotateCcw')} ${t('retry')}</button>
          <button class="btn" data-act="settings">${icon('settings')} ${t('settings')}</button>
          <button class="btn" data-act="menu">${icon('house')} ${t('menu')}</button>
        </div>`)
      break
    case 'dead':
      render(`
        <div class="card">
          <h2>${t(`die.${run.dead}`)}</h2>
          <p class="tip">${t(`${keyboard ? 'tipkey' : 'tip'}.${run.dead}`)}</p>
          ${endlessRun ? `<div class="gain">${icon('footprints')} ${endlessDist()} m</div><p>${endlessDist() >= save.endlessBest ? t('endless.record') : t('endless.best', { n: save.endlessBest })}</p>` : ''}
          ${run.coins ? `<div class="gain">${icon('coins', 'gold')} +${run.coins}</div>` : ''}
          <p>${t(keyboard ? 'keyRetry' : 'tapRetry')}</p>
          <button class="btn go" data-act="retry">${icon('rotateCcw')} ${t('retry')}</button>
          ${!run.revived && save.gear.wind > 0 ? `<button class="btn shopbtn" data-act="wind">${icon('heartPulse')} ${t('wind')}</button>` : platform.adsEnabled && !run.revived && (levelIdx > 0 || endlessRun) ? `<button class="btn shopbtn" data-act="revive">${icon('clapperboard')} ${t('revive')}</button>` : ''}
          <button class="btn small" data-act="menu">${icon('house')} ${t('menu')}</button>
        </div>`)
      break
    case 'won':
      render(`
        <div class="card">
          <h2>${levelIdx + 1 >= LEVEL_COUNT ? t('allDone') : t('done')}</h2>
          ${starRow(lastStars, 'big')}
          <p class="tip">${t(`stars.${lastStars}`)}</p>
          <div class="gain">${icon('coins', 'gold')} +${run.coins + (doubled ? bonusCoins() : 0)}</div>
          ${levelIdx + 1 < LEVEL_COUNT ? `<button class="btn go" data-act="next">${icon('play')} ${t('next')}</button>` : ''}
          ${platform.adsEnabled && !doubled ? `<button class="btn shopbtn" data-act="double">${icon('clapperboard')} ${t('double', { n: bonusCoins() })}</button>` : ''}
          <div class="row">
            <button class="btn small" data-act="retry">${icon('rotateCcw')} ${t('retry')}</button>
            <button class="btn small" data-act="shop">${icon('store')} ${t('shop')} · ${icon('coins')} ${save.coins}</button>
            <button class="btn small" data-act="menu" aria-label="${t('menu')}">${icon('house')}</button>
          </div>
        </div>`)
      break
  }
}
let levelPage = 0
let settingsBack: Screen = 'title'
let shopBack: Screen = 'title'

/** The place's name follows its look: the place, and the time of day when it is not plain day. */
function placeName(i: number): string {
  const [place, time] = themeFor(i).key.split('-') as [string, string | undefined]
  return time ? `${t(`where.${place}`)} · ${t(`when.${time}`)}` : t(`where.${place}`)
}

/** A short '+3' that floats up from the lumberjack when a chop pays. */
function popCoins(n: number): void {
  const el = document.createElement('div')
  el.className = 'pop'
  // over the lumberjack's head, wherever he is on screen
  const at = world.heroOnScreen()
  if (at) { el.style.left = `${at.x}px`; el.style.top = `${at.y}px` }
  el.innerHTML = `+${n} ${icon('coins')}`
  hud.append(el)
  setTimeout(() => el.remove(), 900)
}

/** 'Tap to skip' under the cinema bars while the death replay plays. */
function skipHint(on: boolean): void {
  document.getElementById('skip')?.remove()
  if (!on) return
  const el = document.createElement('div')
  el.id = 'skip'
  el.className = 'skip'
  el.textContent = t(keyboard ? 'skipkey' : 'skip')
  document.body.append(el)
}

/** A short banner across the middle of the screen (a new leg of the endless walkway). */
function toast(text: string): void {
  const el = document.createElement('div')
  el.className = 'toast'
  el.textContent = text
  hud.append(el)
  setTimeout(() => el.remove(), 1600)
}

function renderHud(): void {
  hud.innerHTML = `
    <div class="top">
      <button class="round" data-act="pause" aria-label="${t('pause')}">${icon('pause')}</button>
      <div class="info"><div class="lv">${endlessRun ? `${t('endless')} · <span id="dist">${endlessDist()} m</span>` : `${t('level', { n: levelIdx + 1 })} · ${placeName(levelIdx)}`}</div>
      <div class="wd">${icon('coins', 'gold')} <span id="wd">${run.coins}</span>${(run.level.value ?? 1) > 1 ? ` <span class="cv" title="${t('hud.coinvalue')}">×${run.level.value}</span>` : ''} <span id="shield"></span></div></div>
    </div>
    <div class="bar"><i id="prog"></i></div>
    <div id="hint" hidden></div>
    <div id="blind" hidden>BZZZ!</div>`
}

async function startLevel(i: number, lv?: Level): Promise<void> {
  if (adRunning) return
  if (!lv) endlessRun = null
  history = []
  replay = null
  // the portal decides whether a break really shows an ad (Poki and CrazyGames pace them); none before the first level
  gamesPlayed++
  // a break at every natural pause; the portal alone decides how often one really shows an ad
  if (platform.adsEnabled && gamesPlayed > 1) {
    adRunning = true
    platform.gameplayStop()
    try { await platform.midgame(adHooks) } finally { adRunning = false }
  }
  queued = 'none'
  newRun(i, true, lv)
  show('play')
}

/** The endless walkway: a fresh seed each time. */
function startEndless(): Promise<void> {
  const seed = Math.floor(Math.random() * 1e9)
  endlessRun = { seed, leg: 0, dist0: 0 }
  return startLevel(LEVEL_COUNT - 1, endless(seed, 0))
}

/** The end of a leg: straight on into the next one (a new place, a little faster), carrying what he has. */
function nextLeg(): void {
  const e = endlessRun!, prev = run
  history = []
  e.leg++
  e.dist0 += ENDLESS_LEG
  newRun(levelIdx, false, endless(e.seed, e.leg))
  run.coins = prev.coins; run.shield = prev.shield; run.mauled = prev.mauled; run.gear = prev.gear; run.revived = prev.revived
  renderHud()
  toast(t('endless.leg', { n: e.dist0 }))
  // the tune quickens with the walkway
  sound.music('run', run.level.speed / 7)
}

/** Retry: the same level, or a new endless run. */
const retry = () => void (endlessRun ? startEndless() : startLevel(levelIdx))

/** Rewarded ad: a second chance where the run ended. */
async function secondChance(free = false): Promise<void> {
  if (adRunning || !run.dead || run.revived) return
  let watched = free && save.gear.wind > 0
  if (!watched) {
    adRunning = true
    try { watched = await platform.rewarded(adHooks) } finally { adRunning = false }
  }
  if (!watched || !revive(run)) { show('dead'); return }
  queued = 'none'
  acc = 0
  deadFor = 0
  banked = false
  // the coins already banked at the death stay; the run keeps counting from there
  save.coins -= run.coins
  show('play')
}

/** What the ad on the win card adds: the level's coins twice more, and never less than 50. */
const bonusCoins = () => Math.max(50, run.coins * 2)

/** Rewarded ad: more coins for this level. */
async function doubleCoins(): Promise<void> {
  if (adRunning || doubled || !run.won) return
  adRunning = true
  let watched = false
  try { watched = await platform.rewarded(adHooks) } finally { adRunning = false }
  if (watched) { doubled = true; save.coins += bonusCoins(); writeSave(save); sound.win() }
  show('won')
}

screenEl.addEventListener('click', (e) => onAction(e))
hud.addEventListener('click', (e) => onAction(e))
function onAction(e: Event): void {
  if (adRunning) return
  // any first tap starts the sound (and loads the music), not only one on a button
  sound.unlock()
  const el = (e.target as HTMLElement).closest('[data-act],[data-level]') as HTMLElement | null
  // a tap anywhere on the death card (not on a button) is a retry, once the card has been up a moment
  if (!el) { if (screen === 'dead' && deadFor > DEATH_SHOT + 0.4 && !(e.target as HTMLElement).closest('.card')) retry(); return }
  e.stopPropagation()
  sound.unlock()
  sound.click()
  const act = el.dataset.act
  if (el.dataset.level) { void startLevel(Number(el.dataset.level)); return }
  switch (act) {
    case 'play': void startLevel(Math.min(save.unlocked, LEVEL_COUNT - 1)); break
    case 'levels': levelPage = Math.floor(Math.min(save.unlocked, LEVEL_COUNT - 1) / 20); show('levels'); break
    case 'prev': levelPage = Math.max(0, levelPage - 1); show('levels'); break
    case 'nextpage': levelPage = Math.min(4, levelPage + 1); show('levels'); break
    case 'settings': settingsBack = screen === 'pause' ? 'pause' : 'title'; show('settings'); break
    case 'back': if (screen === 'shop' && shopBack === 'won') newRun(Math.min(save.unlocked, LEVEL_COUNT - 1)); show(screen === 'settings' ? settingsBack : 'title'); break
    case 'sound': save.sound = !save.sound; sound.setEnabled(save.sound); writeSave(save); show('settings'); break
    case 'music': save.music = !save.music; sound.setMusic(save.music); writeSave(save); show('settings'); break
    case 'reset':
      if (!resetArmed) { resetArmed = true; show('settings'); break }
      resetArmed = false
      save.unlocked = 0; save.wood = 0; save.coins = 0; save.gear = { ...NO_GEAR }; save.stars = []; save.outfits = ['red']; save.outfit = 'red'; world.wear(OUTFITS[0]!.shirt, OUTFITS[0]!.pants); save.seenRotten = false; writeSave(save); show('settings'); break
    case 'shop': shopBack = screen === 'won' ? 'won' : 'title'; show('shop'); break
    case 'buy': {
      const left = buy(save.gear, el.dataset.item as Item, save.coins, save.unlocked + 1)
      if (left !== null) { save.coins = left; writeSave(save); sound.win() }
      show('shop')
      break
    }
    case 'pause': if (screen === 'play') show('pause'); break
    case 'resume': show('play'); break
    case 'retry': retry(); break
    case 'endless': void startEndless(); break
    case 'revive': void secondChance(); break
    case 'wind': void secondChance(true); break
    case 'tab': shopTab = el.dataset.item === 'shirts' ? 'shirts' : 'gear'; show('shop'); break
    case 'buyshirt': {
      const o = outfitOf(el.dataset.item ?? '')
      if (!save.outfits.includes(o.id) && save.coins >= o.price && !(o.opens && save.unlocked + 1 < o.opens)) { save.coins -= o.price; save.outfits.push(o.id); save.outfit = o.id; world.wear(o.shirt, o.pants); writeSave(save); sound.win() }
      show('shop')
      break
    }
    case 'wear': {
      const o = outfitOf(el.dataset.item ?? '')
      if (save.outfits.includes(o.id)) { save.outfit = o.id; world.wear(o.shirt, o.pants); writeSave(save) }
      show('shop')
      break
    }
    case 'gift': {
      const g = dailyGift(save.dailyLast, save.dailyStreak, today())
      if (g) { save.coins += g.coins; save.dailyLast = today(); save.dailyStreak = g.streak; writeSave(save); sound.win() }
      show('title')
      break
    }
    case 'double': void doubleCoins(); break
    case 'next': void startLevel(Math.min(levelIdx + 1, LEVEL_COUNT - 1)); break
    case 'menu': endlessRun = null; newRun(Math.min(save.unlocked, LEVEL_COUNT - 1)); show('title'); break
  }
}

// ---------- input: one finger on the whole screen ----------
let down: { x: number; y: number; id: number; swiped: boolean } | null = null
canvas.addEventListener('pointerdown', (e) => {
  sound.unlock()
  canvas.setPointerCapture(e.pointerId)
  down = { x: e.clientX, y: e.clientY, id: e.pointerId, swiped: false }
  if (adRunning) return
  if (screen === 'dead' && deadFor > DEATH_SHOT + 0.4) retry()
  // a tap during the replay or the slow-motion shot skips straight to the card
  else if (screen === 'dead' && document.body.classList.contains('cine')) { replay = null; deadFor = Math.max(deadFor, DEATH_SHOT) }
})
canvas.addEventListener('pointermove', (e) => {
  if (!down || down.id !== e.pointerId || down.swiped || screen !== 'play') return
  const dx = e.clientX - down.x, dy = e.clientY - down.y
  const th = Math.max(22, Math.min(window.innerWidth, window.innerHeight) * 0.06)
  if (Math.hypot(dx, dy) < th) return
  down.swiped = true
  // a thumb's swipe up or down curves sideways (a right thumb pulls left as it comes down), so up and down get the
  // wider share: anything within about 53° of vertical counts as a jump or a slide
  queued = Math.abs(dy) > Math.abs(dx) * 0.75 ? (dy < 0 ? 'jump' : 'slide') : dx < 0 ? 'left' : 'right'
})
const release = (e: PointerEvent) => {
  if (!down || down.id !== e.pointerId) return
  if (!down.swiped && screen === 'play') queued = 'chop'
  down = null
}
canvas.addEventListener('pointerup', release)
canvas.addEventListener('pointercancel', () => { down = null })
window.addEventListener('keydown', (e) => {
  sound.unlock()
  const k = e.key
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'PageUp', 'PageDown', 'Home', 'End'].includes(k) && !(e.target as HTMLElement).closest('button')) e.preventDefault()
  if (adRunning) return
  if (k === 'Escape' || k === 'p') { if (screen === 'play') show('pause'); else if (screen === 'pause') show('play'); return }
  if (screen === 'dead' && deadFor > DEATH_SHOT + 0.4 && (k === 'Enter' || k === ' ')) { retry(); return }
  if (screen === 'dead' && document.body.classList.contains('cine') && (k === 'Enter' || k === ' ')) { replay = null; deadFor = Math.max(deadFor, DEATH_SHOT); return }
  if (screen !== 'play') return
  if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') queued = 'jump'
  else if (k === 'ArrowLeft' || k === 'a' || k === 'A') queued = 'left'
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') queued = 'right'
  else if (k === 'ArrowDown' || k === 's' || k === 'S') queued = 'slide'
  else if (k === 'j' || k === 'J' || k === 'Enter') queued = 'chop'
})
window.addEventListener('wheel', (e) => e.preventDefault(), { passive: false })
document.addEventListener('visibilitychange', () => {
  // Hidden page: silence everything on every screen (menus and the result cards play music too), pause a run.
  sound.setHidden(document.hidden)
  if (document.hidden && screen === 'play') show('pause')
})
window.addEventListener('pagehide', () => sound.setHidden(true))
window.addEventListener('pageshow', () => sound.setHidden(document.hidden))

// ---------- loop ----------
function resize(): void {
  world.resize(window.innerWidth, window.innerHeight)
}

let last = performance.now()
/** Frame times while playing: if the phone cannot keep about 45 frames a second, the picture gets lighter once. */
let perfTime = 0, perfFrames = 0, lowered = false
function watchSpeed(dt: number): void {
  if (lowered || screen !== 'play' || document.hidden || dt > 0.25) return
  perfTime += dt
  perfFrames++
  if (perfTime > 3) {
    if (perfFrames / perfTime < 45 && !world.lowerQuality()) lowered = true
    perfTime = 0
    perfFrames = 0
  }
}

let strikeFor = 0
function frame(now: number): void {
  const raw = (now - last) / 1000
  const dt = Math.min(0.05, raw)
  last = now
  if (!testMode) watchSpeed(raw)
  // the bear's paw: a moment of slow motion
  // the bear's strike: the run stands still while its shot plays slowly, then carries on
  const striking = strikeFor > 0 && screen === 'play'
  // the very first level: while a hint is up, the run eases to half speed so a new player has time to read it and act
  const easing = !bot && screen === 'play' && levelIdx === 0 && !endlessRun && !!run?.hint && run.hint !== 'hive'
  const slow = striking ? STRIKE_SPEED : easing ? 0.5 : 1
  if (strikeFor > 0) { strikeFor -= raw; if (strikeFor <= 0 && screen === 'play') document.body.classList.remove('cine') }
  if (screen === 'play') {
    if (!striking) acc += dt * slow
    while (acc >= DT) {
      let act = queued
      queued = 'none'
      if (bot) act = run.hint === 'chop' ? 'chop' : run.hint === 'slide' ? 'slide' : botAct(run)
      const before = run.events.length
      step(run, act)
      acc -= DT
      // one kept frame per logic step (never per screen frame: on a 120 Hz phone every other screen frame has no step,
      // and the slow replay would hold and jump)
      if (!bot) {
        history.push({ snap: snapshot(run, run.events.slice(before)), dt: DT })
        if (history.length > Math.ceil(REPLAY_SEC / DT) + 1) history.shift()
      }
      if (run.dead || run.won) break
    }
    for (const e of run.events) {
      if (e === 'chop') sound.chop(run.chopStreak)
      if (e === 'swing') sound.swing()
      if (e === 'jump') sound.jump()
      if (e === 'land') sound.land()
      if (e === 'bees') sound.bees()
      if (e === 'tree') sound.creak()
      if (e === 'treeland') sound.thud()
      if (e === 'die') { if (run.dead === 'iron') sound.clang(); else sound.fail() }
      if (e === 'win') sound.win()
      if (e === 'coin') sound.coin()
      if (e === 'chopcoin') { sound.coin(); popCoins(run.lastChop) }
      if (e === 'bonk') sound.clang()
      if (e === 'spill' || e === 'barrel' || e === 'beaver' || e === 'seesaw' || e === 'rolltree') sound.land()
      if (e === 'bear') sound.roar()
      // the bear's strike: slow motion and cinema bars while the shot plays (BEAR_SHOT of game time at 0.3 speed)
      if (e === 'mauled') { sound.maul(); strikeFor = STRIKE; document.body.classList.add('cine') }
      if (e === 'slide') sound.swing()
      if (e === 'drop') sound.thud()
    }
    // the end of an endless leg: straight on into the next (the new run is not won, so nothing below fires)
    if (run.won && endlessRun) nextLeg()
    if (run.dead && endlessRun && !banked) save.endlessBest = Math.max(save.endlessBest, endlessDist())
    if ((run.won || run.dead) && !banked) { banked = true; save.coins += run.coins; if (run.mauled) save.oldAxe = true }
    if (run.won) {
      save.wood += run.wood
      if (levelIdx + 1 > save.unlocked && levelIdx + 1 < LEVEL_COUNT) save.unlocked = levelIdx + 1
      save.seenRotten = run.seenRotten
      writeSave(save)
      platform.happytime()
      doubled = false
      lastStars = starsFor(run)
      save.stars[levelIdx] = Math.max(save.stars[levelIdx] ?? 0, lastStars)
      writeSave(save)
      show('won')
      if (bot) setTimeout(() => void startLevel(Math.min(levelIdx + 1, LEVEL_COUNT - 1)), 600)
    } else if (run.dead) {
      save.seenRotten = run.seenRotten
      writeSave(save)
      screen = 'dead'
      platform.gameplayStop()
      deadFor = 0
      // like a fighting game's finishing move: cinema bars, the last second replayed in slow motion from a close angle,
      // then the hit itself in slow motion, before the card
      document.body.classList.add('cine')
      // the first death on a trap gets the whole slow replay (that is how the trap is learnt); later ones a quick look
      const first = !replayed.has(run.dead)
      replayed.add(run.dead)
      DEATH_SHOT = first ? DEATH_FULL : DEATH_QUICK
      if (!bot && history.length > 2) {
        let frames = history
        if (!first) { let total = 0, k = frames.length - 1; for (; k > 0 && total < 0.55; k--) total += frames[k]!.dt; frames = frames.slice(k) }
        replay = { frames, i: 0, acc: 0, why: run.dead, reacted: false, speed: first ? REPLAY_SPEED : 0.55 }
        world.startReplay()
      }
      skipHint(true)
      history = []
    }
    updateHud()
  } else if (screen === 'dead' && !replay) {
    deadFor += dt
    if (bot && deadFor > 1.2) void startLevel(levelIdx)
    if (deadFor >= DEATH_SHOT && document.body.classList.contains('cine') && !document.querySelector('.card')) { document.body.classList.remove('cine'); skipHint(false); show('dead') }
  }
  const menu = screen === 'title' || screen === 'levels' || screen === 'shop' || (screen === 'settings' && settingsBack === 'title')
  const frozen = screen === 'pause' || (screen === 'settings' && settingsBack === 'pause')
  if (replay && screen === 'dead') {
    // show the kept frames at a fraction of their speed; each frame's events (a swing, a jump) only once
    const f = replay.frames[replay.i]!, nx = replay.frames[replay.i + 1]
    // in between two kept frames: blended, so the slow motion glides instead of stepping frame by frame
    world.render(nx ? (mix(f.snap, nx.snap, Math.min(1, replay.acc / f.dt)) as Run) : f.snap, dt * replay.speed, 0, false, replay.why)
    f.snap.events = []
    // he sees it coming: arms up as the tree comes down, swatting as the bees arrive
    if (!replay.reacted && (replay.why === 'tree' || replay.why === 'bees' || replay.why === 'hive') && replay.i / replay.frames.length > 0.62) { replay.reacted = true; world.react(replay.why) }
    replay.acc += dt * replay.speed
    while (replay && replay.acc >= replay.frames[replay.i]!.dt) {
      replay.acc -= replay.frames[replay.i]!.dt
      // a frame skipped over on a slow screen still hands its events (a jump, a swing) to the next one
      const left = replay.frames[replay.i]!.snap.events, next = replay.frames[replay.i + 1]
      if (left.length && next) next.snap.events = [...left, ...next.snap.events]
      replay.i++
      if (replay.i >= replay.frames.length) replay = null
    }
  } else world.render(run, frozen ? 0 : dt * slow * (screen === 'dead' ? (deadFor < DEATH_SHOT ? 0.32 : 0.6) : 1), deadFor, menu)
  run.events.length = 0
  if (!stepped) requestAnimationFrame(frame)
}

function updateHud(): void {
  const prog = document.getElementById('prog')
  if (prog) prog.style.width = `${Math.max(0, Math.min(100, (run.pz / run.level.finish) * 100))}%`
  const dist = document.getElementById('dist')
  if (dist) { const m = `${endlessDist()} m`; if (dist.textContent !== m) dist.textContent = m }
  const wd = document.getElementById('wd')
  if (wd && wd.textContent !== String(run.coins)) wd.textContent = String(run.coins)
  const sh = document.getElementById('shield')
  if (sh && sh.dataset.n !== String(run.shield)) { sh.dataset.n = String(run.shield); sh.innerHTML = run.shield ? `${icon('hardHat')}×${run.shield}` : '' }
  const hint = document.getElementById('hint')
  if (hint) {
    hint.hidden = !run.hint
    if (run.hint) {
      const html = `${icon(run.hint === 'chop' || run.hint === 'hive' ? 'hand' : run.hint === 'jump' ? 'arrowBigUp' : run.hint === 'slide' ? 'arrowBigDown' : 'moveHorizontal')} ${t(`${keyboard ? 'hintkey' : 'hint'}.${run.hint}`)}`
      if (hint.dataset.k !== run.hint) { hint.innerHTML = html; hint.dataset.k = run.hint }
    }
  }
  const blind = document.getElementById('blind')
  if (blind) blind.hidden = !(run.blindUntil > run.t && !run.dead)
}

async function boot(): Promise<void> {
  platform.loadingStart()
  await platform.init()
  setLanguage(platform.locale() ?? params.get('lang') ?? navigator.language)
  document.title = t('title')
  $('#loading').textContent = t('loading')
  sound.setEnabled(save.sound)
  sound.setMusic(save.music)
  sound.setForcedMute(platform.forcedMute())
  platform.onForcedMuteChange((m) => sound.setForcedMute(m))
  world = new World(canvas)
  { const o = outfitOf(save.outfit); world.wear(o.shirt, o.pants) }
  await world.load()
  newRun(levelIdx)
  resize()
  window.addEventListener('resize', resize)
  $('#loading').remove()
  platform.loadingStop()
  show(bot ? 'play' : 'title')
  if (stepped) { last = fakeNow } else requestAnimationFrame(frame)
  if (testMode) Object.assign(window, { lj: { get run() { return run }, start: (i: number) => startLevel(i), endless: () => startEndless(), dist: () => endlessDist(), setBot: (b: boolean) => { bot = b }, screen: () => screen, replay: () => replay && { i: replay.i, n: replay.frames.length, z0: replay.frames[0]!.snap.pz, z1: replay.frames[replay.frames.length - 1]!.snap.pz, why: replay.why }, deadFor: () => deadFor, advance: (n: number) => { for (let i = 0; i < n; i++) frame((fakeNow += 1000 / 60)) }, act: (a: Act) => { queued = a }, probe: () => ((world as unknown as { man: { probe?: () => unknown } }).man.probe?.()) } })
}

void boot()
