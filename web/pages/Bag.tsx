import type { Redemption } from '../../shared/api'
import { refund } from '../actions'
import { call, refresh } from '../api'
import { RewardArt } from '../art'
import { number } from '../format'
import { Confirm, Loaded, Title, useLook } from '../parts'
import { say } from '../toast'

const PATH = '/api/redemptions'
const on = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short' })

export function Bag() {
  const { unit } = useLook()
  const row = (item: Redemption) => (
    <li key={item.id} className="kept">
      <RewardArt id={item.rewardId} icon={item.icon} imageVersion={item.imageVersion} name="" />
      <div className="name"><span>{item.name}</span><small>{item.usedAt ? `ใช้เมื่อ ${on.format(item.usedAt)}` : `แลกเมื่อ ${on.format(item.redeemedAt)}`}</small></div>
      {!item.usedAt && (
        <div className="aside">
          <Confirm label="ใช้" question={`ใช้${item.name}เลยไหม ใช้แล้วคืนไม่ได้`} yes="ใช้เลย" no="ยังก่อน" run={async () => {
            await call('POST', `${PATH}/${item.id}/use`)
            say(`ใช้${item.name}แล้ว`)
            await refresh(PATH)
          }} />
          <button className="text-button" onClick={() => void refund(item.id, [PATH])}>คืน รับ {number(item.price)} {unit}กลับ</button>
        </div>
      )}
    </li>
  )
  return (
    <>
      <Title back={{ href: '/shop', label: 'ร้านรางวัล' }}>กระเป๋า</Title>
      <Loaded<{ items: Redemption[] }> path={PATH}>{({ items }) => {
        const waiting = items.filter((item) => !item.usedAt)
        const used = items.filter((item) => item.usedAt)
        return (
          <>
            {waiting.length === 0 && <p className="empty">ยังไม่มีของรอใช้ แลกจากร้านแล้วจะมาอยู่ที่นี่</p>}
            <ul className="rows">{waiting.map(row)}</ul>
            {used.length > 0 && <><h2>ใช้แล้ว</h2><ul className="rows used">{used.map(row)}</ul></>}
          </>
        )
      }}</Loaded>
    </>
  )
}
