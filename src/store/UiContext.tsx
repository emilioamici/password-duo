import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import type { EntryKind, Scope, TabId } from '../types'

export interface EntrySheetState { id?: string; scope?: Scope; /** voce nuova: tipo già scelto */ kind?: EntryKind; /** voce nuova condivisa: familiari già scelti */ with?: string[]; /** password da precompilare (dal generatore) */ password?: string }

interface UiCtx {
  tab: TabId
  setTab: (t: TabId) => void
  /** apre le Impostazioni; con `sync` anche la scheda della sincronizzazione */
  openSettings: (section?: 'sync') => void
  /** scheda delle Impostazioni da aprire all'arrivo (si consuma una volta) */
  settingsSection: 'sync' | null
  clearSettingsSection: () => void
  entrySheet: EntrySheetState | null
  openEntrySheet: (s: EntrySheetState | null) => void
  categorySheet: { id?: string } | null
  openCategorySheet: (s: { id?: string } | null) => void
  importOpen: boolean
  openImport: (o: boolean) => void
  healthOpen: boolean
  openHealth: (o: boolean) => void
  toast: string
  showToast: (m: string) => void
}

const Ctx = createContext<UiCtx | null>(null)
export function useUi(): UiCtx {
  const c = useContext(Ctx)
  if (!c) throw new Error('useUi fuori da UiProvider')
  return c
}

export function UiProvider({ children }: { children: ReactNode }) {
  const [tab, setTab] = useState<TabId>('vault')
  const [entrySheet, openEntrySheet] = useState<EntrySheetState | null>(null)
  const [categorySheet, openCategorySheet] = useState<{ id?: string } | null>(null)
  const [importOpen, openImport] = useState(false)
  const [healthOpen, openHealth] = useState(false)
  const [settingsSection, setSettingsSection] = useState<'sync' | null>(null)
  const openSettings = useCallback((section?: 'sync') => { setSettingsSection(section ?? null); setTab('settings') }, [])
  const clearSettingsSection = useCallback(() => setSettingsSection(null), [])
  const [toast, setToast] = useState('')
  const timer = useRef<number | undefined>(undefined)
  const showToast = useCallback((m: string) => {
    setToast(m); window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 3200)
  }, [])
  return <Ctx.Provider value={{ tab, setTab, openSettings, settingsSection, clearSettingsSection, entrySheet, openEntrySheet, categorySheet, openCategorySheet, importOpen, openImport, healthOpen, openHealth, toast, showToast }}>{children}</Ctx.Provider>
}
