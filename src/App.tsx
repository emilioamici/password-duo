import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { useEffect } from 'react'
import { BottomNav, SideNav, Toast } from './components/Chrome'
import { ConfirmHost } from './components/ConfirmDialog'
import { CategoriesView } from './components/CategoriesView'
import { CategorySheet } from './components/CategorySheet'
import { EntrySheet } from './components/EntrySheet'
import { SettingsView } from './components/SettingsView'
import { Gate } from './components/Gate'
import { GeneratorView } from './components/GeneratorView'
import { HealthSheet } from './components/HealthSheet'
import { ImportSheet } from './components/ImportSheet'
import { UnlockScreen } from './components/UnlockScreen'
import { VaultView } from './components/VaultView'
import { WhatsNewAuto } from './components/WhatsNew'
import { useUi } from './store/UiContext'
import { useVault } from './store/VaultContext'
import { clearBreaches } from './lib/breachStore'
import { useHoldUpdate } from './lib/appUpdate'

export default function App() {
  const { tab } = useUi()
  const { ready, file, session, meta, status, offlineSkipped, notice, setNotice } = useVault()
  // niente aggiornamento automatico con la cassaforte sbloccata, durante una sincronizzazione o con un avviso ancora da leggere
  useHoldUpdate(!ready || !!session || status === 'syncing' || !!notice)
  // cambiando scheda (o sbloccando) si riparte dall'alto: la pagina è una sola e manterrebbe la posizione di quella prima
  useEffect(() => { window.scrollTo(0, 0) }, [tab, !!session])
  // i risultati del controllo violazioni restano solo finché la cassaforte è sbloccata
  useEffect(() => { if (!session) clearBreaches() }, [session])
  // la barra in alto cambia tono solo quando la pagina è scorsa
  useEffect(() => {
    const f = () => { if (window.scrollY > 6) document.documentElement.setAttribute('data-scrolled', ''); else document.documentElement.removeAttribute('data-scrolled') }
    f(); window.addEventListener('scroll', f, { passive: true })
    return () => { window.removeEventListener('scroll', f); document.documentElement.removeAttribute('data-scrolled') }
  }, [])

  // prima pagina (nessuna cassaforte) → accesso; sessione Google scaduta → riaccesso; bloccata → sblocco; altrimenti l'app
  const gate: 'login' | 'reconnect' | null = !file ? 'login' : meta.mode === 'drive' && status === 'auth' && !offlineSkipped ? 'reconnect' : null
  const unlocking = !gate && !session
  const inApp = ready && !gate && !unlocking

  return (
    <MotionConfig reducedMotion="user">
      {!ready ? (
        <div className="flex min-h-full items-center justify-center text-body-md text-on-surface-variant" role="status">Caricamento…</div>
      ) : !inApp ? (
        <div className="mx-auto min-h-full max-w-md px-4 pt-safe">
          {gate ? <Gate key={gate} reconnect={gate === 'reconnect'} /> : <UnlockScreen />}
        </div>
      ) : (
        <div className="flex min-h-full">
          <SideNav />
          <main className="min-w-0 flex-1 px-4 pb-40 md:px-6 md:pb-24">
            <div className="mx-auto max-w-2xl">
              {notice && (
                <div role="status" className="card mt-3 flex items-center gap-3 py-2 pl-4 pr-2 text-body-md">
                  <p className="min-w-0 flex-1">{notice}</p>
                  <button className="btn-ghost" onClick={() => setNotice('')}>Ok</button>
                </div>
              )}
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
                  {tab === 'vault' && <VaultView />}
                  {tab === 'generator' && <GeneratorView />}
                  {tab === 'categories' && <CategoriesView />}
                  {tab === 'settings' && <SettingsView />}
                </motion.div>
              </AnimatePresence>
            </div>
          </main>
          <BottomNav />
        </div>
      )}
      {session && <><EntrySheet /><CategorySheet /><ImportSheet /><HealthSheet /></>}
      {inApp && <WhatsNewAuto />}
      <Toast />
      <ConfirmHost />
    </MotionConfig>
  )
}
