import { useState } from 'react'
import source from '../../widget/Todolist-Gadget.js?raw'
import { call, setCached } from '../api'
import { shortDay } from '../format'
import { Confirm, Field, Loaded, Title, useSubmit } from '../parts'
import { say } from '../toast'

const PATH = '/api/widget-token'
type Status = { createdAt: number | null }

const script = source.replace("const SERVER = ''", `const SERVER = '${location.origin}'`)

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text)
    say(done)
  } catch {
    say('คัดลอกไม่ได้ เปิดหน้านี้ใน Safari แล้วลองใหม่')
  }
}

export function WidgetSetup() {
  return (
    <>
      <Title back={{ href: '/settings', label: 'ปรับแต่ง' }}>Widget บน iPhone</Title>
      <p className="empty">เปิดหน้านี้บน iPhone แล้วทำตามลำดับ ใช้ iOS 17 ขึ้นไป</p>
      <ol className="guide">
        <li>
          <h2>ติดตั้ง Scriptable</h2>
          <p>แอปฟรีที่ใช้แสดง widget</p>
          <a className="text-button" href="https://apps.apple.com/th/app/scriptable/id1405459188" target="_blank" rel="noreferrer">เปิดใน App Store</a>
        </li>
        <li>
          <h2>ใส่ script</h2>
          <p>คัดลอก แล้วเปิด Scriptable แตะ + วางทั้งหมด และตั้งชื่อว่า <b>Todolist-Gadget</b></p>
          <button className="button" onClick={() => void copy(script, 'คัดลอก script แล้ว')}>คัดลอก script</button>
        </li>
        <li>
          <h2>เชื่อมต่อด้วย token</h2>
          <p>token ให้ widget อ่านภารกิจ กดเสร็จ และยกเลิกรายการที่เพิ่งกดได้ แต่แลกรางวัลหรือแก้อะไรไม่ได้</p>
          <Loaded<Status> path={PATH}>{(status) => <Token status={status} />}</Loaded>
        </li>
        <li>
          <h2>วางบนหน้าจอโฮม</h2>
          <p>แตะค้างที่ว่างบนหน้าจอโฮม เพิ่มวิดเจ็ตของ Scriptable แล้วเลือกขนาด จากนั้นแตะค้างที่ widget เลือกแก้ไขวิดเจ็ต และเลือก Script เป็น <b>Todolist-Gadget</b> ช่องอื่นปล่อยไว้ตามเดิม</p>
        </li>
      </ol>
      <h2>แต่ละขนาด</h2>
      <dl className="sizes">
        <dt>เล็ก</dt><dd>โหล แต้ม และเป้าหมาย แตะแล้วเปิดเว็บ</dd>
        <dt>กลาง</dt><dd>ภารกิจ 3 ข้อ แตะที่ข้อเพื่อทำเสร็จ</dd>
        <dt>ใหญ่</dt><dd>ภารกิจ 6 ข้อ เป้าหมาย และเลเวล</dd>
        <dt>หน้าจอล็อก</dt><dd>จำนวนภารกิจที่เหลือ</dd>
      </dl>
      <p className="empty">iOS เป็นคนเลือกเวลาอัปเดต widget สิ่งที่แก้ในเว็บจึงอาจใช้เวลาสักพักกว่าจะไปถึง</p>
    </>
  )
}

function Token({ status }: { status: Status }) {
  const [token, setToken] = useState<string | null>(null)
  const { busy, submit, problem } = useSubmit()
  const issue = async () => {
    const issued = await call<{ token: string; createdAt: number }>('POST', PATH)
    setToken(issued.token)
    setCached<Status>(PATH, { createdAt: issued.createdAt })
  }
  const revoke = async () => {
    await call('DELETE', PATH)
    setToken(null)
    setCached<Status>(PATH, { createdAt: null })
  }
  if (token) {
    return (
      <>
        <Field label="token ใหม่" hint="เห็นได้ครั้งนี้ครั้งเดียว ถ้าหายให้สร้างใหม่"><input readOnly value={token} autoComplete="off" spellCheck={false} onFocus={(event) => event.target.select()} /></Field>
        <button className="button" onClick={() => void copy(token, 'คัดลอก token แล้ว')}>คัดลอก token</button>
        <p>กลับไปที่ Scriptable แตะ script เพื่อรัน แล้วแตะ "เชื่อมต่อ"</p>
      </>
    )
  }
  if (status.createdAt === null) {
    return <><button className="button" disabled={busy} onClick={() => void submit(issue)}>สร้าง token</button>{problem}</>
  }
  return (
    <>
      <p className="quiet">มี token ที่ใช้อยู่ สร้างเมื่อ {shortDay(new Date(status.createdAt).toLocaleDateString('sv'))}</p>
      <div className="aside">
        <Confirm label="สร้าง token ใหม่" question="token เดิมจะใช้ไม่ได้ทันที ต้องใส่อันใหม่ใน Scriptable" yes="สร้างใหม่" no="ไม่สร้าง" run={issue} />
        <Confirm label="เพิกถอน token" question="widget จะโหลดภารกิจไม่ได้จนกว่าจะใส่ token ใหม่" yes="เพิกถอน" no="ไม่เพิกถอน" run={revoke} />
      </div>
    </>
  )
}
