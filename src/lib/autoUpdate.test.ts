import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QUIET_MS, createAutoUpdate } from './autoUpdate'

describe('aggiornamento automatico', () => {
  const activate = vi.fn(); const reload = vi.fn()
  beforeEach(() => { vi.useFakeTimers(); activate.mockClear(); reload.mockClear() })
  afterEach(() => { vi.useRealTimers() })

  it('senza fermi attiva la versione nuova da solo, poi ricarica', () => {
    const u = createAutoUpdate({ activate, reload })
    u.waiting(); vi.advanceTimersByTime(QUIET_MS)
    expect(activate).toHaveBeenCalledTimes(1); expect(reload).not.toHaveBeenCalled()
    u.activated(); expect(reload).toHaveBeenCalledTimes(1)
  })
  it('aspetta che sia tolto anche l\'ultimo fermo', () => {
    const u = createAutoUpdate({ activate, reload })
    const a = u.hold(); const b = u.hold()
    u.waiting(); vi.advanceTimersByTime(60_000)
    a(); a(); vi.advanceTimersByTime(60_000)
    expect(activate).not.toHaveBeenCalled()
    b(); vi.advanceTimersByTime(QUIET_MS)
    expect(activate).toHaveBeenCalledTimes(1)
  })
  it('un fermo messo durante l\'attesa la annulla', () => {
    const u = createAutoUpdate({ activate, reload })
    u.waiting(); vi.advanceTimersByTime(QUIET_MS - 1)
    const free = u.hold(); vi.advanceTimersByTime(60_000)
    expect(activate).not.toHaveBeenCalled()
    free(); vi.advanceTimersByTime(QUIET_MS)
    expect(activate).toHaveBeenCalledTimes(1)
  })
  it('se la attiva un\'altra scheda, questa ricarica solo quando è libera', () => {
    const u = createAutoUpdate({ activate, reload })
    const free = u.hold()
    u.waiting(); u.activated(); vi.advanceTimersByTime(60_000)
    expect(reload).not.toHaveBeenCalled()
    free(); vi.advanceTimersByTime(QUIET_MS)
    expect(reload).toHaveBeenCalledTimes(1); expect(activate).not.toHaveBeenCalled()
  })
  it('senza aggiornamenti non fa nulla', () => {
    const u = createAutoUpdate({ activate, reload })
    u.hold()(); vi.advanceTimersByTime(60_000)
    expect(activate).not.toHaveBeenCalled(); expect(reload).not.toHaveBeenCalled()
  })
})
