import type { Lang } from './types'

/** Accepts 2.5 and 2,5, and 1,234 as a thousand in English. Returns null when it is not a positive number. */
export function parseQty(s: string, lang: Lang): number | null {
  let v = s.replace(/[\s\u00a0]/g, '')
  if (lang === 'en' && /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) v = v.replaceAll(',', '')
  v = v.replace(',', '.')
  return /^\d{1,7}(\.\d+)?$/.test(v) && Number(v) <= 1_000_000 ? Math.round(Number(v) * 1000) / 1000 : null
}
