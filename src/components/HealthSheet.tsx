import { AlertTriangle, BellRing, CheckCircle2, History, Repeat2, ShieldAlert, ShieldCheck, ShieldQuestion, type LucideIcon as Icon } from 'lucide-react'
import { LoadingIndicator, WavyProgress, scoreRole } from './Loading'
import { useState } from 'react'
import { ISSUE_LABEL, ageDays, reminderOf, reminderText, scoreLabel, type Issue } from '../lib/health'
import { checkPasswords } from '../lib/hibp'
import { breachesCheckedAt, putBreaches } from '../lib/breachStore'
import type { Item } from '../lib/entries'
import { useUi } from '../store/UiContext'
import { EntryLogo } from './EntryBits'
import { autoColor, iconFor } from './icons'
import { useHealth } from './useHealth'
import { Sheet } from './ui'

const ISSUE_ICON: Record<Issue, Icon> = { breached: ShieldAlert, weak: AlertTriangle, reused: Repeat2, due: BellRing, old: History }
const ISSUE_HINT: Record<Issue, string> = {
  breached: 'Compaiono in fughe di dati note: cambiale subito, ovunque le usi.',
  weak: 'Facili da indovinare: generane una nuova più lunga.',
  reused: 'La stessa password su più account: se ne violano uno, sono a rischio tutti.',
  due: 'Il promemoria di cambio che hai impostato è scaduto.',
  old: 'Non cambiano da più di un anno.',
}
const ORDER: Issue[] = ['breached', 'weak', 'reused', 'due', 'old']

const RING = { error: 'text-error', warning: 'text-warning', success: 'text-success' }
/** cerchio ondulato (12 onde) di raggio medio 26 in un riquadro 64×64, dall'alto in senso orario */
const WAVE = 'M' + Array.from({ length: 145 }, (_, i) => { const a = (i / 144) * 2 * Math.PI, r = 26 + 1.8 * Math.cos(12 * a); return `${(32 + r * Math.sin(a)).toFixed(2)} ${(32 - r * Math.cos(a)).toFixed(2)}` }).join('L')

/** Anello del punteggio generale: tratto ondulato per il punteggio, traccia liscia per il resto. */
export function ScoreRing({ score, size = 64 }: { score: number; size?: number }) {
  const gap = score >= 100 ? 0 : 5
  const rest = Math.max(0, 100 - score - 2 * gap)
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} data-testid="health-score">
      <svg viewBox="0 0 64 64" width={size} height={size} fill="none" strokeWidth="5" strokeLinecap="round" aria-hidden>
        {rest > 0 && <circle cx="32" cy="32" r="26" pathLength={100} stroke="currentColor" opacity=".24" strokeDasharray={`${rest} 100`} strokeDashoffset={-(score + gap)} transform="rotate(-90 32 32)" />}
        {score > 0 && <path d={WAVE} pathLength={100} className={RING[scoreRole(score)]} stroke="currentColor" strokeDasharray={score >= 100 ? undefined : `${score} 100`} style={{ transition: 'stroke-dasharray var(--md-sys-motion-spring-slow-spatial)' }} />}
      </svg>
      <span className="absolute font-brand emphasized" style={{ fontSize: size * 0.3 }}>{score}</span>
    </span>
  )
}

function detail(issue: Issue, item: Item, extra: { reusedWith: number; breaches: number }): string {
  if (issue === 'breached') return `Vista ${extra.breaches.toLocaleString('it-IT')} ${extra.breaches === 1 ? 'volta' : 'volte'} in violazioni`
  if (issue === 'reused') return `Uguale ad altre ${extra.reusedWith} ${extra.reusedWith === 1 ? 'voce' : 'voci'}`
  if (issue === 'due') { const r = reminderOf(item.entry); return r ? reminderText(r) : 'Da cambiare' }
  if (issue === 'old') return `Non cambia da ${Math.floor(ageDays(item.entry) / 30)} mesi`
  return item.entry.username || 'Nessun username'
}

