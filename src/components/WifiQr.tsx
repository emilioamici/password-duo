import { useMemo } from 'react'
import { encode } from 'uqr'
import { wifiQrText } from '../lib/kinds'

/** QR della rete Wi‑Fi: chi lo inquadra con la fotocamera entra nella rete. Generato sul dispositivo, nessun servizio esterno. */
export function WifiQr({ ssid, password, security, hidden }: { ssid: string; password: string; security?: string; hidden?: boolean }) {
  const qr = useMemo(() => encode(wifiQrText(ssid, password, security, hidden), { ecc: 'M', border: 2 }), [ssid, password, security, hidden])
  const d = useMemo(() => {
    let p = ''
    qr.data.forEach((row, y) => row.forEach((on, x) => { if (on) p += `M${x} ${y}h1v1h-1z` }))
    return p
  }, [qr])
  return (
    <div className="flex flex-col items-center gap-2 rounded-[20px] bg-surface-container-high p-4" data-testid="wifi-qr">
      <svg viewBox={`0 0 ${qr.size} ${qr.size}`} className="h-56 w-56 rounded-xl bg-white" shapeRendering="crispEdges" role="img" aria-label={`QR della rete ${ssid}`}>
        <path d={d} fill="#000" />
      </svg>
      <p className="text-center text-body-sm text-on-surface-variant">Inquadralo con la fotocamera del telefono per entrare in «{ssid}» senza scrivere la password.</p>
    </div>
  )
}
