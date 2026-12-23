import { useSyncExternalStore } from 'react'

type Message = { text: string; quiet?: boolean; action?: { label: string; run: () => void } }
let message: Message | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const show = (next: Message | null) => {
  message = next
  for (const listener of listeners) listener()
}

/** A quiet message is only read aloud, for changes the page already shows. */
export function say(text: string, options: Omit<Message, 'text'> = {}) {
  clearTimeout(timer)
  show({ text, ...options })
  timer = setTimeout(() => show(null), options.action ? 8000 : 5000)
}

export function Toast() {
  const current = useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }, () => message)
  return (
    <div className={current && !current.quiet ? 'toast' : 'hidden'}>
      <p role="status">{current?.text}</p>
      {current?.action && <button onClick={() => { current.action!.run(); show(null) }}>{current.action.label}</button>}
    </div>
  )
}
