import {
  AtSign, Briefcase, Car, CreditCard, Film, Folder, Gamepad2, GraduationCap, Heart, Home, Landmark, Mail, Plane, ShieldCheck,
  IdCard, KeyRound, ShoppingBag, Smartphone, StickyNote, Tv, Wifi, type LucideIcon as Icon,
} from 'lucide-react'

/** Icone selezionabili per le categorie (il nome è salvato nel file: non cambiarlo). */
export const CATEGORY_ICONS: Record<string, Icon> = {
  Folder, Tv, Home, Landmark, AtSign, Wifi, ShoppingBag, Heart, Car, Briefcase, Plane, Gamepad2, GraduationCap, ShieldCheck, Smartphone, Mail, CreditCard, Film,
}
/** Icone dei tipi di voce (vedi lib/kinds). */
export const KIND_ICONS: Record<string, Icon> = { KeyRound, StickyNote, CreditCard, IdCard, Wifi }

export const iconFor = (name: string): Icon => CATEGORY_ICONS[name] ?? Folder

/** Colori scelti dall'utente (dati, non token). */
export const PICK_COLORS = ['#c9692a', '#2a8f78', '#c0506a', '#e0a93e', '#8a5fa8', '#3f87b8', '#6aa84f', '#5b6577']

/** Un colore scelto dall'utente nei toni di Material: contenitore tenue e testo leggibile sopra, in entrambi i temi. */
export const tonal = (color: string) => ({
  background: `color-mix(in srgb, ${color} 28%, var(--md-sys-color-tint-base))`,
  color: `color-mix(in srgb, ${color} 45%, var(--md-sys-color-on-surface))`,
})

export function autoColor(seed: string): string {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return PICK_COLORS[h % PICK_COLORS.length]
}
