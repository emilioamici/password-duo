import { AlertTriangle, BellRing, CheckCircle2, History, Repeat2, Loader2, ShieldAlert, ShieldCheck, ShieldQuestion, type LucideIcon } from 'lucide-react'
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

const ISSUE_ICON: Record<Issue, LucideIcon> = { breached: ShieldAlert, weak: AlertTriangle, reused: Repeat2, due: BellRing, old: History }
const ISSUE_HINT: Record<Issue, string> = {
  breached: 'Compaiono in fughe di dati note: cambiale subito, ovunque le usi.',
  weak: 'Facili da indovinare: generane una nuova più lunga.',
  reused: 'La stessa password su più account: se ne violano uno, sono a rischio tutti.',
  due: 'Il promemoria di cambio che hai impostato è scaduto.',
  old: 'Non cambiano da più di un anno.',
}
const ORDER: Issue[] = ['breached', 'weak', 'reused', 'due', 'old']

/** Colore del punteggio: rosso → verde. */
export const scoreHue = (s: number) => Math.round((Math.max(0, Math.min(100, s)) / 100) * 140)

/** Anello del punteggio generale. */
export function ScoreRing({ score, size = 64 }: { score: number; size?: number }) {
  const r = 26, c = 2 * Math.PI * r
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} data-testid="health-score">
      <svg viewBox="0 0 64 64" width={size} height={size} className="-rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" className="stroke-line" />
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" strokeLinecap="round" stroke={`hsl(${scoreHue(score)} 58% 46%)`} strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} style={{ transition: 'stroke-dashoffset .6s' }} />
      </svg>
      <span className="absolute text-base font-extrabold" style={{ fontSize: size * 0.28 }}>{score}</span>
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
        <ScoreRing score={report.score} size={76} />
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-tight">{report.total ? scoreLabel(report.score) : 'Nessuna password'}</p>
          <p className="text-sm text-muted">{report.total ? `${report.total} ${report.total === 1 ? 'password analizzata' : 'password analizzate'} sul dispositivo` : 'Aggiungi una password per vederne la salute.'}</p>
          <p className="text-xs text-muted">Gli account scaduti non contano.</p>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-bg/60 p-3">
        <div className="flex items-start gap-3">
          {checked ? <ShieldCheck size={20} className="mt-0.5 shrink-0 text-brand" /> : <ShieldQuestion size={20} className="mt-0.5 shrink-0 text-muted" />}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Controllo violazioni</p>
            <p className="text-xs text-muted">Verifica con Have I Been Pwned se le password sono comparse in fughe di dati. Dal dispositivo escono solo i primi 5 caratteri dell’impronta (SHA-1) di ogni password, mai la password: il confronto avviene qui.</p>
            {checked > 0 && <p className="mt-1 text-xs text-muted" data-testid="breach-checked">Controllate alle {new Date(checked).toLocaleTimeString('it-IT', { timeStyle: 'short' })}{unchecked ? ` · ${unchecked} da controllare` : ''}. I risultati restano solo finché la cassaforte è sbloccata.</p>}
          </div>
        </div>
        <button className="btn-soft mt-3 w-full" onClick={() => void runCheck()} disabled={busy || !live.length}>
          {busy ? <><Loader2 size={16} className="animate-spin" />Controllo {progress[0]}/{progress[1] || '…'}</> : <><ShieldAlert size={16} />{checked ? 'Controlla di nuovo' : 'Controlla violazioni'}</>}
        </button>
      </div>

      {report.total > 0 && ORDER.every((k) => !report.counts[k]) ? (
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-inc/10 p-3 text-sm text-inc" data-testid="health-ok"><CheckCircle2 size={20} />Nessun problema trovato{checked ? '' : ' (le violazioni non sono ancora state controllate)'}.</div>
      ) : (
        ORDER.filter((k) => report.counts[k]).map((k) => {
          const Icon = ISSUE_ICON[k]
          const list = live.filter((i) => report.byId.get(i.entry.id)?.issues.includes(k))
          return (
            <section key={k} className="mt-4" data-testid={`health-${k}`}>
              <div className="flex items-center gap-2 px-1">
                <Icon size={16} className={k === 'breached' || k === 'weak' ? 'text-exp' : 'text-warn'} />
                <p className="flex-1 text-sm font-bold">{ISSUE_LABEL[k]}</p>
                <span className="rounded-full bg-line/70 px-2 py-0.5 text-xs font-semibold">{list.length}</span>
              </div>
              <p className="mt-0.5 px-1 text-xs text-muted">{ISSUE_HINT[k]}</p>
              <ul className="mt-2 space-y-2">
                {list.map((i) => {
                  const h = report.byId.get(i.entry.id)!
                  return (
                    <li key={i.entry.id}>
                      <button className="card flex w-full items-center gap-3 p-2.5 text-left active:scale-[.99]" onClick={() => open(i.entry.id)} aria-label={`Sistema ${i.entry.title}`}>
                        <EntryLogo title={i.entry.title} logo={i.entry.logo} color={i.entry.color ?? autoColor(i.entry.title)} Icon={iconFor(i.category.icon)} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{i.entry.title}</span>
                          <span className="block truncate text-xs text-muted">{detail(k, i, { reusedWith: h.reusedWith, breaches: breaches.get(i.entry.password) ?? 0 })}</span>
                        </span>
                        <span className="text-xs font-bold" style={{ color: `hsl(${scoreHue(h.score)} 58% 42%)` }}>{h.score}</span>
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
