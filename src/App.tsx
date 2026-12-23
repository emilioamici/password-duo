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
import { EASE } from './lib/motion'
import { LoadingIndicator } from './components/Loading'

export default function App() {
  const { tab } = useUi()
  const { ready, file, session, meta, status, offlineSkipped, notice, setNotice } = useVault()
  // niente aggiornamento automatico con la cassaforte sbloccata, durante una sincronizzazione o con un avviso ancora da leggere
  useHoldUpdate(!ready || !!session || status === 'syncing' || !!notice)
  // cambiando scheda (o sbloccando) si riparte dall'alto: la pagina è una sola e manterrebbe la posizione di quella prima
  useEffect(() => { window.scrollTo(0, 0) }, [tab, !!session])
  // i risultati del controllo violazioni restano solo finché la cassaforte è sbloccata
  useEffect(() => { if (!session) clearBreaches() }, [session])
  // la barra in alto cambia tono quando la pagina è scorsa, e mostra il titolo piccolo quando quello grande è uscito
  useEffect(() => {
    const root = document.documentElement
    const f = () => { root.toggleAttribute('data-scrolled', window.scrollY > 6); root.toggleAttribute('data-collapsed', window.scrollY > 44) }
    f(); window.addEventListener('scroll', f, { passive: true })
    return () => { window.removeEventListener('scroll', f); root.removeAttribute('data-scrolled'); root.removeAttribute('data-collapsed') }
  }, [])

  // prima pagina (nessuna cassaforte) → accesso; sessione Google scaduta → riaccesso; bloccata → sblocco; altrimenti l'app
  const gate: 'login' | 'reconnect' | null = !file ? 'login' : meta.mode === 'drive' && status === 'auth' && !offlineSkipped ? 'reconnect' : null
  const unlocking = !gate && !session
  const inApp = ready && !gate && !unlocking

  return (
    <MotionConfig reducedMotion="user">
      {!ready ? (
        <div className="flex min-h-full items-center justify-center" role="status" aria-label="Caricamento"><LoadingIndicator contained size={48} /></div>
      ) : !inApp ? (
        <div className="mx-auto min-h-full max-w-md px-4 pt-safe">
          {gate ? <Gate key={gate} reconnect={gate === 'reconnect'} /> : <UnlockScreen />}
        </div>
      ) : (
        <div className="flex min-h-full">
          <SideNav />
          <main className="min-w-0 flex-1 px-4 pb-40 medium:px-6 medium:pb-24">
            <div className={`mx-auto max-w-2xl ${tab === 'vault' ? 'large:max-w-[1040px]' : ''}`}>
              {notice && (
                <div role="status" className="card-outlined mt-3 flex items-center gap-3 py-2 pl-4 pr-2 text-body-md">
                  <p className="min-w-0 flex-1">{notice}</p>
                  <button className="btn btn-text" onClick={() => setNotice('')}>Ok</button>
                </div>
              )}
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={tab} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1, transitionEnd: { transform: 'none' } }} exit={{ opacity: 0, transition: { duration: 0.09, ease: EASE.accelerate } }} transition={{ duration: 0.21, ease: EASE.decelerate }}>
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
