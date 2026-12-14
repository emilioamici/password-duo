/** Quale piattaforma sei e se l'app è già nella schermata Home (per la guida all'installazione). */
export type Platform = 'ios' | 'android' | 'desktop'

/** iPhone e iPad (compreso l'iPad che si presenta come Mac: ha lo schermo tattile), poi Android, altrimenti computer. */
export function detectPlatform(ua: string, touchPoints = 0): Platform {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) return 'ios'
  if (/Android/i.test(ua)) return 'android'
  return 'desktop'
}

/** True se l'app è aperta dalla schermata Home (modalità «standalone»), non da una scheda del browser. */
export function isInstalled(): boolean {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  } catch { return false }
}
