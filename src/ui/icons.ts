// Lucide icons (ISC), inlined as SVG.
import arrowBigUp from 'lucide-static/icons/arrow-big-up.svg?raw'
import arrowLeft from 'lucide-static/icons/arrow-left.svg?raw'
import axe from 'lucide-static/icons/axe.svg?raw'
import arrowBigDown from 'lucide-static/icons/arrow-big-down.svg?raw'
import clapperboard from 'lucide-static/icons/clapperboard.svg?raw'
import heart from 'lucide-static/icons/heart.svg?raw'
import gift from 'lucide-static/icons/gift.svg?raw'
import shirt from 'lucide-static/icons/shirt.svg?raw'
import check from 'lucide-static/icons/check.svg?raw'
import footprints from 'lucide-static/icons/footprints.svg?raw'
import music from 'lucide-static/icons/music.svg?raw'
import infinity from 'lucide-static/icons/infinity.svg?raw'
import hardHat from 'lucide-static/icons/hard-hat.svg?raw'
import store from 'lucide-static/icons/store.svg?raw'
import chevronLeft from 'lucide-static/icons/chevron-left.svg?raw'
import chevronRight from 'lucide-static/icons/chevron-right.svg?raw'
import hand from 'lucide-static/icons/hand.svg?raw'
import house from 'lucide-static/icons/house.svg?raw'
import lock from 'lucide-static/icons/lock.svg?raw'
import map from 'lucide-static/icons/map.svg?raw'
import moveHorizontal from 'lucide-static/icons/move-horizontal.svg?raw'
import pause from 'lucide-static/icons/pause.svg?raw'
import play from 'lucide-static/icons/play.svg?raw'
import rotateCcw from 'lucide-static/icons/rotate-ccw.svg?raw'
import settings from 'lucide-static/icons/settings.svg?raw'
import star from 'lucide-static/icons/star.svg?raw'
import treePine from 'lucide-static/icons/tree-pine.svg?raw'
import volume2 from 'lucide-static/icons/volume-2.svg?raw'
import volumeX from 'lucide-static/icons/volume-x.svg?raw'
import magnet from 'lucide-static/icons/magnet.svg?raw'
import clover from 'lucide-static/icons/clover.svg?raw'
import heartPulse from 'lucide-static/icons/heart-pulse.svg?raw'

/** A gold coin with a little pine stamped on it (drawn here, so it reads as a coin, not a chain link). */
const coins = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffc63a" stroke="#a86e00" stroke-width="2"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="#d89a10" stroke-width="1.5"/><path d="M12 7.5l3 4.2h-1.6l2.2 3.3H8.4l2.2-3.3H9z" fill="#a86e00"/></svg>'

const ICONS = { music, infinity, magnet, clover, heartPulse, gift, shirt, clapperboard, heart, arrowBigDown, arrowBigUp, arrowLeft, axe, check, coins, footprints, hardHat, store, chevronLeft, chevronRight, hand, house, lock, map, moveHorizontal, pause, play, rotateCcw, settings, star, treePine, volume2, volumeX }
export type IconName = keyof typeof ICONS

export function icon(name: IconName, cls = ''): string {
  return `<span class="icon ${cls}" aria-hidden="true">${ICONS[name]}</span>`
}
