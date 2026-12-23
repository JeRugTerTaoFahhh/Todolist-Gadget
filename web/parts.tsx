import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Appearance } from '../shared/api'
import { Icon } from './art'
import { messageOf, refresh, useResource } from './api'
import { Link } from './router'

export const Look = createContext<Appearance | null>(null)
export function useLook() {
  const look = use(Look)
  if (!look) throw new Error('useLook needs a signed-in page')
  return look
}

export function Title({ children, back }: { children: string; back?: { href: string; label: string } }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    document.title = `${children} | Todolist-Gadget`
  }, [children])
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  return (
    <>
      {back && <Link className="back" href={back.href}><Icon name="back" />{back.label}</Link>}
      <h1 ref={heading} tabIndex={-1}>{children}</h1>
    </>
  )
}

/** Shows old data with a note when a refresh fails, and a retry when there is nothing to show yet. */
export function Loaded<T>({ path, children }: { path: string; children: (data: T) => ReactNode }) {
  const { data, error } = useResource<T>(path)
  const retry = error && <p className="problem" role="alert">{error}{data ? ' ข้อมูลอาจไม่ล่าสุด' : ''} <button className="text-button" onClick={() => void refresh(path)}>ลองใหม่</button></p>
  if (data) return <>{retry}{children(data)}</>
  return retry || <div className="waiting" role="status"><span className="hidden">กำลังโหลด</span><i /><i /><i /></div>
}

export function useSubmit() {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const submit = async (work: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setProblem(null)
    try {
      await work()
    } catch (error) {
      setProblem(messageOf(error))
    } finally {
      setBusy(false)
    }
  }
  return { busy, submit, problem: problem && <p className="problem" role="alert">{problem}</p> }
}

export function Confirm({ label, question, yes, no, run }: { label: string; question: string; yes: string; no: string; run: () => Promise<void> }) {
  const [asking, setAsking] = useState(false)
  const { busy, submit, problem } = useSubmit()
  const group = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const asked = useRef(false)
  useEffect(() => {
    if (asking) group.current?.focus()
    else if (asked.current) trigger.current?.focus()
    asked.current = asking
  }, [asking])
  if (!asking) return <button type="button" className="text-button" ref={trigger} onClick={() => setAsking(true)}>{label}</button>
  return (
    <div className="confirm" role="group" aria-label={question} tabIndex={-1} ref={group}>
      <p>{question}</p>
      <button type="button" className="button" disabled={busy} onClick={() => void submit(run)}>{yes}</button>
      <button type="button" className="text-button" onClick={() => setAsking(false)}>{no}</button>
      {problem}
    </div>
  )
}

type Option<T> = { value: T; label: ReactNode; name?: string }
export function Choice<T extends string | number>({ legend, name, options, value, onChange, plain, hideLegend }: {
  legend: string; name: string; options: Option<T>[]; value: T | null; onChange: (value: T) => void; plain?: boolean; hideLegend?: boolean
}) {
  return (
    <fieldset className={plain ? 'choice plain' : hideLegend ? 'choice first' : 'choice'}>
      <legend className={hideLegend ? 'hidden' : undefined}>{legend}</legend>
      <div>
        {options.map((option) => (
          <label key={option.value}>
            <input type="radio" name={name} checked={option.value === value} aria-label={option.name} onChange={() => onChange(option.value)} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}
export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="switch"><span>{label}</span><input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} /></label>
}

/** Text that is not a number goes to the API as typed, so it is refused; NaN would turn into null and pick the default. */
export function numberOrText(value: string) {
  const parsed = Number(value)
  return value.trim() === '' || Number.isNaN(parsed) ? value : parsed
}
