import { useState } from 'react'
import type { Dashboard, Redemption, RewardList } from '../../shared/api'
import { redeem } from '../actions'
import { useResource } from '../api'
import { Icon, RewardArt } from '../art'
import { number } from '../format'
import { Jar } from '../Jar'
import { Loaded, Title, useLook } from '../parts'
import { Link } from '../router'

const REWARDS = '/api/rewards'
const BOARD = '/api/dashboard'
const BAG = '/api/redemptions'

export function Shop() {
  const look = useLook()
  const { data: bag } = useResource<{ items: Redemption[] }>(BAG)
  const waiting = bag?.items.filter((item) => !item.usedAt).length ?? 0
  return (
    <Loaded<Dashboard> path={BOARD}>{({ balance, goal }) => (
      <>
        <header className="shop-top">
          <div>
            <Title>ร้านรางวัล</Title>
            <p>มี <b>{number(balance)}</b> {look.unit}</p>
            <Link className="text-button" href="/bag">กระเป๋า{waiting > 0 && ` มี ${waiting} ชิ้น`}</Link>
          </div>
          <Jar balance={balance} price={goal?.price} item={look.item} />
        </header>
        <Loaded<RewardList> path={REWARDS}>{(list) => <Shelves {...list} balance={balance} unit={look.unit} />}</Loaded>
      </>
    )}</Loaded>
  )
}

function Shelves({ rewards, goalRewardId, balance, unit }: RewardList & { balance: number; unit: string }) {
  const ordered = rewards.toSorted((a, b) => Number(b.id === goalRewardId) - Number(a.id === goalRewardId))
  return (
    <>
      {rewards.length === 0 && <p className="empty">ชั้นยังว่าง ใส่ของที่อยากได้ แล้วตั้งราคาเป็น{unit}</p>}
      <ul className="shelves">
        {ordered.map((reward) => {
          const missing = reward.price - balance
          const soldOut = reward.stock === 0
          const ready = missing <= 0 && !soldOut
          const isGoal = reward.id === goalRewardId
          return (
            <li key={reward.id} className={`good${ready ? ' ready' : ''}${isGoal ? ' goal' : ''}`}>
              <Link href={`/shop/${reward.id}`} aria-label={`แก้ ${reward.name}`}><RewardArt {...reward} name="" /></Link>
              <div className="edge">
                <p className="name">{reward.name}</p>
                <p><b>{number(reward.price)}</b> {unit}{isGoal && ', เป้าหมาย'}</p>
                {reward.stock !== null && reward.stock > 0 && <p>เหลือ {reward.stock}</p>}
                {ready ? <RedeemButton reward={reward} /> : (
                  <p className="missing">{soldOut ? 'หมดแล้ว' : `อีก ${number(missing)}`}{!soldOut && reward.estimatedDays !== null && `, ราว ${Math.max(1, Math.ceil(reward.estimatedDays * missing / reward.price))} วัน`}</p>
                )}
              </div>
            </li>
          )
        })}
        <li className="good add"><Link href="/shop/new" tabIndex={-1} aria-hidden="true"><Icon name="plus" /></Link><div className="edge"><p className="name"><Link href="/shop/new">เพิ่มรางวัล</Link></p></div></li>
      </ul>
    </>
  )
}

function RedeemButton({ reward }: { reward: { id: number; name: string } }) {
  const [busy, setBusy] = useState(false)
  return (
    <button className="button redeem" disabled={busy} aria-label={`แลก ${reward.name}`} onClick={async (event) => {
      const art = event.currentTarget.closest('.good')!.querySelector('.art')
      setBusy(true)
      await redeem(reward, [REWARDS, BOARD, BAG], art)
      setBusy(false)
    }}>แลก</button>
  )
}
