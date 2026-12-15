import type { LucideIcon } from 'lucide-react'
import type { MemberRec } from '../types'
import { firstName } from '../lib/entries'
import { isLogo } from '../lib/logo'

/** Icona di una voce: il logo dell'account se c'è, altrimenti l'iniziale (o l'icona della categoria) sul colore della voce. */
export function EntryLogo({ title, logo, color, Icon, size = 44, dim = false }: { title: string; logo?: string; color: string; Icon: LucideIcon; size?: number; dim?: boolean }) {
  const cls = `flex shrink-0 items-center justify-center overflow-hidden rounded-2xl shadow-inner ${dim ? 'opacity-60 grayscale' : ''}`
  if (logo && isLogo(logo)) {
    return (
      <span className={`${cls} border border-line bg-white`} style={{ width: size, height: size }} data-testid="entry-logo">
        <img src={logo} alt="" className="h-[78%] w-[78%] object-contain" draggable={false} />
      </span>
    )
  }
  const letter = title.trim().charAt(0).toUpperCase()
  return (
    <span className={`${cls} font-extrabold text-white`} style={{ width: size, height: size, fontSize: size * 0.4, background: `linear-gradient(135deg, ${color}, ${color}aa)` }}>
      {letter || <Icon size={size * 0.45} />}
    </span>
  )
}

/** Badge (stile tag di Money Duo) con i nomi dei familiari con cui è condivisa una password, ciascuno col suo colore. */
export function PeopleTags({ people, max = 4 }: { people: Pick<MemberRec, 'id' | 'name' | 'color' | 'avatar'>[]; max?: number }) {
  if (!people.length) return null
  const shown = people.slice(0, max)
  const rest = people.length - shown.length
  return (
    <>
      {shown.map((m) => (
        <span key={m.id} className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-ink" style={{ background: `${m.color}2e`, boxShadow: `inset 0 0 0 1px ${m.color}55` }} data-testid="person-tag">
          <span aria-hidden className="text-[10px] leading-none">{m.avatar}</span>{firstName(m)}
        </span>
      ))}
      {rest > 0 && <span className="rounded-full bg-line/70 px-2 py-0.5 text-[11px] font-semibold text-muted">+{rest}</span>}
    </>
  )
}

/** «Scaduta» o «In scadenza» (entro 60 giorni) per carte e documenti. */
export function ExpiryBadge({ state, small = false }: { state: 'soon' | 'expired'; small?: boolean }) {
  return <span className={`rounded-full bg-exp/10 px-2 py-0.5 font-semibold text-exp ${small ? 'text-[11px]' : ''}`} data-testid="expiry-badge">{state === 'expired' ? 'Scaduta' : 'In scadenza'}</span>
}
