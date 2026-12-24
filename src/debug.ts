/**
 * Debug switches (?test, ?bot, ?cine, ?nopost …) work only on the dev server, or in a build made with VITE_DEBUG=1.
 * Portal builds carry none of them (Poki: no debug code or dev tools in the submission).
 */
// written out in full so the build replaces it with a constant and drops every debug branch from the bundle
export const DEBUG = import.meta.env.DEV || import.meta.env.VITE_DEBUG === '1'
export const debugParams = new URLSearchParams(DEBUG && typeof location !== 'undefined' ? location.search : '')
