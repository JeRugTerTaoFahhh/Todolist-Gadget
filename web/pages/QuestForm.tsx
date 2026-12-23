import { useState } from 'react'
import type { Quest, Repeat } from '../../shared/api'
import { call } from '../api'
import { WEEKDAY_NAMES, WEEKDAYS } from '../format'
import { Choice, Confirm, Field, Loaded, numberOrText, Title, useLook, useSubmit } from '../parts'
import { go, useUnsaved } from '../router'
import { say } from '../toast'

const BACK = { href: '/quests', label: 'ภารกิจ' }
const PRESETS = [[5, 'ง่าย'], [10, 'กลาง'], [20, 'ยาก'], [40, 'โหด']] as const
const EVERY_DAY = 127

export function QuestForm({ id }: { id?: number }) {
  return (
    <>
      <Title back={BACK}>{id ? 'แก้ภารกิจ' : 'เพิ่มภารกิจ'}</Title>
      <Loaded<{ quests: Quest[] }> path="/api/quests">{({ quests }) => {
        const quest = quests.find((each) => each.id === id)
        if (id && !quest) return <p className="empty">ไม่พบภารกิจนี้ อาจถูกลบไปแล้ว</p>
        return <Form quest={quest} categories={[...new Set(quests.flatMap((each) => each.category ?? []))]} />
      }}</Loaded>
    </>
  )
}

function Form({ quest, categories }: { quest?: Quest; categories: string[] }) {
  const { unit } = useLook()
  const [name, setName] = useState(quest?.name ?? '')
  const [points, setPoints] = useState(String(quest?.points ?? 10))
  const [repeat, setRepeat] = useState<Repeat>(quest?.repeat ?? 'once')
  const [weekdays, setWeekdays] = useState(quest?.weekdays || EVERY_DAY)
  const [dueOn, setDueOn] = useState(quest?.dueOn ?? '')
  const [category, setCategory] = useState(quest?.category ?? '')
  const [note, setNote] = useState(quest?.note ?? '')
  const { busy, submit, problem } = useSubmit()
  useUnsaved([name, points, repeat, weekdays, dueOn, category, note])

  const save = async () => {
    const body = { name, points: numberOrText(points), repeat, weekdays, dueOn: dueOn || null, category, note }
    await (quest ? call('PATCH', `/api/quests/${quest.id}`, body) : call('POST', '/api/quests', body))
    say(quest ? 'บันทึกแล้ว' : 'เพิ่มแล้ว')
    go('/quests', true)
  }
  const archive = async () => {
    await call('PATCH', `/api/quests/${quest!.id}`, { archived: !quest!.archived })
    say(quest!.archived ? 'เอาออกจากคลังแล้ว' : 'เก็บเข้าคลังแล้ว')
    go('/quests', true)
  }

  return (
    <form className="form" onSubmit={(event) => { event.preventDefault(); void submit(save) }}>
      <Field label="ชื่อ"><input value={name} maxLength={120} autoComplete="off" onChange={(event) => setName(event.target.value)} /></Field>
      <div>
        <Choice legend={unit} name="points" value={Number(points)} onChange={(value) => setPoints(String(value))}
          options={PRESETS.map(([value, label]) => ({ value, label: <>{label} <b>{value}</b></> }))} />
        <Field label="หรือกรอกเอง 1–500"><input className="short" inputMode="numeric" value={points} onChange={(event) => setPoints(event.target.value)} /></Field>
      </div>
      <Choice legend="ทำซ้ำ" name="repeat" value={repeat} onChange={setRepeat}
        options={[{ value: 'once', label: 'ครั้งเดียว' }, { value: 'daily', label: 'ทุกวัน' }, { value: 'weekly', label: 'เลือกวัน' }]} />
      {repeat === 'weekly' && (
        <fieldset className="choice days">
          <legend>วันที่ทำ</legend>
          <div>
            {WEEKDAYS.map((label, i) => (
              <label key={label}>
                <input type="checkbox" checked={Boolean(weekdays & (1 << i))} aria-label={WEEKDAY_NAMES[i]} onChange={() => setWeekdays(weekdays ^ (1 << i))} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <Field label={repeat === 'once' ? 'กำหนดส่ง (ไม่ใส่ก็ได้)' : 'ทำถึงวันที่ (ไม่ใส่ก็ได้)'}><input className="short" type="date" value={dueOn} onChange={(event) => setDueOn(event.target.value)} /></Field>
      <Field label="หมวด (ไม่ใส่ก็ได้)"><input list="categories" value={category} maxLength={40} autoComplete="off" onChange={(event) => setCategory(event.target.value)} /></Field>
      <datalist id="categories">{categories.map((each) => <option key={each} value={each} />)}</datalist>
      <Field label="โน้ต (ไม่ใส่ก็ได้)"><textarea rows={3} value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} /></Field>
      {problem}
      <button className="button" disabled={busy}>{quest ? 'บันทึก' : 'เพิ่มภารกิจ'}</button>
      {quest && (
        <div className="aside">
          <button type="button" className="text-button" disabled={busy} onClick={() => void submit(archive)}>{quest.archived ? 'เอาออกจากคลัง' : 'เก็บเข้าคลัง'}</button>
          <Confirm label="ลบ" question="ลบภารกิจนี้ไหม แต้มและประวัติที่ได้ไปแล้วยังอยู่" yes="ลบภารกิจ" no="ไม่ลบ" run={async () => {
            await call('DELETE', `/api/quests/${quest.id}`)
            say('ลบแล้ว')
            go('/quests', true)
          }} />
        </div>
      )}
    </form>
  )
}
