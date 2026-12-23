import type { Dashboard } from '../../shared/api'
import { Piece } from '../art'
import { longDay, number, weekdayInitial } from '../format'
import { Loaded, Title, useLook } from '../parts'

const STEPS = 20
const TALLEST = 6

export function Progress() {
  const look = useLook()
  return (
    <Loaded<Dashboard> path="/api/dashboard">{({ level, streak, week, day }) => {
      const most = Math.max(...week.map(({ points }) => points))
      const perPiece = Math.max(5, Math.ceil(most / TALLEST / 5) * 5)
      const filled = Math.floor((level.current / level.needed) * STEPS)
      return (
        <>
          <Title back={{ href: '/', label: 'วันนี้' }}>{look.showLevel ? `เลเวล ${level.level}` : 'ความคืบหน้า'}</Title>
          {look.showLevel && (
            <section className="level">
              <div className="steps" aria-hidden="true">
                {Array.from({ length: STEPS }, (_, i) => <span key={i} className={i < filled ? 'on' : undefined}><Piece item={look.item} size={24} /></span>)}
              </div>
              <p>อีก {number(level.needed - level.current)} ถึงเลเวล {level.level + 1}</p>
              <p className="quiet">นับจาก{look.unit}ที่ได้จากภารกิจทั้งหมด {number(level.xp)} แลกรางวัลแล้วไม่ลด</p>
            </section>
          )}
          {look.showStreak && <section><h2>ทำต่อเนื่อง</h2><p>{streak > 0 ? `${streak} วันแล้ว` : 'เริ่มนับจากภารกิจถัดไปที่ทำเสร็จ'}</p></section>}
          <section>
            <h2>7 วันล่าสุด</h2>
            <ol className="week">
              {week.map(({ day: each, points }) => (
                <li key={each} aria-label={`${longDay(each)} ได้ ${points} ${look.unit}`}>
                  <span className="pile">{Array.from({ length: Math.ceil(points / perPiece) }, (_, i) => <Piece key={i} item={look.item} tone={i % 3} size={26} />)}</span>
                  <b>{number(points)}</b>
                  <small>{each === day ? 'วันนี้' : weekdayInitial(each)}</small>
                </li>
              ))}
            </ol>
            {most > 0 && <p className="quiet">1 ชิ้นเท่ากับไม่เกิน {perPiece} {look.unit}</p>}
          </section>
        </>
      )
    }}</Loaded>
  )
}
