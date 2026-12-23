import { useEffect, useRef, useState, useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react'

const listeners = new Set<() => void>()
const notify = () => { for (const listener of listeners) listener() }

/** The path of a form with changes that are not saved, and how to go on when the user chooses to lose them. */
let unsavedAt: string | null = null
let leave: (() => void) | null = null

addEventListener('popstate', () => {
  if (unsavedAt && location.pathname !== unsavedAt) {
    // The browser has already moved, so put the form's address back before asking.
    history.pushState(null, '', unsavedAt)
    leave = () => history.back()
  }
  notify()
})

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export const usePath = () => useSyncExternalStore(subscribe, () => location.pathname)

/** Asks before the page is left while these values differ from what they were at first. */
export function useUnsaved(values: unknown[]) {
  const now = JSON.stringify(values)
  const [first] = useState(now)
  const changed = now !== first
  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    unsavedAt = location.pathname
    addEventListener('beforeunload', warn)
    return () => {
      unsavedAt = null
      removeEventListener('beforeunload', warn)
    }
  }, [changed])
}

const answer = (goOn: boolean) => {
  const next = leave
  leave = null
  if (goOn) unsavedAt = null
  notify()
  if (goOn) next?.()
}

export function LeaveDialog() {
  const asking = useSyncExternalStore(subscribe, () => leave !== null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (asking) dialog.current?.showModal()
    else dialog.current?.close()
  }, [asking])
  return (
    <dialog ref={dialog} aria-labelledby="leave" onCancel={(event) => { event.preventDefault(); answer(false) }}>
      <p id="leave">ยังไม่ได้บันทึก ออกจากหน้านี้แล้วสิ่งที่แก้จะหาย</p>
      <div>
        <button className="button" onClick={() => answer(false)}>แก้ต่อ</button>
        <button className="text-button" onClick={() => answer(true)}>ออกโดยไม่บันทึก</button>
      </div>
    </dialog>
  )
}

/** Replacing is how a form leaves once it has saved, so only the other moves ask. */
export function go(path: string, replace = false) {
  if (path === location.pathname) return
  if (unsavedAt && !replace) {
    leave = () => go(path)
    notify()
    return
  }
  history[replace ? 'replaceState' : 'pushState'](null, '', path)
  scrollTo(0, 0)
  notify()
}

export function Link({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const follow = (event: MouseEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    go(href)
  }
  return <a href={href} onClick={follow} {...rest} />
}
