import { useState } from 'react'
import type { Quest } from '../../shared/api'
import { call, messageOf, refresh, setCached } from '../api'
import { Icon } from '../art'
import { schedule } from '../format'
import { Loaded, Title, useLook } from '../parts'
import { Link } from '../router'
import { say } from '../toast'

const PATH = '/api/quests'
type List = { quests: Quest[] }

export function Quests() {
  const [ordering, setOrdering] = useState(false)
  return (
    <>
      <Title>ภารกิจ</Title>
      <Loaded<List> path={PATH}>{({ quests }) => {
        const active = quests.filter((quest) => !quest.archived && !quest.doneOn)
        const finished = quests.filter((quest) => !quest.archived && quest.doneOn).toReversed()
        const archived = quests.filter((quest) => quest.archived)
        return (
          <>
            <div className="bar">
              <Link className="button" href="/quests/new">เพิ่มภารกิจ</Link>
              {active.length > 1 && <button className="text-button" aria-pressed={ordering} onClick={() => setOrdering(!ordering)}>{ordering ? 'เรียงเสร็จแล้ว' : 'เรียงลำดับ'}</button>}
            </div>
            {active.length === 0 && <p className="empty">ยังไม่มีภารกิจที่ใช้อยู่ เริ่มจากเรื่องเล็กที่ทำได้วันนี้ก็พอ</p>}
            {ordering ? <Sorter active={active} all={quests} /> : <Rows quests={active} />}
            {finished.length > 0 && <details><summary>ทำแล้ว {finished.length}</summary><Rows quests={finished} /></details>}
            {archived.length > 0 && <details><summary>ในคลัง {archived.length}</summary><Rows quests={archived} /></details>}
          </>
        )
      }}</Loaded>
    </>
  )
}

function Rows({ quests }: { quests: Quest[] }) {
  const { unit } = useLook()
  return (
    <ul className="rows">
      {quests.map((quest) => (
        <li key={quest.id}>
          <Link className="row" href={`/quests/${quest.id}`}>
            <span className="name"><span>{quest.name}</span><small>{[schedule(quest), quest.category].filter(Boolean).join(', ')}</small></span>
            <b>{quest.points}<span className="hidden"> {unit}</span></b>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Sorter({ active, all }: { active: Quest[]; all: Quest[] }) {
  const move = async (from: number, to: number, button: HTMLButtonElement) => {
    const next = [...active]
    next.splice(to, 0, ...next.splice(from, 1))
    setCached<List>(PATH, { quests: [...next, ...all.filter((quest) => !active.includes(quest))] })
    // Reordering moves the row in the page, which drops focus and would send the keyboard back to the top.
    requestAnimationFrame(() => button.focus())
    say(`${active[from]!.name} อยู่ลำดับ ${to + 1}`, { quiet: true })
    try {
      await call('PUT', '/api/quests/order', { ids: next.map((quest) => quest.id) })
    } catch (error) {
      say(messageOf(error))
      await refresh(PATH)
    }
  }
  return (
    <ol className="rows">
      {active.map((quest, i) => (
        <li key={quest.id} className="row">
          <span className="name"><span>{quest.name}</span></span>
          <span className="moves">
            <button aria-label={`เลื่อน ${quest.name} ขึ้น`} aria-disabled={i === 0} onClick={(event) => { if (i > 0) void move(i, i - 1, event.currentTarget) }}><Icon name="up" /></button>
            <button aria-label={`เลื่อน ${quest.name} ลง`} aria-disabled={i === active.length - 1} onClick={(event) => { if (i < active.length - 1) void move(i, i + 1, event.currentTarget) }}><Icon name="down" /></button>
          </span>
        </li>
      ))}
    </ol>
  )
}
