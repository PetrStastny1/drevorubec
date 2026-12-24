/**
 * Debug switches (?test, ?bot, ?cine, ?nopost …) work only on the dev server, or in a build made with VITE_DEBUG=1.
 * Portal builds carry none of them (Poki: no debug code or dev tools in the submission).
 */
const env = (import.meta as { env?: { DEV?: boolean; VITE_DEBUG?: string } }).env
export const DEBUG = !!env && (env.DEV === true || env.VITE_DEBUG === '1')
export const debugParams = new URLSearchParams(DEBUG && typeof location !== 'undefined' ? location.search : '')
