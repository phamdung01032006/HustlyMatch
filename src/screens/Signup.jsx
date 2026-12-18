// Simulated sign-up (docs/LOGIN_FLOW_PLAN.md §3.2). Asks nothing about matching; that waits until the first "Find".
import { useState } from 'react'
import { ArrowRight, Info } from 'lucide-react'
import { useAccount } from '../state/actions.js'
import { Button, Label, StickerBurst } from '../components/ui.jsx'

export default function Signup() {
  const { signUp } = useAccount()
  const [f, setF] = useState({ name: '', email: '', pw: '' })
  const [err, setErr] = useState('')
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr('') }
  const submit = (e) => {
    e.preventDefault()
    if (!f.name.trim() || !f.email.trim() || !f.pw) { setErr('Fill in your name, email and a password.'); return }
    signUp()
  }
  const bad = (k) => err && !String(f[k]).trim()
  return (
    <div className="page container auth">
      <section className="slab slab--paper auth__card" aria-labelledby="auth-title">
        <StickerBurst className="auth__star" />
        <Label>Hustlyspace · Hustly Match</Label>
        <h1 id="auth-title" className="auth__title">Create your account</h1>
        <p className="auth__sub">Takes a few seconds. We only ask what you want to find when you press Find.</p>
        <form className="auth__form" onSubmit={submit} noValidate>
          <div className="auth__field">
            <Label as="label" htmlFor="su-name">Name</Label>
            <input id="su-name" className={`input${bad('name') ? ' is-error' : ''}`} autoComplete="name" placeholder="Your name" value={f.name} onChange={(e) => set('name', e.target.value)} />
          </div>
          <div className="auth__field">
            <Label as="label" htmlFor="su-email">Email</Label>
            <input id="su-email" className={`input${bad('email') ? ' is-error' : ''}`} type="email" autoComplete="email" placeholder="you@university.edu.vn" value={f.email} onChange={(e) => set('email', e.target.value)} />
          </div>
          <div className="auth__field">
            <Label as="label" htmlFor="su-pw">Password</Label>
            <input id="su-pw" className={`input${bad('pw') ? ' is-error' : ''}`} type="password" autoComplete="new-password" placeholder="Any password" value={f.pw} onChange={(e) => set('pw', e.target.value)} />
          </div>
          {err && <p className="auth__err" role="alert">{err}</p>}
          <Button type="submit" size="lg" iconRight={ArrowRight}>Create account</Button>
          <p className="auth__demo-note"><Info aria-hidden /> Demo only. Nothing is saved as a real account: you start as a new student with a clean slate.</p>
        </form>
        <p className="auth__alt">Already have an account? <a className="link" href="#/login">Sign in</a></p>
      </section>
    </div>
  )
}