/** Foglio «Salute password»: punteggio, controllo violazioni e voci da sistemare raggruppate per problema. */
export function HealthSheet() {
  const { healthOpen, openHealth, openEntrySheet, showToast } = useUi()
  const { items, report, breaches } = useHealth()
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<[number, number]>([0, 0])
  const checked = breachesCheckedAt()
  const live = items.filter((i) => report.byId.has(i.entry.id))
  const unchecked = live.filter((i) => !breaches.has(i.entry.password)).length

  const runCheck = async () => {
    setBusy(true); setProgress([0, 0])
    try {
      const { results, failed } = await checkPasswords(live.map((i) => i.entry.password), (d, t) => setProgress([d, t]))
      putBreaches(results)
      const bad = live.filter((i) => (results.get(i.entry.password) ?? 0) > 0).length
      showToast(failed && !results.size ? 'Servizio delle violazioni non raggiungibile: riprova più tardi' : bad ? `${bad} ${bad === 1 ? 'password compare' : 'password compaiono'} in violazioni note` : failed ? 'Controllo parziale: alcune password non sono state verificate' : 'Nessuna password nelle violazioni note')
    } finally { setBusy(false) }
  }
  const open = (id: string) => { openHealth(false); window.setTimeout(() => openEntrySheet({ id }), 50) }

  return (
    <Sheet open={healthOpen} onClose={() => openHealth(false)} title="Salute password">
      <div className="flex items-center gap-4 pt-1">
        <ScoreRing score={report.score} size={96} />
        <div className="min-w-0">
          <p className="font-brand text-headline-sm emphasized">{report.total ? scoreLabel(report.score) : 'Nessuna password'}</p>
          <p className="text-body-md text-on-surface-variant">{report.total ? `${report.total} ${report.total === 1 ? 'password analizzata' : 'password analizzate'} sul dispositivo` : 'Aggiungi una password per vederne la salute.'}</p>
          <p className="text-body-sm text-on-surface-variant">Gli account scaduti non contano.</p>
        </div>
      </div>

      <div className="mt-5 panel">
        <div className="flex items-start gap-3">
          {checked ? <ShieldCheck className="text-primary" /> : <ShieldQuestion className="text-on-surface-variant" />}
          <div className="min-w-0 flex-1">
            <p className="text-title-md">Controllo violazioni</p>
            <p className="text-body-sm text-on-surface-variant">Verifica con Have I Been Pwned se le password sono comparse in fughe di dati. Dal dispositivo escono solo i primi 5 caratteri dell’impronta (SHA-1) di ogni password, mai la password: il confronto avviene qui.</p>
            {checked > 0 && <p className="mt-1 text-body-sm text-on-surface-variant" data-testid="breach-checked">Controllate alle {new Date(checked).toLocaleTimeString('it-IT', { timeStyle: 'short' })}{unchecked ? ` · ${unchecked} da controllare` : ''}. I risultati restano solo finché la cassaforte è sbloccata.</p>}
          </div>
        </div>
        {busy && progress[1] > 0 && <div className="mt-3"><WavyProgress value={progress[0] / progress[1]} label="Avanzamento del controllo" /></div>}
        <button className="btn btn-tonal mt-3 w-full" onClick={() => void runCheck()} disabled={busy || !live.length}>
          {busy ? <><LoadingIndicator size={20} />Controllo {progress[0]}/{progress[1] || '…'}</> : <><ShieldAlert size={18} />{checked ? 'Controlla di nuovo' : 'Controlla violazioni'}</>}
        </button>
      </div>

      {report.total > 0 && ORDER.every((k) => !report.counts[k]) ? (
        <div className="mt-4 flex items-center gap-3 notice bg-success-container text-on-success-container" data-testid="health-ok"><CheckCircle2 size={20} />Nessun problema trovato{checked ? '' : ' (le violazioni non sono ancora state controllate)'}.</div>
      ) : (
        ORDER.filter((k) => report.counts[k]).map((k) => {
          const Icon = ISSUE_ICON[k]
          const list = live.filter((i) => report.byId.get(i.entry.id)?.issues.includes(k))
          return (
            <section key={k} className="mt-6" data-testid={`health-${k}`}>
              <div className="flex items-center gap-2 px-1">
                <Icon size={20} className={k === 'breached' || k === 'weak' ? 'text-error' : 'text-warning'} />
                <p className="flex-1 text-title-md">{ISSUE_LABEL[k]}</p>
                <span className="badge bg-surface-container-highest text-on-surface-variant">{list.length}</span>
              </div>
              <p className="mt-0.5 px-1 text-body-sm text-on-surface-variant">{ISSUE_HINT[k]}</p>
              <ul className="list mt-2">
                {list.map((i) => {
                  const h = report.byId.get(i.entry.id)!
                  return (
                    <li key={i.entry.id} className="overflow-hidden">
                      <button className="state flex w-full items-center gap-4 px-4 py-2.5 text-left" onClick={() => open(i.entry.id)} aria-label={`Sistema ${i.entry.title}`}>
                        <EntryLogo title={i.entry.title} logo={i.entry.logo} color={i.entry.color ?? autoColor(i.entry.title)} Icon={iconFor(i.category.icon)} size={40} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body-lg">{i.entry.title}</span>
                          <span className="block truncate text-body-md text-on-surface-variant">{detail(k, i, { reusedWith: h.reusedWith, breaches: breaches.get(i.entry.password) ?? 0 })}</span>
                        </span>
                        <span className={`text-label-lg emphasized-bold ${RING[scoreRole(h.score)]}`}>{h.score}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })
      )}
    </Sheet>
  )
}
