import type { Colors, imageColors, PaletteId } from './theme'

export type Repeat = 'once' | 'daily' | 'weekly'
export type Quest = {
  id: number; name: string; note: string | null; points: number; repeat: Repeat; weekdays: number
  dueOn: string | null; category: string | null; position: number; startsOn: string; doneOn: string | null; archived: boolean
}
export type Occurrence = { questId: number; occurrenceDate: string; attempt: number }
export type TodayQuest = Occurrence & {
  name: string; note: string | null; points: number; category: string | null; repeat: Repeat; dueOn: string | null
  done: boolean; completionId: number | null
}
export type Completion = { completionId: number; points: number; balance: number; repeated: boolean }

export type Reward = {
  id: number; name: string; price: number; icon: string | null; note: string | null; stock: number | null
  position: number; imageVersion: number | null
}
export type RewardList = { goalRewardId: number | null; rewards: (Reward & { estimatedDays: number | null })[] }
export type Redemption = {
  id: number; rewardId: number; name: string; price: number; icon: string | null; imageVersion: number | null
  redeemedAt: number; usedAt: number | null
}

export type Appearance = {
  palette: PaletteId
  accent: string
  mode: 'system' | 'light' | 'dark'
  item: 'candy' | 'star' | 'button' | 'leaf'
  unit: string
  corners: 'round' | 'soft' | 'square'
  density: 'airy' | 'compact'
  sound: boolean
  showLevel: boolean
  showStreak: boolean
}
export type Settings = { timezone: string; dayStart: number; appearance: Appearance; goalRewardId: number | null }

export type Level = { level: number; xp: number; current: number; needed: number }
export type Goal = Pick<Reward, 'id' | 'name' | 'price' | 'icon' | 'imageVersion'> & { remaining: number; progress: number }
type Overview = {
  day: string; dayEndsAt: number; updatedAt: number; balance: number; level: Level; streak: number; goal: Goal | null
  remaining: number; quests: TodayQuest[]; appearance: Appearance
}
export type Dashboard = Overview & { upcoming: TodayQuest[]; week: { day: string; points: number }[] }
export type WidgetSummary = Overview & { colors: { light: Colors; dark: Colors }; imageColors: ReturnType<typeof imageColors> }

export type LedgerReason = 'quest' | 'undo' | 'redeem' | 'refund'
export type HistoryEntry = {
  id: number; delta: number; reason: LedgerReason; refId: number; name: string; createdAt: number; day: string; canUndo: boolean
}
export type HistoryPage = { entries: HistoryEntry[]; next: number | null; today: string }

export type BackupTables = Record<'quests' | 'rewards' | 'completions' | 'redemptions' | 'ledger', { id: number }[]>
export type ImportCounts = { quests: number; rewards: number; balance: number }
