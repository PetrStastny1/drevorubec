import cs from './cs.json'
import en from './en.json'

export type TextKey = keyof typeof en
type Lang = 'en' | 'cs'
const TABLES: Record<Lang, Record<string, string>> = { en, cs }
let lang: Lang = 'en'

export function setLanguage(next: string | null): Lang {
  lang = next?.toLowerCase().startsWith('cs') ? 'cs' : 'en'
  document.documentElement.lang = lang
  return lang
}

export const language = () => lang

export function t(key: TextKey | `${'place' | 'die' | 'hint' | 'hintkey' | 'tip' | 'tipkey' | 'where' | 'when' | 'item' | 'stars' | 'set'}.${string}`, params: Record<string, string | number> = {}): string {
  const text = TABLES[lang][key] ?? TABLES.en[key] ?? key
  return text.replace(/\{(\w+)\}/g, (_, k: string) => String(params[k] ?? ''))
}
