import type { ReactNode } from 'react'
import type { Appearance } from '../shared/api'

export type Item = Appearance['item']
export const ITEMS: Record<Item, { name: string; mark: ReactNode }> = {
  candy: { name: 'ลูกอม', mark: <><path d="M7 8.7 2.8 5.8C1.7 5.1.7 5.9 1.1 7.1L2.5 12l-1.4 4.9c-.4 1.2.6 2 1.7 1.3L7 15.3a6.3 6.3 0 0 0 10 0l4.2 2.9c1.1.7 2.1-.1 1.7-1.3L21.5 12l1.4-4.9c.4-1.2-.6-2-1.7-1.3L17 8.7a6.3 6.3 0 0 0-10 0Z" /><path className="cut" d="M10.3 9c-1 2-1 4 0 6M13.7 9c1 2 1 4 0 6" /></> },
  star: { name: 'ดาว', mark: <><path d="M12 2.2c1 0 1.7 3.3 3 4.3 1.4 1 5.9.5 6.200 1.500.3 1-2.900 2.900-3.300 4.400-.4 1.500 1.500 5.500.7 6.200-.8.700-4.300-1.800-6.600-1.800s-5.800 2.500-6.600 1.800c-.8-.7 1.100-4.700.7-6.200C5.700 10.900 2.500 9 2.800 8c.3-1 4.800-.5 6.200-1.500 1.300-1 2-4.300 3-4.300Z" /><path className="cut" d="M9.500 11v1M14.500 11v1" /></> },
  button: { name: 'กระดุม', mark: <><circle cx="12" cy="12" r="10" /><circle className="cut" cx="12" cy="12" r="6.500" /><path className="cut" d="M10 10v.01M14 10v.01M10 14v.01M14 14v.01" /></> },
  leaf: { name: 'ใบไม้', mark: <><path d="M4 20C1 9 8 2 21 3c1 13-6 20-17 17Z" /><path className="cut" d="M6.500 17.500 15 9M10.500 13.500V9M10.500 13.500H15" /></> },
}

export const Piece = ({ item, tone = 0, size }: { item: Item; tone?: number; size: number }) =>
  <svg className={`tone${tone}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">{ITEMS[item].mark}</svg>

/** Reward pictures are drawn like the jar pieces: one solid body, details cut out of it. */
export const REWARD_ICONS: Record<string, { name: string; mark: ReactNode }> = {
  gift: { name: 'ของขวัญ', mark: <><path d="M5 20h38v9H5zM8 29h32v14H8z" /><path d="M24 20c-9 0-14-4-12-9 2-4 9-3 12 9 3-12 10-13 12-9 2 5-3 9-12 9Z" /><path className="cut" d="M24 20v23M8 29h32" /></> },
  bowl: { name: 'ของกิน', mark: <><path d="M4 22h40c0 11-6 17-12 19v3H16v-3C10 39 4 33 4 22Z" /><path className="stroke" d="M17 16c-3-4 3-6 0-11M25 16c-3-4 3-6 0-11M33 16c-3-4 3-6 0-11" /><path className="cut" d="M11 28c1 4 3 6 6 8" /></> },
  cup: { name: 'เครื่องดื่ม', mark: <><path d="M10 16h28l-4 28H14Z" /><path d="M8 10h32v6H8z" /><path className="stroke" d="m26 10 3-7h6" /><path className="cut" d="M12 24h24M13.500 34h21" /></> },
  cake: { name: 'ขนม', mark: <><path d="M4 26 40 12c3 3 4 7 4 11v3Z" /><path d="M4 29h40v13H4Z" /><circle cx="25" cy="10" r="4" /><path className="cut" d="M4 35.500h40" /></> },
  ticket: { name: 'ดูหนัง', mark: <><path d="M4 13h40v7a4 4 0 0 0 0 8v7H4v-7a4 4 0 0 0 0-8Z" /><path className="cut" d="M31 16v3M31 22.500v3M31 29v3M11 21h13M11 27h9" /></> },
  game: { name: 'เล่นเกม', mark: <><path d="M14 14h20c7 0 10 8 10 16 0 7-6 8-9 3l-3-4H16l-3 4c-3 5-9 4-9-3 0-8 3-16 10-16Z" /><path className="cut" d="M15 18.500v6M12 21.500h6M31 19v.01M35 23v.01" /></> },
  book: { name: 'หนังสือ', mark: <><path d="M24 12C18 7 10 7 4 9v30c6-2 14-2 20 3 6-5 14-5 20-3V9c-6-2-14-2-20 3Z" /><path className="cut" d="M24 13v27M10 17c3-.5 5.500 0 8 1M10 24c3-.5 5.500 0 8 1M38 17c-3-.5-5.500 0-8 1" /></> },
  bag: { name: 'ช้อปปิ้ง', mark: <><path d="M8 16h32l3 28H5Z" /><path className="stroke" d="M16 16c0-15 16-15 16 0" /><path className="cut" d="M16 22c1 8 15 8 16 0" /></> },
  bed: { name: 'พักผ่อน', mark: <><path d="M4 12h5v16h35v13h-5v-5H9v5H4Z" /><path d="M12 19h11v7H12zM26 17h12c4 0 6 4 6 9H26Z" /></> },
  trip: { name: 'ไปเที่ยว', mark: <><path d="M6 15h36v27H6z" /><path className="stroke" d="M17 15V7h14v8" /><path className="cut" d="M14 15v27M34 15v27" /></> },
}
export const DEFAULT_ICON = 'gift'

export function RewardArt({ id, icon, imageVersion, name }: { id: number; icon: string | null; imageVersion: number | null; name: string }) {
  if (imageVersion) return <img className="art" src={`/api/rewards/${id}/image?v=${imageVersion}`} alt={name} />
  return <RewardIcon icon={icon} />
}
export const RewardIcon = ({ icon }: { icon: string | null }) =>
  <svg className="art tone0" viewBox="0 0 48 48" aria-hidden="true">{(REWARD_ICONS[icon ?? DEFAULT_ICON] ?? REWARD_ICONS[DEFAULT_ICON]!).mark}</svg>

const UI = {
  plus: 'M12 5v14M5 12h14',
  tick: 'm5 13 4.5 4.5L19 7',
  back: 'm15 5-7 7 7 7',
  up: 'm6 15 6-6 6 6',
  down: 'm6 9 6 6 6-6',
  today: 'M8 3h8M9 3v2.500C6.500 6.500 5 8 5 10.500V18a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-7.500C19 8 17.500 6.500 15 5.500V3M5 14h14',
  quests: 'M10 6h10M10 12h10M10 18h10M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  shop: 'M3 12h18M3 20h18M6 12V6h4v6M13 12V4h5v8M6 20v-4h6v4M15 20v-3h3v3',
  history: 'M12 7v5l3 2M4.500 9A8 8 0 1 1 4 12M4 5v4h4',
  settings: 'M4 8h9M19 8h1M4 16h1M11 16h9M13 8a3 3 0 1 0 6 0 3 3 0 0 0-6 0ZM5 16a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z',
} as const
export type IconName = keyof typeof UI
export const Icon = ({ name }: { name: IconName }) =>
  <svg className="icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d={UI[name]} /></svg>
