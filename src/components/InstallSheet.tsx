import { useEffect, useState } from 'react'
import { Check, Compass, Download, EllipsisVertical, Share, SquarePlus } from './symbols'
import { detectPlatform, isInstalled, type Platform } from '../lib/platform'
import { Segmented, Sheet, SheetClose } from './ui'

type InstallEvent = Event & { prompt: () => Promise<unknown> }
let deferred: InstallEvent | null = null
const listeners = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallEvent; listeners.forEach((f) => f()) })
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((f) => f()) })
}

function Step({ n, icon, children }: { n: number; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-4">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary-container text-label-lg text-on-secondary-container">{n}</span>
      <span className="min-w-0 flex-1 pt-1 text-body-lg">{children}</span>
      <span className="mt-1 text-primary">{icon}</span>
    </li>
  )
}

/** Come mettere l'app nella schermata Home: i passi cambiano con il telefono (iPhone/iPad, Android, computer). */
function InstallGuide() {
  const [platform, setPlatform] = useState<Platform>(() => detectPlatform(navigator.userAgent, navigator.maxTouchPoints))
  const [, force] = useState(0)
  useEffect(() => { const f = () => force((n) => n + 1); listeners.add(f); return () => { listeners.delete(f) } }, [])
  const install = () => { const d = deferred; deferred = null; force((n) => n + 1); void d?.prompt() }
  return (
    <div className="space-y-3" data-testid="install-guide">
      {isInstalled() && <p className="flex items-center gap-2 notice bg-success-container text-on-success-container"><Check size={18} />Fatto: stai già usando Password Duo dalla schermata Home.</p>}
      <Segmented value={platform} onChange={setPlatform} options={[{ id: 'ios', label: 'iPhone / iPad' }, { id: 'android', label: 'Android' }, { id: 'desktop', label: 'Computer' }]} />
      {platform === 'ios' && (
        <ol className="space-y-3">
          <Step n={1} icon={<Compass size={24} />}>Apri Password Duo in Safari (non dentro un'altra app come Mail o WhatsApp).</Step>
          <Step n={2} icon={<Share size={24} />}>Tocca il tasto Condividi: il quadrato con la freccia verso l'alto, nella barra in basso (su iPad in alto).</Step>
          <Step n={3} icon={<SquarePlus size={24} />}>Scorri il menu e tocca «Aggiungi alla schermata Home».</Step>
          <Step n={4} icon={<Check size={24} />}>Tocca «Aggiungi» in alto a destra. L'icona di Password Duo compare tra le tue app.</Step>
          <li className="notice bg-surface-container-highest text-on-surface-variant">Aprila sempre da quell'icona: così si apre a tutto schermo e resta collegata a Google.</li>
        </ol>
      )}
      {platform === 'android' && (
        <ol className="space-y-3">
          <Step n={1} icon={<Compass size={24} />}>Apri Password Duo in Chrome.</Step>
          <Step n={2} icon={<EllipsisVertical size={24} />}>Tocca il menu ⋮ in alto a destra.</Step>
          <Step n={3} icon={<SquarePlus size={24} />}>Tocca «Installa app» (o «Aggiungi a schermata Home») e conferma.</Step>
          {deferred && <button className="btn btn-filled w-full" onClick={install}><Download size={18} />Installa ora</button>}
          <li className="notice bg-surface-container-highest text-on-surface-variant">Poi aprila dall'icona di Password Duo, a tutto schermo.</li>
        </ol>
      )}
      {platform === 'desktop' && (
        <ol className="space-y-3">
          <Step n={1} icon={<Compass size={24} />}>Apri Password Duo in Chrome o Edge.</Step>
          <Step n={2} icon={<Download size={24} />}>Clicca l'icona «Installa» nella barra dell'indirizzo (a destra), oppure il menu ⋮ → «Installa Password Duo».</Step>
          {deferred && <button className="btn btn-filled w-full" onClick={install}><Download size={18} />Installa ora</button>}
          <li className="notice bg-surface-container-highest text-on-surface-variant">Pensata per il telefono, ma funziona anche così, in una finestra tutta sua.</li>
        </ol>
      )}
    </div>
  )
}

/** Impostazioni → «Aggiungi alla schermata Home». */
export function InstallSheet({ onClose }: { onClose: () => void }) {
  return <Sheet open onClose={onClose} kind="dialog" title="Aggiungi alla schermata Home" footer={<SheetClose className="btn btn-filled">Ok</SheetClose>}><InstallGuide /></Sheet>
}
