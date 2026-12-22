/**
 * Rigenera src/components/symbols.tsx con le icone Material Symbols (stile Rounded, peso 400) usate dall'app.
 * Le icone non sono una dipendenza: prima `npm install --no-save @material-symbols/svg-400`, poi `node scripts/generate_symbols.mjs`.
 */
import { readFileSync, writeFileSync } from 'node:fs'

/** nome nel codice → nome in Material Symbols; con `true` serve anche la versione piena (voce attiva della navigazione) */
const ICONS = {
  AlertTriangle: ['warning'], Archive: ['archive'], ArchiveRestore: ['unarchive'], AtSign: ['alternate_email'], BellRing: ['notifications_active'],
  Briefcase: ['work'], Car: ['directions_car'], Check: ['check'], CheckCircle2: ['check_circle'], ChevronDown: ['keyboard_arrow_down'],
  ChevronRight: ['chevron_right'], Cloud: ['cloud'], CloudCheck: ['cloud_done'], CloudOff: ['cloud_off'], Compass: ['explore'], Copy: ['content_copy'],
  CreditCard: ['credit_card'], Crown: ['crown'], Database: ['database'], Dices: ['casino', true], Download: ['download'], EllipsisVertical: ['more_vert'],
  ExternalLink: ['open_in_new'], Eye: ['visibility'], EyeOff: ['visibility_off'], FileUp: ['upload_file'], Film: ['movie'], Fingerprint: ['fingerprint'],
  Folder: ['folder'], FolderOpen: ['folder_open'], Gamepad2: ['sports_esports'], GraduationCap: ['school'], Hash: ['tag'], Heart: ['favorite'],
  HeartPulse: ['ecg_heart'], History: ['history'], Home: ['home'], IdCard: ['id_card'], ImageUp: ['add_photo_alternate'], Info: ['info'],
  KeyRound: ['key'], Landmark: ['account_balance'], Loader2: ['progress_activity'], Lock: ['lock'], LockKeyhole: ['lock_open'], LogOut: ['logout'],
  Mail: ['mail'], Megaphone: ['campaign'], Palette: ['palette'], Pencil: ['edit'], Plane: ['flight'], Plus: ['add'], QrCode: ['qr_code_2'],
  RefreshCw: ['sync'], Repeat2: ['repeat'], RotateCcw: ['settings_backup_restore'], ScanFace: ['familiar_face_and_zone'], Search: ['search'],
  Settings: ['settings', true], Share: ['ios_share'], Share2: ['share'], ShieldAlert: ['gpp_maybe'], ShieldCheck: ['verified_user'],
  ShieldQuestion: ['shield_question'], ShoppingBag: ['shopping_bag'], Smartphone: ['mobile'], Sparkles: ['wand_stars'], SquarePlus: ['add_box'],
  StickyNote: ['sticky_note_2'], Tags: ['sell', true], Trash2: ['delete'], TriangleAlert: ['warning'], Tv: ['tv'], User: ['person'], UserMinus: ['person_remove'],
  UserRound: ['account_circle'], Users: ['group'], Vault: ['shield_lock', true], Wifi: ['wifi'], X: ['close'],
}

const path = (name) => {
  const svg = readFileSync(new URL(`../node_modules/@material-symbols/svg-400/rounded/${name}.svg`, import.meta.url), 'utf8')
  return [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]).join('')
}
const lines = Object.entries(ICONS).map(([k, [name, fill]]) => `export const ${k} = symbol('${path(name)}'${fill ? `,\n  '${path(name + '-fill')}'` : ''})`)

writeFileSync(new URL('../src/components/symbols.tsx', import.meta.url), `/**
 * Icone Material Symbols (Rounded, peso 400) di Google, licenza Apache 2.0.
 * File generato da scripts/generate_symbols.mjs: per aggiungere un'icona modifica quell'elenco.
 */
import type { SVGProps } from 'react'

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'fill'> {
  /** lato in px (24 di base; 18–20 dentro pulsanti e chip) */
  size?: number
  /** versione piena, per la voce attiva (dove esiste) */
  filled?: boolean
}
export type Icon = (props: IconProps) => React.ReactElement

function symbol(outline: string, full?: string): Icon {
  return function Symbol({ size = 24, filled = false, className = '', ...rest }) {
    return (
      <svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" aria-hidden focusable={false} className={\`shrink-0 \${className}\`} {...rest}>
        <path d={filled && full ? full : outline} />
      </svg>
    )
  }
}

${lines.join('\n')}
`)
