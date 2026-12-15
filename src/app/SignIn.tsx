/**
 * Signing in, and making an account: what "Add account" on the start screen opens. The design
 * canvas does not draw this, so it is kept to the least: the fields, one button, and where the hub
 * runs. It uses the canvas's own pieces (field, button) so it sits in the same look.
 *
 * Making an account says its rules while he types (his words of 12 December 2026): what a name
 * may be, the form of an e-mail, what the password needs with a mark once it is met, and a way to
 * see the password. The rules themselves are in `signup.ts`, and the hub has the same.
 *
 * An invitation he was given goes into the box "Invitation" of a new account, or where the hub's
 * address is written: one that says where its hub is (`invitation.ts`) takes this window there by
 * itself, so nobody has to type an address (his words of 13 December 2026).
 */
import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { hub } from '../real/hub'
import { HubError, hubActions, hubWord } from '../real/hubClient'
import { readInvitation } from '../real/invitation'
import { nodeUrl } from '../real/node'
import { NAME_LABEL, NAME_MOST, PASSWORD_MOST, emailProblem, nameProblem, passwordProblem, passwordRules } from './signup'

const small = { marginTop: 5, fontSize: 12, lineHeight: '16px' } as const

/** The line under a box: what is wrong with it, once he left it. */
function Under({ problem }: { problem: string }) {
  return problem ? <div className="warn" role="alert" style={small}>{problem}</div> : null
}

