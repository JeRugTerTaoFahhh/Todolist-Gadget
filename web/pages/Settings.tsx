import { useState } from 'react'
import type { Appearance, Settings } from '../../shared/api'
import { PALETTE_IDS, PALETTES, themeColors } from '../../shared/theme'
import { call, logout, messageOf, refresh, setCached } from '../api'
import { ITEMS, Piece, type Item } from '../art'
import { Choice, Field, Loaded, Switch, Title, useSubmit } from '../parts'
import { Link } from '../router'
import { say } from '../toast'

const PATH = '/api/settings'
type Change = { timezone?: string; dayStart?: number; appearance?: Partial<Appearance> }

let waiting: Change = {}
let timer: ReturnType<typeof setTimeout> | undefined
async function send() {
  const change = waiting
  waiting = {}
  try {
    await call('PATCH', PATH, change)
  } catch (error) {
    say(messageOf(error))
    await refresh(PATH)
  }
}
/** Shows the change at once and sends quick successive ones, like dragging in the color picker, together. */
function save(settings: Settings, change: Change) {
  setCached<Settings>(PATH, { ...settings, ...change, appearance: { ...settings.appearance, ...change.appearance } })
  waiting = { ...waiting, ...change, ...(change.appearance ? { appearance: { ...waiting.appearance, ...change.appearance } } : {}) }
  clearTimeout(timer)
  timer = setTimeout(() => void send(), 300)
}

const toClock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

export const SettingsPage = () => (
  <>
    <Title>ปรับแต่ง</Title>
    <Loaded<Settings> path={PATH}>{(settings) => <Form settings={settings} />}</Loaded>
  </>
)

function Form({ settings }: { settings: Settings }) {
  const { appearance: look, timezone, dayStart } = settings
  const [unit, setUnit] = useState(look.unit)
  const { busy, submit, problem } = useSubmit()
  const change = (appearance: Partial<Appearance>) => save(settings, { appearance })
  const saveUnit = () => {
    const next = unit.trim()
    if (next && next !== look.unit) change({ unit: next })
    else setUnit(look.unit)
  }
  return (
    <div className="form">
      <Choice legend="ชุดสี" name="palette" plain value={look.palette} onChange={(palette) => change({ palette, accent: PALETTES[palette].accent })}
        options={PALETTE_IDS.map((palette) => ({ value: palette, label: <Swatch palette={palette} item={look.item} /> }))} />
      <Field label="สีเน้น" hint="ตัวหนังสือที่ใช้สีนี้จะปรับเข้มอ่อนให้เองจนอ่านออก"><input type="color" value={look.accent} onChange={(event) => change({ accent: event.target.value })} /></Field>
      <Choice legend="สว่างหรือมืด" name="mode" value={look.mode} onChange={(mode) => change({ mode })}
        options={[{ value: 'system', label: 'ตามเครื่อง' }, { value: 'light', label: 'สว่าง' }, { value: 'dark', label: 'มืด' }]} />
      <Choice legend="ของในโหล" name="item" plain value={look.item} onChange={(item) => change({ item })}
        options={(Object.keys(ITEMS) as Item[]).map((item) => ({ value: item, label: <><Piece item={item} size={40} />{ITEMS[item].name}</> }))} />
      <Field label="ชื่อหน่วย" hint="เช่น แต้ม ลูกอม ดาว"><input className="short" value={unit} maxLength={12} autoComplete="off" onChange={(event) => setUnit(event.target.value)} onBlur={saveUnit} onKeyDown={(event) => { if (event.key === 'Enter') saveUnit() }} /></Field>
      <Choice legend="มุม" name="corners" value={look.corners} onChange={(corners) => change({ corners })}
        options={[{ value: 'round', label: 'มน' }, { value: 'soft', label: 'มนนิดเดียว' }, { value: 'square', label: 'เหลี่ยม' }]} />
      <Choice legend="รายการ" name="density" value={look.density} onChange={(density) => change({ density })}
        options={[{ value: 'airy', label: 'โปร่ง' }, { value: 'compact', label: 'กระชับ' }]} />
      <div>
        <Switch label="เสียง" checked={look.sound} onChange={(sound) => change({ sound })} />
        <Switch label="แสดงเลเวล" checked={look.showLevel} onChange={(showLevel) => change({ showLevel })} />
        <Switch label="แสดงวันที่ทำต่อเนื่อง" checked={look.showStreak} onChange={(showStreak) => change({ showStreak })} />
      </div>
      <Field label="เริ่มวันใหม่ตอน" hint="ภารกิจที่ทำซ้ำจะกลับมาตอนเวลานี้">
        <input className="short" type="time" value={toClock(dayStart)} onChange={(event) => {
          const [hours, minutes] = event.target.value.split(':').map(Number)
          if (hours !== undefined && minutes !== undefined) save(settings, { dayStart: hours * 60 + minutes })
        }} />
      </Field>
      <Field label="เขตเวลา">
        <select value={timezone} onChange={(event) => save(settings, { timezone: event.target.value })}>
          {[...new Set([timezone, ...Intl.supportedValuesOf('timeZone')])].map((zone) => <option key={zone}>{zone}</option>)}
        </select>
      </Field>
      {problem}
      <div className="more">
        <Link className="text-button" href="/settings/widget">Widget บน iPhone</Link>
        <Link className="text-button" href="/settings/backup">สำรองข้อมูล</Link>
      </div>
      <div className="aside"><button className="text-button" disabled={busy} onClick={() => void submit(logout)}>ออกจากระบบ</button></div>
    </div>
  )
}

function Swatch({ palette, item }: { palette: keyof typeof PALETTES; item: Item }) {
  const { light } = themeColors({ palette, accent: PALETTES[palette].accent })
  return (
    <>
      <svg className="swatch" viewBox="0 0 64 40" aria-hidden="true">
        <path fill={light.ground} d="M0 0h64v27H0z" />
        <path fill={light.shelf} d="M0 27h64v13H0z" />
        <g transform="translate(20 6)" fill={light.accent}>{ITEMS[item].mark}</g>
      </svg>
      {PALETTES[palette].name}
    </>
  )
}
