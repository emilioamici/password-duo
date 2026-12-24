import type { LucideIcon as IconType } from 'lucide-react'
import type { MemberRec } from '../types'
import { firstName } from '../lib/entries'
import { isLogo } from '../lib/logo'
import { tonal } from './icons'

/** Icona di una voce: il logo dell'account se c'è, altrimenti l'iniziale (o l'icona della categoria) nei toni del colore della voce. */
export function EntryLogo({ title, logo, color, Icon, size = 40, dim = false }: { title: string; logo?: string; color: string; Icon: IconType; size?: number; dim?: boolean }) {
  const cls = `flex shrink-0 items-center justify-center overflow-hidden rounded-full ${dim ? 'opacity-60 grayscale' : ''}`
  if (logo && isLogo(logo)) {
    return (
      <span className={`${cls} bg-white ring-1 ring-inset ring-outline-variant`} style={{ width: size, height: size }} data-testid="entry-logo">
        <img src={logo} alt="" className="h-[66%] w-[66%] object-contain" draggable={false} />
      </span>
    )
  }
  const letter = title.trim().charAt(0).toUpperCase()
  return (
    <span className={`${cls} font-medium`} style={{ width: size, height: size, fontSize: size * 0.45, ...tonal(color) }}>
      {letter || <Icon size={size * 0.55} />}
    </span>
  )
}

/** Badge con i nomi dei familiari con cui è condivisa una password, ciascuno col suo colore. */
export function PeopleTags({ people, max = 4 }: { people: Pick<MemberRec, 'id' | 'name' | 'color' | 'avatar'>[]; max?: number }) {
  if (!people.length) return null
  const shown = people.slice(0, max)
  const rest = people.length - shown.length
  return (
    <>
      {shown.map((m) => (
        <span key={m.id} className="badge" style={tonal(m.color)} data-testid="person-tag">
          <span aria-hidden className="leading-none">{m.avatar}</span>{firstName(m)}
        </span>
      ))}
      {rest > 0 && <span className="badge bg-surface-container-highest text-on-surface-variant">+{rest}</span>}
    </>
  )
}

/** «Scaduta» o «In scadenza» (entro 60 giorni) per carte e documenti. */
export function ExpiryBadge({ state }: { state: 'soon' | 'expired' }) {
  return <span className="badge bg-error-container text-on-error-container" data-testid="expiry-badge">{state === 'expired' ? 'Scaduta' : 'In scadenza'}</span>
}
