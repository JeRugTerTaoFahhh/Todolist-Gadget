import { useState } from 'react'
import { refresh } from '../api'
import { createBackup, readBackup, restore, type Backup } from '../backup'
import { number } from '../format'
import { Title, useLook, useSubmit } from '../parts'
import { go } from '../router'
import { say } from '../toast'

const savedOn = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })

export function BackupPage() {
  return (
    <>
      <Title back={{ href: '/settings', label: 'ปรับแต่ง' }}>สำรองข้อมูล</Title>
      <section><Save /></section>
      <section><Restore /></section>
    </>
  )
}

function Save() {
  const [file, setFile] = useState<File | null>(null)
  const { busy, submit, problem } = useSubmit()
  // A phone has no visible download folder, so it gets the share sheet, which must open directly from a tap.
  const shares = file && matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })
  const share = () => navigator.share({ files: [file!] }).catch((error: unknown) => {
    if (!(error instanceof DOMException && error.name === 'AbortError')) throw error
  })
  const download = () => {
    const url = URL.createObjectURL(file!)
    Object.assign(document.createElement('a'), { href: url, download: file!.name }).click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  return (
    <>
      <h2>เก็บสำเนา</h2>
      <p>ได้ไฟล์ JSON หนึ่งไฟล์ มีภารกิจ รางวัล รูป ประวัติแต้ม และการปรับแต่ง ไม่มีรหัสผ่านหรือ token</p>
      {problem}
      {file
        ? <><button className="button" onClick={() => shares ? void share() : download()}>บันทึกไฟล์</button><p className="quiet">{file.name}</p></>
        : <button className="button" disabled={busy} onClick={() => void submit(async () => setFile(await createBackup()))}>{busy ? 'กำลังรวบรวม' : 'สร้างไฟล์สำรอง'}</button>}
    </>
  )
}

function Restore() {
  const { unit } = useLook()
  const [backup, setBackup] = useState<Backup | null>(null)
  const { busy, submit, problem } = useSubmit()
  const choose = async (file: File | undefined) => {
    if (!file) return
    const read = await readBackup(file)
    setBackup(read)
    if (!read) say('ไฟล์นี้ไม่ใช่ไฟล์สำรองของ Todolist-Gadget')
  }
  const run = async () => {
    const { quests, rewards, balance, incomplete } = await restore(backup!)
    await refresh('/api/settings')
    say(incomplete
      ? 'นำเข้าภารกิจและแต้มแล้ว แต่รูปหรือการปรับแต่งบางอย่างไม่ครบ'
      : `นำเข้าแล้ว ภารกิจ ${quests} รางวัล ${rewards} และ ${number(balance)} ${unit}`)
    go('/')
  }
  return (
    <>
      <h2>นำสำเนากลับมา</h2>
      <p>ใช้ตอนย้ายไปฐานข้อมูลใหม่ นำเข้าได้เฉพาะตอนที่ยังไม่มีประวัติแต้ม เพราะประวัติแต้มลบหรือเขียนทับไม่ได้</p>
      {backup ? (
        <div className="confirm">
          <p>ไฟล์เมื่อ {savedOn.format(new Date(backup.savedAt))} มีภารกิจและรางวัลรวม {backup.tables.quests.length + backup.tables.rewards.length} รายการ ภารกิจและรางวัลที่ใส่ไว้ตอนนี้จะถูกแทนที่</p>
          <button className="button" disabled={busy} onClick={() => void submit(run)}>{busy ? 'กำลังนำเข้า' : 'นำเข้า'}</button>
          <button className="text-button" disabled={busy} onClick={() => setBackup(null)}>ไม่นำเข้า</button>
        </div>
      ) : (
        <label className="file text-button">เลือกไฟล์สำรอง
          <input type="file" accept="application/json,.json" onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = '' }} />
        </label>
      )}
      {problem}
    </>
  )
}
