import { useEffect, useState } from 'react'
import type { Reward, RewardList } from '../../shared/api'
import { call } from '../api'
import { DEFAULT_ICON, REWARD_ICONS, RewardArt, RewardIcon } from '../art'
import { shrink } from '../image'
import { Choice, Confirm, Field, Loaded, numberOrText, Switch, Title, useLook, useSubmit } from '../parts'
import { go, useUnsaved } from '../router'
import { say } from '../toast'

const BACK = { href: '/shop', label: 'ร้านรางวัล' }

export function RewardForm({ id }: { id?: number }) {
  return (
    <>
      <Title back={BACK}>{id ? 'แก้รางวัล' : 'เพิ่มรางวัล'}</Title>
      <Loaded<RewardList> path="/api/rewards">{({ rewards, goalRewardId }) => {
        const reward = rewards.find((each) => each.id === id)
        if (id && !reward) return <p className="empty">ไม่พบรางวัลนี้ อาจถูกลบไปแล้ว</p>
        return <Form reward={reward} goalRewardId={goalRewardId} />
      }}</Loaded>
    </>
  )
}

function Form({ reward, goalRewardId }: { reward?: Reward; goalRewardId: number | null }) {
  const { unit } = useLook()
  const [name, setName] = useState(reward?.name ?? '')
  const [price, setPrice] = useState(reward ? String(reward.price) : '')
  const [icon, setIcon] = useState(reward?.icon ?? DEFAULT_ICON)
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null)
  const [keepPhoto, setKeepPhoto] = useState(Boolean(reward?.imageVersion))
  const [limited, setLimited] = useState(reward ? reward.stock !== null : false)
  const [stock, setStock] = useState(String(reward?.stock ?? 1))
  const [note, setNote] = useState(reward?.note ?? '')
  const [isGoal, setIsGoal] = useState(reward ? reward.id === goalRewardId : goalRewardId === null)
  const { busy, submit, problem } = useSubmit()
  useUnsaved([name, price, icon, photo?.url, keepPhoto, limited, stock, note, isGoal])
  const days = useEstimate(price)
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])

  const choosePhoto = async (file: File | undefined) => {
    if (!file) return
    const blob = await shrink(file)
    if (blob) setPhoto({ blob, url: URL.createObjectURL(blob) })
    else say('อ่านรูปนี้ไม่ได้ ลองรูปอื่น')
  }
  const save = async () => {
    const stockNow = limited ? numberOrText(stock) : null
    const body = {
      name, price: numberOrText(price), icon, note,
      ...(reward && stockNow === reward.stock ? {} : { stock: stockNow }),
    }
    const { id } = await (reward ? call<Reward>('PATCH', `/api/rewards/${reward.id}`, body) : call<Reward>('POST', '/api/rewards', body))
    // The reward itself is saved by now, so a failure below must not send the user back to a form that would add it twice.
    const extras: Promise<unknown>[] = []
    if (photo) extras.push(call('PUT', `/api/rewards/${id}/image`, photo.blob))
    else if (reward?.imageVersion && !keepPhoto) extras.push(call('DELETE', `/api/rewards/${id}/image`))
    if (isGoal !== (id === goalRewardId)) extras.push(call('PUT', '/api/goal', { rewardId: isGoal ? id : null }))
    const failed = (await Promise.allSettled(extras)).some(({ status }) => status === 'rejected')
    say(failed ? 'บันทึกรางวัลแล้ว แต่รูปหรือเป้าหมายยังไม่ได้บันทึก' : reward ? 'บันทึกแล้ว' : 'วางบนชั้นแล้ว')
    go('/shop', true)
  }

  return (
    <form className="form" onSubmit={(event) => { event.preventDefault(); void submit(save) }}>
      <Field label="ชื่อ"><input value={name} maxLength={120} autoComplete="off" onChange={(event) => setName(event.target.value)} /></Field>
      <Field label={`ราคาเป็น${unit}`} hint={<span role="status">{days !== null && `ประมาณ ${days} วัน ตาม${unit}เฉลี่ย 7 วันล่าสุด`}</span>}>
        <input className="short" inputMode="numeric" value={price} onChange={(event) => setPrice(event.target.value)} />
      </Field>
      {photo || keepPhoto ? (
        <div className="photo">
          {photo ? <img className="art" src={photo.url} alt="รูปที่เลือก" /> : <RewardArt {...reward!} name="รูปปัจจุบัน" />}
          <button type="button" className="text-button" onClick={() => { setPhoto(null); setKeepPhoto(false) }}>เอารูปออก</button>
        </div>
      ) : (
        <Choice legend="ภาพ" name="icon" plain value={icon} onChange={setIcon}
          options={Object.entries(REWARD_ICONS).map(([value, { name: label }]) => ({ value, name: label, label: <RewardIcon icon={value} /> }))} />
      )}
      <label className="file text-button">{photo || keepPhoto ? 'เปลี่ยนรูป' : 'ใช้รูปถ่ายแทน'}
        <input type="file" accept="image/*" onChange={(event) => { void choosePhoto(event.target.files?.[0]); event.target.value = '' }} />
      </label>
      <Switch label="ตั้งเป็นเป้าหมาย" checked={isGoal} onChange={setIsGoal} />
      <Switch label="มีจำนวนจำกัด" checked={limited} onChange={setLimited} />
      {limited && <Field label="เหลือกี่ชิ้น"><input className="short" inputMode="numeric" value={stock} onChange={(event) => setStock(event.target.value)} /></Field>}
      <Field label="โน้ต (ไม่ใส่ก็ได้)"><textarea rows={3} value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} /></Field>
      {problem}
      <button className="button" disabled={busy}>{reward ? 'บันทึก' : 'เพิ่มรางวัล'}</button>
      {reward && (
        <div className="aside">
          <Confirm label="ลบ" question="ลบรางวัลนี้ไหม ชิ้นที่แลกไปแล้วยังอยู่ในกระเป๋า" yes="ลบรางวัล" no="ไม่ลบ" run={async () => {
            await call('DELETE', `/api/rewards/${reward.id}`)
            say('ลบแล้ว')
            go('/shop', true)
          }} />
        </div>
      )}
    </form>
  )
}

function useEstimate(price: string) {
  const [estimate, setEstimate] = useState<{ price: string; days: number | null } | null>(null)
  useEffect(() => {
    if (!/^[1-9]\d{0,5}$/.test(price)) return
    const timer = setTimeout(() => {
      // The estimate is a hint; when it cannot load, the form works the same without it.
      call<{ estimatedDays: number | null }>('GET', `/api/rewards/estimate?price=${price}`)
        .then(({ estimatedDays }) => setEstimate({ price, days: estimatedDays }), () => setEstimate(null))
    }, 350)
    return () => clearTimeout(timer)
  }, [price])
  return estimate?.price === price ? estimate.days : null
}