export function SignIn({ onClose }: { onClose: () => void }) {
  // An invitation that led this window here waits for the account he makes.
  const [making, setMaking] = useState(() => !!hub.getState().invitation)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  // A box says what is wrong with it only after he left it, or pressed the button: not while he is still typing.
  const [left, setLeft] = useState({ name: false, email: false, password: false })
  const [code, setCode] = useState('')
  const [needsCode, setNeedsCode] = useState(false)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [moving, setMoving] = useState(false)
  const [address, setAddress] = useState('')
  const [url, setUrl] = useState(hub.getState().url)
  const [invitation, setInvitation] = useState(() => hub.getState().invitation)
  // Whether this hub takes new accounts by invitation only: it says so before anyone signs in.
  const invited = useSyncExternalStore(hub.subscribe, () => hub.getState().invite)
  // The hub this window knows does not answer: the line that says where it runs says so.
  const away = useSyncExternalStore(hub.subscribe, () => hub.getState().away)
  const here = !url || url === nodeUrl
  const where = here ? 'this computer' : hubWord(url)

  const rules = passwordRules(password)
  const allMet = rules.every((rule) => rule.met) && password.length <= PASSWORD_MOST
  const wrong = {
    name: making ? nameProblem(name) : '',
    email: emailProblem(email),
    password: making ? passwordProblem(password) : password ? '' : 'Write your password',
  }

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setProblem('')
    setLeft({ name: true, email: true, password: true })
    if (wrong.name || wrong.email || wrong.password) return
    if (making && invited && !invitation.trim()) return setProblem('Write the invitation you were given')
    setBusy(true)
    try {
      if (making) {
        // An invitation that says where its hub is: the account is made there.
        let given = invitation.trim()
        if (readInvitation(given)) {
          if (!(await hubActions.look(given))) return setProblem('The hub of this invitation does not answer')
          setUrl(hub.getState().url)
          given = hub.getState().invitation
          setInvitation(given)
        }
        await hubActions.signUp(name.trim(), email.trim(), password, given)
      } else await hubActions.signIn(email.trim(), password, code)
    } catch (error) {
      if (error instanceof HubError && error.needsCode) {
        setNeedsCode(true)
        setProblem(code ? error.message : '')
      } else if (hub.getState().away) setProblem('The hub on ' + where + ' does not answer')
      else setProblem(error instanceof Error ? error.message : 'It did not work')
    } finally {
      setBusy(false)
    }
  }

  const move = async (to: string) => {
    setProblem('')
    const ok = await hubActions.look(to)
    if (!ok) return setProblem(readInvitation(to) ? 'The hub of this invitation does not answer' : to.trim() ? 'No hub answers at that address' : 'The hub on this computer does not answer either')
    setUrl(hub.getState().url)
    setMoving(false)
    setAddress('')
    // An invitation is for a new account: its code stands in the box of one.
    const given = hub.getState().invitation
    if (given) {
      setInvitation(given)
      setMaking(true)
    }
  }

  const field = { display: 'block', width: '100%', marginTop: 10 } as const
  const tiny = { height: 24, padding: '0 8px', fontSize: 12 } as const
  return (
    <form onSubmit={send} noValidate>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 4 }}>
        <strong style={{ flex: 1, fontSize: 14, fontWeight: 600, color: 'var(--b-t1)' }}>{making ? 'Make your account' : 'Sign in'}</strong>
        <button className="b" type="button" aria-label="Close" style={{ width: 26, height: 26, padding: 0, justifyContent: 'center' }} onClick={onClose}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /></svg>
        </button>
      </div>
      {making && (
        <>
          {/* His words of 12 December 2026: what the name is for stands above its box, and how long it may be inside the box, at the right. */}
          <label style={{ display: 'block', marginTop: 14 }}>
            <span style={{ display: 'block', marginBottom: 6, fontSize: 12, color: 'var(--b-t3)' }}>{NAME_LABEL}</span>
            <span style={{ position: 'relative', display: 'block' }}>
              <input className="field" style={{ display: 'block', width: '100%', paddingRight: 52 }} aria-label="Your name" placeholder="Your name" maxLength={NAME_MOST} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setLeft((was) => ({ ...was, name: true }))} autoFocus />
              <span className="mono" aria-label={name.length + ' of ' + NAME_MOST + ' characters'} style={{ position: 'absolute', right: 10, top: 0, height: 32, display: 'flex', alignItems: 'center', fontSize: 12, color: 'var(--b-t4)', pointerEvents: 'none' }}>{name.length}/{NAME_MOST}</span>
            </span>
          </label>
          <Under problem={left.name ? wrong.name : ''} />
        </>
      )}
      <input className="field" style={field} type="email" aria-label="E-mail" placeholder="E-mail" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => setLeft((was) => ({ ...was, email: true }))} autoFocus={!making} />
      <Under problem={left.email ? wrong.email : ''} />
      <div style={{ position: 'relative', marginTop: 10 }}>
        <input className="field" style={{ display: 'block', width: '100%', paddingRight: 36 }} type={shown ? 'text' : 'password'} aria-label="Password" placeholder="Password" autoComplete={making ? 'new-password' : 'current-password'} autoCapitalize="off" autoCorrect="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} onBlur={() => setLeft((was) => ({ ...was, password: true }))} />
        <button className="b" type="button" aria-label={shown ? 'Hide the password' : 'Show the password'} aria-pressed={shown} style={{ position: 'absolute', right: 3, top: 3, width: 26, height: 26, padding: 0, justifyContent: 'center' }} onClick={() => setShown(!shown)}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z" />
            <circle cx="8" cy="8" r="2" />
            {shown && <path d="M3 13L13 3" />}
          </svg>
        </button>
      </div>
      {making ? (
        <div role="status" aria-label="What the password needs" style={{ ...small, display: 'flex', flexWrap: 'wrap', columnGap: 12, rowGap: 2 }}>
          {rules.map((rule) => (
            <span key={rule.label} data-met={rule.met} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: rule.met ? 'var(--b-green)' : left.password && password ? 'var(--b-redtext)' : 'var(--b-t4)' }}>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {rule.met ? <path d="M2.5 6.5l2.5 2.5 4.5-5" /> : <circle cx="6" cy="6" r="3.2" />}
              </svg>
              {rule.label}
            </span>
          ))}
          {allMet && <span style={{ color: 'var(--b-green)' }}>The password is OK</span>}
          {password.length > PASSWORD_MOST && <span style={{ color: 'var(--b-redtext)' }}>The password is too long</span>}
        </div>
      ) : (
        <Under problem={left.password ? wrong.password : ''} />
      )}
      {making && (
        <input className="field mono" style={field} aria-label="Invitation" placeholder={invited ? 'Invitation' : 'Invitation, if you were given one'} autoComplete="off" spellCheck={false} maxLength={1200} value={invitation} onChange={(e) => setInvitation(e.target.value)} />
      )}
      {needsCode && !making && (
        <input className="field mono" style={{ ...field, letterSpacing: '.12em' }} aria-label="The six digits of your authenticator app" placeholder="6 digits from the app" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus />
      )}
      {problem && <div className="warn" role="alert" style={{ marginTop: 10 }}>{problem}</div>}
      <button className="b main" type="submit" style={{ width: '100%', justifyContent: 'center', marginTop: 16, height: 32, opacity: busy ? 0.6 : 1 }}>
        {making ? 'Make the account' : 'Sign in'}
      </button>
      <button className="b" type="button" style={{ width: '100%', justifyContent: 'center', marginTop: 6 }} onClick={() => { setMaking(!making); setProblem(''); setNeedsCode(false); setLeft({ name: false, email: false, password: false }) }}>
        {making ? 'I have an account' : 'Make an account'}
      </button>
      <div style={{ marginTop: 18, paddingTop: 12, borderTop: '1px solid var(--b-hair)', fontSize: 12, color: away ? 'var(--b-t2)' : 'var(--b-t4)' }}>
        {moving ? (
          <div style={{ display: 'flex', gap: 6 }}>
            <input className="field mono" style={{ flex: 1, minWidth: 0, height: 28, fontSize: 12 }} aria-label="Address of the hub, or an invitation" placeholder="Address or invitation" value={address} onChange={(e) => setAddress(e.target.value)} autoFocus />
            <button className="b line" type="button" onClick={() => void move(address)}>Use</button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 }}>
            {/* The whole address shows: a line that is cut hides the one thing he has to read. */}
            <span style={{ flex: away && !here ? '1 1 100%' : '1 1 150px', minWidth: 0, overflowWrap: 'anywhere' }}>{away ? 'The hub on ' + where + ' does not answer' : 'The hub runs on ' + where}</span>
            {away && !here && <button className="b line" type="button" style={tiny} onClick={() => void move('')}>Use this computer</button>}
            <button className="b" type="button" style={tiny} onClick={() => { setMoving(true); setProblem('') }}>Change…</button>
          </div>
        )}
      </div>
    </form>
  )
}
