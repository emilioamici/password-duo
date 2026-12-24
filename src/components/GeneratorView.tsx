import { useState } from 'react'
import { useUi } from '../store/UiContext'
import { GeneratorPanel } from './GeneratorPanel'
import { LockButton, SyncButton } from './Chrome'
import { PageHeader, PasswordInput, StrengthBar } from './ui'

export function GeneratorView() {
  const { openEntrySheet } = useUi()
  const [check, setCheck] = useState('')
  return (
    <>
      <PageHeader title="Generatore" right={<><SyncButton /><LockButton /></>} />
      <div className="card mt-2 p-5">
        <GeneratorPanel useLabel="Salva come nuova voce" onUse={(pw) => openEntrySheet({ password: pw })} />
      </div>
      <div className="card-outlined mt-4 p-5">
        <p className="font-brand text-title-lg emphasized">Controlla una password</p>
        <p className="mb-3 text-body-md text-on-surface-variant">Resta sul dispositivo: non viene salvata né inviata.</p>
        <PasswordInput value={check} onChange={setCheck} mono label="Password da controllare" placeholder="Incolla o scrivi una password" />
        <div className="mt-3"><StrengthBar password={check} /></div>
        {check && <button className="btn btn-outlined mt-3 w-full" onClick={() => openEntrySheet({ password: check })}>Salva come nuova voce</button>}
      </div>
    </>
  )
}
