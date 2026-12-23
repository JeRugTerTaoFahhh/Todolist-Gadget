import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Dashboard, Quest, TodayQuest } from '../../shared/api'
import { complete, redeem, undo } from '../actions'
import { call, messageOf, refresh } from '../api'
import { Icon, Piece } from '../art'
import { longDay, number, questDetail } from '../format'
import { Jar } from '../Jar'
import { Loaded, Title, useLook } from '../parts'
import { go, Link } from '../router'
import { say } from '../toast'

const PATH = '/api/dashboard'
const REPEAT_TAP = 700

export const Today = () => <Loaded<Dashboard> path={PATH}>{(data) => <Board {...data} />}</Loaded>

function Board(board: Dashboard) {
  const { day, dayEndsAt, balance, level, streak, goal, remaining, quests, upcoming, week } = board
  const look = useLook()
  // Quests finished during this visit keep their place, so a second tap cannot land on the next one.
  const [settled] = useState(() => new Set(quests.filter((quest) => quest.done).map((quest) => quest.completionId)))
  const isSettled = (quest: TodayQuest) => quest.done && settled.has(quest.completionId)

  useEffect(() => {
    const timer = setTimeout(() => void refresh(PATH), Math.max(1000, dayEndsAt - Date.now() + 1000))
    return () => clearTimeout(timer)
  }, [dayEndsAt])

  const lastLevel = useRef(level.level)
  useEffect(() => {
    if (level.level > lastLevel.current && look.showLevel) say(`ถึงเลเวล ${level.level} แล้ว`)
    lastLevel.current = level.level
  }, [level.level, look.showLevel])

  const row = (quest: TodayQuest) => <QuestRow key={quest.questId} quest={quest} day={day} />
  const empty = quests.length + upcoming.length === 0
  const earned = week.reduce((sum, { points }) => sum + points, 0)
  const progress = [
    look.showLevel && `เลเวล ${level.level}`,
    look.showStreak && streak > 1 && `ทำต่อเนื่อง ${streak} วัน`,
    `7 วันล่าสุดได้ ${number(earned)} ${look.unit}`,
  ].filter(Boolean)

  return (
    <>
      <section className="list" aria-label="ภารกิจวันนี้">
        <header>
          <p>{longDay(day)}</p>
          <Title>{empty ? 'วันนี้ยังว่าง' : remaining > 0 ? `วันนี้เหลือ ${remaining} อย่าง` : 'วันนี้หมดแล้ว'}</Title>
          {empty && <p>พิมพ์สิ่งที่อยากทำแล้วกดบวก ทำเสร็จเมื่อไรได้ 10 {look.unit}</p>}
        </header>
        <ul>{quests.filter((quest) => !isSettled(quest)).map(row)}</ul>
        <QuickAdd unit={look.unit} />
        {upcoming.length > 0 && <><h2>ยังไม่ถึงกำหนด</h2><ul>{upcoming.map(row)}</ul></>}
        {quests.some(isSettled) && <><h2>เสร็จแล้ว</h2><ul>{quests.filter(isSettled).map(row)}</ul></>}
        <Link className="progress-link" href="/progress">{progress.map((part) => <span key={String(part)}>{part}</span>)}</Link>
      </section>
      <section className="shelf" aria-label={look.unit}>
        <Jar balance={balance} price={goal?.price} item={look.item} level={look.showLevel ? level.level : undefined} />
        <div className="sum">
          <strong>{number(balance)}</strong>
          <p>{look.unit}</p>
          {goal
            ? <p>{goal.remaining > 0 ? <>อีก {number(goal.remaining)} ถึง<Link href={`/shop/${goal.id}`}>{goal.name}</Link></> : 'ครบแล้ว แลกได้เลย'}</p>
            : <p><Link href="/shop">เลือกรางวัลเป้าหมาย</Link></p>}
        </div>
        {goal?.remaining === 0 && <RedeemButton goal={goal} />}
      </section>
    </>
  )
}

function RedeemButton({ goal }: { goal: { id: number; name: string } }) {
  const [busy, setBusy] = useState(false)
  return (
    <button className="button redeem" disabled={busy} onClick={async (event) => {
      setBusy(true)
      await redeem(goal, [PATH], event.currentTarget)
      setBusy(false)
    }}>แลก{goal.name}</button>
  )
}

const sizeFor = (points: number) => points >= 40 ? 44 : points >= 20 ? 36 : points >= 10 ? 28 : 22

function QuestRow({ quest, day }: { quest: TodayQuest; day: string }) {
  const look = useLook()
  const token = useRef<HTMLSpanElement>(null)
  const locked = useRef(false)
  const [saving, setSaving] = useState(false)
  const checked = saving ? !quest.done : quest.done
  const detail = questDetail(quest, day)

  const toggle = async () => {
    if (locked.current) return
    locked.current = true
    setSaving(true)
    if (quest.done) await undo(quest.completionId!, PATH, token.current)
    else await complete(quest, look.unit, token.current)
    setSaving(false)
    setTimeout(() => { locked.current = false }, REPEAT_TAP)
  }
  return (
    <li>
      <button className="quest" aria-pressed={checked} aria-busy={saving} onClick={() => void toggle()}>
        <span className="token" ref={token}>{checked ? <Icon name="tick" /> : <Piece item={look.item} size={sizeFor(quest.points)} />}</span>
        <span className="name"><span>{quest.name}</span>{detail && <small>{detail}</small>}</span>
        <b>{quest.points}<span className="hidden"> {look.unit}</span></b>
      </button>
    </li>
  )
}

function QuickAdd({ unit }: { unit: string }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const add = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!name.trim()) return input.current?.focus()
    setBusy(true)
    try {
      const quest = await call<Quest>('POST', '/api/quests', { name })
      setName('')
      say(`เพิ่มแล้ว ทำเสร็จได้ ${quest.points} ${unit}`, { action: { label: 'แก้รายละเอียด', run: () => go(`/quests/${quest.id}`) } })
      await refresh(PATH)
    } catch (error) {
      say(messageOf(error))
    }
    setBusy(false)
  }
  return (
    <form className="quick-add" onSubmit={(event) => void add(event)}>
      <input ref={input} aria-label="ชื่อภารกิจใหม่" placeholder="เพิ่มภารกิจ" value={name} maxLength={120} autoComplete="off" enterKeyHint="done" onChange={(event) => setName(event.target.value)} />
      <button aria-label="เพิ่มภารกิจ"><Icon name="plus" /></button>
    </form>
  )
}
