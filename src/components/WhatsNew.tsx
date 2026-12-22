import { useState } from 'react'
import { Sparkles } from './symbols'
import { APP_VERSION, readSeenVersion, unseenReleases, writeSeenVersion, type Release } from '../lib/releases'
import { Sheet } from './ui'

function ReleaseBlock({ r }: { r: Release }) {
  const date = new Date(r.date + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <section className="mb-3 rounded-2xl bg-surface-container-high p-4" data-testid="release">
      <h3 className="flex items-baseline justify-between text-title-md"><span>Versione {r.version}</span><span className="text-label-md text-on-surface-variant">{date}</span></h3>
      <ul className="mt-2 list-disc space-y-2 pl-5 text-body-md">{r.it.map((x) => <li key={x}>{x}</li>)}</ul>
    </section>
  )
}

/** Foglio con le novità: dopo un aggiornamento solo quelle nuove, da Impostazioni tutta la cronologia. */
export function WhatsNewSheet({ releases, onClose }: { releases: Release[]; onClose: () => void }) {
  return (
    <Sheet open onClose={onClose} title="Cosa c'è di nuovo" footer={<button className="btn-primary w-full" onClick={onClose}>Ok</button>}>
      <p className="mb-3 flex items-center gap-2 text-body-sm text-on-surface-variant"><Sparkles size={20} className="text-primary" />Password Duo è stata aggiornata alla versione {APP_VERSION}.</p>
      {releases.map((r) => <ReleaseBlock key={r.version} r={r} />)}
    </Sheet>
  )
}

/** Dopo un aggiornamento mostra le novità una volta sola, con la cassaforte sbloccata. Alla prima apertura su un dispositivo non c'è nulla di «nuovo»: si parte da qui. */
export function WhatsNewAuto() {
  const [list, setList] = useState<Release[]>(() => {
    const seen = readSeenVersion()
    if (seen === null) { writeSeenVersion(); return [] }
    return unseenReleases(seen)
  })
  if (list.length === 0) return null
  return <WhatsNewSheet releases={list} onClose={() => { writeSeenVersion(); setList([]) }} />
}
