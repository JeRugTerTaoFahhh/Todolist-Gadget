import { useEffect, type ReactNode } from 'react'
import type { Settings } from '../shared/api'
import { Icon, type IconName } from './art'
import { refresh, useResource, useSignedIn } from './api'
import { applyLook } from './look'
import { BackupPage } from './pages/BackupPage'
import { Bag } from './pages/Bag'
import { History } from './pages/History'
import { Login } from './pages/Login'
import { Progress } from './pages/Progress'
import { QuestForm } from './pages/QuestForm'
import { Quests } from './pages/Quests'
import { RewardForm } from './pages/RewardForm'
import { SettingsPage } from './pages/Settings'
import { Shop } from './pages/Shop'
import { Today } from './pages/Today'
import { WidgetSetup } from './pages/WidgetSetup'
import { Look, Title } from './parts'
import { LeaveDialog, Link, usePath } from './router'
import { setSound } from './sound'
import { Toast } from './toast'

const TABS: { href: string; label: string; icon: IconName }[] = [
  { href: '/', label: 'วันนี้', icon: 'today' },
  { href: '/quests', label: 'ภารกิจ', icon: 'quests' },
  { href: '/shop', label: 'ร้าน', icon: 'shop' },
  { href: '/history', label: 'ประวัติ', icon: 'history' },
  { href: '/settings', label: 'ปรับแต่ง', icon: 'settings' },
]

function pageFor(path: string): ReactNode {
  const quest = path.match(/^\/quests\/(\d+)$/)?.[1]
  if (quest) return <QuestForm key={quest} id={Number(quest)} />
  const reward = path.match(/^\/shop\/(\d+)$/)?.[1]
  if (reward) return <RewardForm key={reward} id={Number(reward)} />
  switch (path) {
    case '/': return <Today />
    case '/progress': return <Progress />
    case '/quests': return <Quests />
    case '/quests/new': return <QuestForm key="new" />
    case '/shop': return <Shop />
    case '/shop/new': return <RewardForm key="new" />
    case '/bag': return <Bag />
    case '/history': return <History />
    case '/settings/widget': return <WidgetSetup />
    case '/settings/backup': return <BackupPage />
    case '/settings': return <SettingsPage />
    default: return <><Title>ไม่พบหน้านี้</Title><p><Link href="/">กลับไปหน้าวันนี้</Link></p></>
  }
}

const tabOf = (path: string) => path === '/progress' ? '/' : path === '/bag' ? '/shop' : `/${path.split('/')[1]}`

export function App() {
  return useSignedIn() ? <SignedIn /> : <><Login /><Toast /></>
}

function SignedIn() {
  const path = usePath()
  const { data, error } = useResource<Settings>('/api/settings')
  useEffect(() => {
    if (!data) return
    applyLook(data.appearance)
    setSound(data.appearance.sound)
  }, [data])

  if (!data) {
    return error
      ? <main className="alone"><h1>{error}</h1><p>ภารกิจและแต้มอยู่บนเซิร์ฟเวอร์ ต้องต่อเน็ตก่อนจึงจะเปิดได้</p><button className="button" onClick={() => void refresh('/api/settings')}>ลองใหม่</button></main>
      : <main className="alone" aria-busy="true" />
  }
  return (
    <Look value={data.appearance}><div className="app">
      <nav aria-label="เมนูหลัก">
        {TABS.map(({ href, label, icon }) => (
          <Link key={href} href={href} aria-current={tabOf(path) === href ? 'page' : undefined}><Icon name={icon} />{label}</Link>
        ))}
      </nav>
      <main className={path === '/' ? 'today' : 'page'} key={path}>{pageFor(path)}</main>
      <Toast />
      <LeaveDialog />
    </div></Look>
  )
}
