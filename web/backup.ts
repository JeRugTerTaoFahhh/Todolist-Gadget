import type { BackupTables, ImportCounts, RewardList, Settings } from '../shared/api'
import { ApiFailure, call } from './api'

const APP = 'todolist-gadget'
const VERSION = 1
const PART_CHARACTERS = 400_000
const TABLES: (keyof BackupTables)[] = ['quests', 'rewards', 'completions', 'redemptions', 'ledger']

export type Backup = {
  app: typeof APP; version: number; savedAt: string
  settings: Settings
  tables: BackupTables
  images: { rewardId: number; dataUrl: string }[]
}

const toDataUrl = async (blob: Blob) => `data:${blob.type};base64,${new Uint8Array(await blob.arrayBuffer()).toBase64()}`
function toBlob(dataUrl: string) {
  const [, type, data] = dataUrl.match(/^data:([^;]+);base64,(.*)$/)!
  return new Blob([Uint8Array.fromBase64(data!)], { type })
}

async function readImage(rewardId: number) {
  const response = await fetch(`/api/rewards/${rewardId}/image`).catch(() => null)
  if (!response?.ok) throw new ApiFailure(response?.status ?? 0, 'โหลดรูปรางวัลไม่ครบ ลองใหม่อีกครั้ง')
  return { rewardId, dataUrl: await toDataUrl(await response.blob()) }
}

export async function createBackup(): Promise<File> {
  const [settings, tables, { rewards }] = await Promise.all([
    call<Settings>('GET', '/api/settings'), call<BackupTables>('GET', '/api/backup'), call<RewardList>('GET', '/api/rewards'),
  ])
  const images = await Promise.all(rewards.filter(({ imageVersion }) => imageVersion).map(({ id }) => readImage(id)))
  const savedAt = new Date()
  const backup: Backup = { app: APP, version: VERSION, savedAt: savedAt.toISOString(), settings, tables, images }
  return new File([JSON.stringify(backup)], `todolist-gadget-${savedAt.toLocaleDateString('sv')}.json`, { type: 'application/json' })
}

export async function readBackup(file: File): Promise<Backup | null> {
  let value: unknown
  try {
    value = JSON.parse(await file.text())
  } catch {
    return null
  }
  const backup = value as Partial<Backup> | null
  const complete = backup?.app === APP && backup.version === VERSION && backup.settings && TABLES.every((name) => Array.isArray(backup.tables?.[name]))
    && Array.isArray(backup.images) && backup.images.every(({ dataUrl }) => /^data:image\/[a-z]+;base64,/.test(dataUrl))
  return complete ? backup as Backup : null
}

function* parts(tables: BackupTables) {
  for (const name of TABLES) {
    let rows: string[] = []
    let size = 0
    const pack = () => `{"${name}":[${rows.join(',')}]}`
    for (const row of tables[name].map((each) => JSON.stringify(each))) {
      if (size + row.length > PART_CHARACTERS) {
        yield pack()
        rows = []
        size = 0
      }
      rows.push(row)
      size += row.length
    }
    if (rows.length) yield pack()
  }
}

/** Points arrive all at once or not at all. Pictures and settings follow, and can be set again by hand if they fail. */
export async function restore({ settings, tables, images }: Backup) {
  let id = 0
  for (const part of parts(tables)) await call('PUT', `/api/backup/parts/${++id}`, new Blob([part], { type: 'application/json' }))
  const counts = await call<ImportCounts>('POST', '/api/backup/import')
  const { timezone, dayStart, appearance, goalRewardId } = settings
  const extras = await Promise.allSettled([
    call('PATCH', '/api/settings', { timezone, dayStart, appearance }),
    ...(goalRewardId === null ? [] : [call('PUT', '/api/goal', { rewardId: goalRewardId })]),
    ...images.map(({ rewardId, dataUrl }) => call('PUT', `/api/rewards/${rewardId}/image`, toBlob(dataUrl))),
  ])
  return { ...counts, incomplete: extras.some(({ status }) => status === 'rejected') }
}
