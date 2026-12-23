import { useState } from 'react'
import { login } from '../api'
import { Field, useSubmit } from '../parts'

export function Login() {
  const [password, setPassword] = useState('')
  const { busy, submit, problem } = useSubmit()
  return (
    <main className="alone">
      <h1>Todolist-Gadget</h1>
      <form onSubmit={(event) => { event.preventDefault(); void submit(() => login(password)) }}>
        <input type="text" name="username" autoComplete="username" value="owner" readOnly hidden />
        <Field label="รหัสผ่าน">
          <input type="password" name="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </Field>
        {problem}
        <button className="button" disabled={busy}>{busy ? 'กำลังเข้า' : 'เข้าใช้งาน'}</button>
      </form>
    </main>
  )
}
