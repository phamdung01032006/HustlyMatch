// Simulated sign-in (docs/LOGIN_FLOW_PLAN.md §3.1). No real account: two demo accounts, or any email + password.
import { useState } from 'react'
import { ArrowRight, Info } from 'lucide-react'
import { PEOPLE, PERSONAS } from '../data/mock.js'
import { useAccount } from '../state/actions.js'
import { Avatar, Button, Label, StickerPiece, StickerStar } from '../components/ui.jsx'

export default function Login({ full }) {
  const { signIn } = useAccount()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const submit = (e) => {
    e.preventDefault()
    if (!email.trim() || !pw) { setErr('Enter your email and password, or pick a demo account below.'); return }
    signIn('u-linh', full)
  }
  return (
    <div className="page container auth">
      <section className="slab slab--paper auth__card" aria-labelledby="auth-title">
        <StickerStar className="auth__star" />
        <StickerPiece className="auth__piece" />
        <Label>Hustlyspace · Hustly Match</Label>
        <h1 id="auth-title" className="auth__title">Sign in</h1>
        <form className="auth__form" onSubmit={submit} noValidate>
          <div className="auth__field">
            <Label as="label" htmlFor="li-email">Email</Label>
            <input id="li-email" className={`input${err && !email.trim() ? ' is-error' : ''}`} type="email" autoComplete="email" placeholder="you@university.edu.vn" value={email} onChange={(e) => { setEmail(e.target.value); setErr('') }} />
          </div>
          <div className="auth__field">
            <Label as="label" htmlFor="li-pw">Password</Label>
            <input id="li-pw" className={`input${err && !pw ? ' is-error' : ''}`} type="password" autoComplete="current-password" placeholder="Any password" value={pw} onChange={(e) => { setPw(e.target.value); setErr('') }} />
          </div>
          {err && <p className="auth__err" role="alert">{err}</p>}
          <Button type="submit" size="lg" iconRight={ArrowRight}>Sign in</Button>
          <p className="auth__demo-note"><Info aria-hidden /> Demo only. No password is checked: any email and password signs in as Linh.</p>
        </form>

        <div className="auth__or" role="separator"><span>Demo accounts</span></div>
        <div className="auth__accounts">
          {Object.values(PERSONAS).map((p) => (
            <button key={p.id} type="button" className="auth__acct" onClick={() => signIn(p.id, full)}>
              <Avatar id={p.id} size="md" />
              <span>
                <b>{PEOPLE[p.id].name.split(' ').slice(-1)[0]}</b>
                <small>{p.id === 'u-linh' ? 'Student, no team yet' : 'Leader of The Next Wave'}</small>
              </span>
              <ArrowRight className="auth__go" aria-hidden />
            </button>
          ))}
        </div>
        <p className="auth__alt">No account yet? <a className="link" href="#/signup">Sign up</a></p>
      </section>
    </div>
  )
}
