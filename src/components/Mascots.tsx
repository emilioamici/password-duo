/** I gattini di Mochi e Zenitsu (provvisori: arriverà l'icona definitiva).
 * - zenitsu: gatto scuro (tema scuro)
 * - mochi: gatto bianco e arancione (tema chiaro)
 * - pair: la coppia
 * - hello, sleep, search, offline, lock: le pose di Money Duo (benvenuto, nulla da mostrare, nessun risultato, connessione da rifare, app bloccata)
 */
export type Mascot = 'zenitsu' | 'mochi' | 'pair' | 'hello' | 'sleep' | 'search' | 'offline' | 'lock'

export function MascotImg({ kind, className = '' }: { kind: Mascot; className?: string }) {
  // immagine decorativa: nessun testo alternativo e non trascinabile
  return <img src={import.meta.env.BASE_URL + `cats/${kind}.png`} alt="" draggable={false} decoding="async" className={`pointer-events-none select-none ${className}`} />
}
