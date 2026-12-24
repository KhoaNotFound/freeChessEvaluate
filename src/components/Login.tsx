import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

export function Login() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    const { error } = await supabase!.auth.signInWithPassword({
      email: String(form.get('email')), password: String(form.get('password')),
    })
    setBusy(false)
    if (error) setError(error.code === 'invalid_credentials' ? 'Sai email hoặc mật khẩu.' : `Không đăng nhập được: ${error.message}`)
  }

  return (
    <form className="login panel" onSubmit={submit}>
      <h1>Đánh giá ván cờ</h1>
      <label>Email<input name="email" type="email" autoComplete="username" required /></label>
      <label>Mật khẩu<input name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
    </form>
  )
}
