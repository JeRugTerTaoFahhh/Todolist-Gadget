import { useState } from 'react'
import type { HistoryEntry, HistoryPage, LedgerReason } from '../../shared/api'
import { undo } from '../actions'
import { call } from '../api'
import { daysApart, longDay, number } from '../format'
import { Choice, Loaded, Title, useLook, useSubmit } from '../parts'

const FILTERS = [
  { value: 'all', label: 'ทั้งหมด' }, { value: 'quests', label: 'ภารกิจ' }, { value: 'rewards', label: 'รางวัล' }, { value: 'reversals', label: 'ยกเลิก/คืน' },
]
const EMPTY: Record<string, string> = {
  all: 'ยังไม่มีรายการ ทำภารกิจเสร็จแล้วจะขึ้นที่นี่', quests: 'ยังไม่มีภารกิจที่ทำเสร็จ',
  rewards: 'ยังไม่ได้แลกรางวัล', reversals: 'ยังไม่เคยยกเลิกหรือคืน',
}
const REASONS: Record<LedgerReason, string> = { quest: 'ทำเสร็จ', undo: 'ยกเลิก', redeem: 'แลก', refund: 'คืน' }
const clock = new Intl.DateTimeFormat('th-TH', { hour: '2-digit', minute: '2-digit' })

export function History() {
  const [type, setType] = useState('all')
  const path = `/api/history?type=${type}`
  return (
    <>
      <Title>ประวัติ</Title>
      <Choice legend="แสดง" hideLegend name="type" options={FILTERS} value={type} onChange={setType} />
      <Loaded<HistoryPage> key={type} path={path}>{(first) => <Timeline key={first.entries[0]?.id ?? 0} path={path} first={first} empty={EMPTY[type]!} />}</Loaded>
    </>
  )
}

function Timeline({ path, first, empty }: { path: string; first: HistoryPage; empty: string }) {
  const [older, setOlder] = useState<HistoryPage | null>(null)
  const { busy, submit, problem } = useSubmit()
  const entries = [...first.entries, ...(older?.entries ?? [])]
  const { next } = older ?? first
  const days = Map.groupBy(entries, (entry) => entry.day)
  const more = async () => {
    const page = await call<HistoryPage>('GET', `${path}&before=${next}`)
    setOlder({ ...page, entries: [...(older?.entries ?? []), ...page.entries] })
  }
  if (entries.length === 0) return <p className="empty">{empty}</p>
  return (
    <>
      {[...days].map(([day, items]) => {
        const ago = daysApart(day, first.today)
        return (
          <section key={day}>
            <h2>{ago === 0 ? 'วันนี้' : ago === 1 ? 'เมื่อวาน' : longDay(day)}</h2>
            <ul className="rows">{items.map((entry) => <Entry key={entry.id} entry={entry} path={path} />)}</ul>
          </section>
        )
      })}
      {problem}
      {next && <button className="text-button" disabled={busy} onClick={() => void submit(more)}>ดูเก่ากว่านี้</button>}
    </>
  )
}

function Entry({ entry, path }: { entry: HistoryEntry; path: string }) {
  const { unit } = useLook()
  const [busy, setBusy] = useState(false)
  return (
    <li className="row">
      <span className="name"><span>{entry.name}</span><small>{REASONS[entry.reason]} {clock.format(entry.createdAt)}</small></span>
      {entry.canUndo && <button className="text-button" disabled={busy} aria-label={`ยกเลิก ${entry.name}`} onClick={async () => {
        setBusy(true)
        await undo(entry.refId, path, null)
        setBusy(false)
      }}>ยกเลิก</button>}
      <b className={entry.delta > 0 ? 'gain' : undefined}>{entry.delta > 0 ? '+' : '−'}{number(Math.abs(entry.delta))}<span className="hidden"> {unit}</span></b>
    </li>
  )
}
