import { useState } from 'react'
import { Globe, Info, Megaphone, SquarePlus, type LucideIcon as Icon } from 'lucide-react'
import { ABOUT, DUO_APPS_URL, aboutLinks, type AboutLinkId } from '../lib/about'
import { APP_VERSION, RELEASES } from '../lib/releases'
import { Accordion } from './ui'
import { InstallSheet } from './InstallSheet'
import { WhatsNewSheet } from './WhatsNew'

/** Marchi dei social (lucide-react non li ha): LinkedIn come in Trainer Team e Marziali Trainer, gli altri disegnati con forme semplici. */
function BrandIcon({ id, size = 16 }: { id: AboutLinkId; size?: number }) {
  const base = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false, className: 'shrink-0' } as const
  if (id === 'linkedin') return <svg {...base} fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /></svg>
  if (id === 'instagram') return <svg {...base} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" /><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" /></svg>
  return <svg {...base} fill="currentColor"><path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.9 1.2 1.9 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.7 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3" /></svg>
}

/** Riga toccabile: apre un foglio (`onClick`) o una pagina in un'altra scheda (`href`). */
function Row({ icon: I, title, hint, testid, onClick, href }: { icon: Icon; title: string; hint: string; testid: string } & ({ onClick: () => void; href?: never } | { href: string; onClick?: never })) {
  const className = 'state flex w-full items-center gap-2.5 rounded-lg bg-surface p-3 text-left'
  const content = (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"><I size={18} /></span>
      <span className="min-w-0 flex-1"><span className="block text-title-sm emphasized-bold">{title}</span><span className="block text-body-sm text-on-surface-variant">{hint}</span></span>
      <span className="shrink-0 rounded-full bg-secondary-container px-3 py-2 text-label-md text-on-secondary-container">Apri</span>
    </>
  )
  return href
    ? <a href={href} target="_blank" rel="noopener noreferrer" className={className} data-testid={testid}>{content}</a>
    : <button type="button" className={className} data-testid={testid} onClick={onClick}>{content}</button>
}

/** Impostazioni → «Info sull'app»: versione, novità, installazione e chi ha creato l'app. */
export function AppInfo({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const [news, setNews] = useState(false)
  const [install, setInstall] = useState(false)
  const links = aboutLinks()
  return (
    <>
      <Accordion title="Info sull’app" icon={Info} open={open} onToggle={onToggle} summary={`Versione ${APP_VERSION}`}>
        <div className="space-y-3" data-testid="app-info">
          <div className="flex items-center gap-4 pb-1">
            <img src={import.meta.env.BASE_URL + 'pwa-192.png'} alt="" draggable={false} className="h-14 w-14 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <p className="text-title-lg emphasized">Password Duo</p>
              <p className="text-label-lg text-primary" data-testid="app-version">Versione {APP_VERSION}</p>
              <p className="text-body-md text-on-surface-variant">Le password di famiglia, cifrate nel tuo Google Drive.</p>
            </div>
          </div>
          <Row icon={Megaphone} title="Novità" hint="Cosa è cambiato negli ultimi aggiornamenti" testid="whatsnew-row" onClick={() => setNews(true)} />
          <Row icon={SquarePlus} title="Aggiungi alla schermata Home" hint="Come installare l'app sul telefono" testid="install-row" onClick={() => setInstall(true)} />
          <Row icon={Globe} title="Le app Duo" hint="Zenitsu, Mochi e le loro app, su duoapps.it" testid="duoapps-row" href={DUO_APPS_URL} />
          {(ABOUT.author.trim() !== '' || links.length > 0) && (
            <div className="space-y-3 rounded-lg bg-surface p-3" data-testid="app-author">
              {ABOUT.author.trim() !== '' && <div><p className="text-body-md text-on-surface-variant">Creata da</p><p className="text-body-lg">{ABOUT.author}</p></div>}
              {links.length > 0 && (
                <div className="grid grid-cols-1 gap-2 min-[520px]:grid-cols-3">
                  {links.map((l) => (
                    <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" aria-label={`${l.label} · ${ABOUT.author}`} className="btn btn-tonal"><BrandIcon id={l.id} />{l.label}</a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </Accordion>
      {news && <WhatsNewSheet releases={RELEASES} onClose={() => setNews(false)} />}
      {install && <InstallSheet onClose={() => setInstall(false)} />}
    </>
  )
}
