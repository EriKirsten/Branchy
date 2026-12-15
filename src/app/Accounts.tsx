/**
 * The start screen: what Branchy shows while he is in no account. Each account that was signed in
 * on this computer has a square (its picture, its name, an arrow to go in, three points to edit it),
 * a square with a plus and the button under them add one. He asked for it on 8 December 2026 and
 * drew it; the design canvas has no picture of it. An account whose sign-in is kept opens at once,
 * one that was signed out asks for its password.
 */
import { useEffect, useState, useSyncExternalStore, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { hub, type KnownAccount } from '../real/hub'
import { HubError, SIGNED_OUT, hubActions, startAsk } from '../real/hubClient'
import { pickFiles, squareOf } from '../real/files'
import { SignIn } from './SignIn'

type Open = null | { kind: 'add' } | { kind: 'in'; id: string; then: 'go' | 'edit' } | { kind: 'edit'; id: string }

const said = (e: unknown) => (e instanceof Error ? e.message : 'It did not work')

const SQUARE: CSSProperties = { position: 'relative', width: 148, height: 148, boxSizing: 'border-box', border: '1px solid var(--b-hair)', borderRadius: 12, background: 'var(--b-panel)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, color: 'var(--b-t2)' }

/** An account's circle: its picture when its sign-in is kept and it has one, else two letters of its name. */
function Circle({ account, side, draft }: { account: { id: string; name: string }; side: number; draft?: string }) {
  const picture = draft || hubActions.accountPicture(account.id)
  return (
    <span aria-hidden="true" style={{ flex: 'none', width: side, height: side, borderRadius: '50%', background: picture ? `center / cover no-repeat url("${picture}")` : 'var(--b-t1)', color: 'var(--b-ground)', fontSize: side * 0.36, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {picture ? '' : account.name.slice(0, 2)}
    </span>
  )
}

function Dialog({ label, width, children, onClose }: { label: string; width: number; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--b-shadow)' }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="dlg" role="dialog" aria-label={label} style={{ width, boxSizing: 'border-box', padding: 20, border: '1px solid var(--b-frame)', borderRadius: 12, background: 'var(--b-raised)', boxShadow: '0 16px 40px var(--b-shadow)' }}>
        {children}
      </div>
    </div>
  )
}

/** The password of an account that was signed out here, and the six digits when it wants them. */
function Password({ account, then, onClose, onEdit }: { account: KnownAccount; then: 'go' | 'edit'; onClose: () => void; onEdit: () => void }) {
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [needsCode, setNeedsCode] = useState(false)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!password) return setProblem('Write your password')
    setBusy(true)
    setProblem('')
    try {
      await hubActions.signInTo(account.id, password, code, then === 'go')
      if (then === 'edit') onEdit()
    } catch (error) {
      if (error instanceof HubError && error.needsCode) {
        setNeedsCode(true)
        setProblem(code ? error.message : '')
      } else setProblem(said(error))
      setBusy(false)
    }
  }
  return (
    <Dialog label={'Sign in as ' + account.name} width={320} onClose={onClose}>
      <form onSubmit={send}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <Circle account={account} side={40} />
          <div style={{ minWidth: 0 }}>
            <div className="cut" style={{ fontSize: 14, fontWeight: 600, color: 'var(--b-t1)' }}>{account.name}</div>
            <div className="cut mono" style={{ fontSize: 12, color: 'var(--b-t3)' }}>{account.tag}</div>
          </div>
        </div>
        <input className="field" style={{ display: 'block', width: '100%' }} type="password" aria-label="Password" placeholder="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        {needsCode && (
          <input className="field mono" style={{ display: 'block', width: '100%', marginTop: 10, letterSpacing: '.12em' }} aria-label="The six digits of your authenticator app" placeholder="6 digits from the app" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus />
        )}
        {problem && <div className="warn" role="alert" style={{ marginTop: 10 }}>{problem}</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 16 }}>
          <button className="b" type="button" onClick={onClose}>Cancel</button>
          <button className="b main" type="submit" style={{ opacity: busy ? 0.6 : 1 }}>Sign in</button>
        </div>
      </form>
    </Dialog>
  )
}

/** The three points of a square: the account's name, picture, phone number and e-mail. */
function Edit({ account, onClose }: { account: KnownAccount; onClose: () => void }) {
  const [was, setWas] = useState<{ name: string; email: string; phone: string } | null>(null)
  const [name, setName] = useState(account.name)
  const [email, setEmail] = useState(account.email)
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | null>(null)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    hubActions.profileOf(account.id).then(
      (now) => {
        if (!live) return
        setWas(now)
        setName(now.name)
        setEmail(now.email)
        setPhone(now.phone)
      },
      (e) => live && setProblem(said(e)),
    )
    return () => {
      live = false
    }
  }, [account.id])
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture.url) }, [picture])

  const pick = async () => {
    const file = (await pickFiles('image/png,image/jpeg,image/webp,image/gif'))[0]
    if (!file) return
    try {
      const blob = await squareOf(file)
      setPicture({ blob, url: URL.createObjectURL(blob) })
    } catch {
      setProblem('That file is not a picture')
    }
  }
  const newEmail = !!was && email.trim().toLowerCase() !== was.email.toLowerCase()
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || !was) return
    if (name.trim().length < 2) return setProblem('A name has 2 to 20 characters')
    if (newEmail && !/^\S+@\S+\.\S+$/.test(email.trim())) return setProblem('Write your e-mail')
    if (newEmail && !password) return setProblem('A new e-mail needs your password')
    setBusy(true)
    setProblem('')
    try {
      await hubActions.changeProfile(account.id, { ...(name.trim() !== was.name ? { name: name.trim() } : {}), ...(phone.trim() !== was.phone ? { phone: phone.trim() } : {}) }, picture?.blob)
      if (newEmail) await hubActions.changeEmailOf(account.id, email.trim(), password)
      onClose()
    } catch (error) {
      setProblem(said(error))
      setBusy(false)
    }
  }
  const line: CSSProperties = { display: 'grid', gridTemplateColumns: '92px minmax(0, 1fr)', alignItems: 'center', gap: 10, marginTop: 10 }
  const word: CSSProperties = { fontSize: 12, color: 'var(--b-t3)' }
  return (
    <Dialog label={'Edit ' + account.name} width={380} onClose={onClose}>
      <form onSubmit={save}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 8 }}>
          <span style={{ position: 'relative', flex: 'none', width: 56, height: 56 }}>
            <Circle account={{ id: account.id, name: name || account.name }} side={56} draft={picture?.url} />
            <button type="button" aria-label="Change the picture" onClick={() => void pick()} style={{ position: 'absolute', right: -5, bottom: -5, width: 26, height: 26, boxSizing: 'border-box', borderRadius: '50%', border: '2px solid var(--b-raised)', background: 'var(--b-pick)', color: 'var(--b-t1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4zM12 16a3 3 0 100-6 3 3 0 000 6z" /></svg>
            </button>
          </span>
          <div style={{ minWidth: 0 }}>
            <div className="cut" style={{ fontSize: 14, fontWeight: 600, color: 'var(--b-t1)' }}>Edit profile</div>
            <div className="cut mono" style={{ fontSize: 12, color: 'var(--b-t3)' }}>{account.tag}</div>
          </div>
        </div>
        <label style={line}><span style={word}>Name</span><input className="field" aria-label="Name" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label style={line}><span style={word}>Phone number</span><input className="field" aria-label="Phone number" inputMode="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+ ]/g, ''))} /></label>
        <label style={line}><span style={word}>E-mail</span><input className="field" type="email" aria-label="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        {newEmail && <label style={line}><span style={word}>Your password</span><input className="field" type="password" aria-label="Your password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>}
        {problem && <div className="warn" role="alert" style={{ marginTop: 10 }}>{problem}</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 16 }}>
          <button className="b" type="button" onClick={onClose}>Cancel</button>
          <button className="b main" type="submit" style={{ opacity: busy || !was ? 0.6 : 1 }}>Save</button>
        </div>
      </form>
    </Dialog>
  )
}

export function Accounts() {
  const accounts = useSyncExternalStore(hub.subscribe, () => hub.getState().accounts)
  // "Switch" inside Branchy may have asked for something to be open as he arrives here.
  const [open, setOpen] = useState<Open>(() => {
    const asked = startAsk.what
    startAsk.what = ''
    return asked === 'add' ? { kind: 'add' } : asked.startsWith('in:') ? { kind: 'in', id: asked.slice(3), then: 'go' } : null
  })
  const [menu, setMenu] = useState('')
  const [problem, setProblem] = useState('')
  const found = open && open.kind !== 'add' ? accounts.find((a) => a.id === open.id) : undefined

  const goIn = (a: KnownAccount) => {
    setMenu('')
    setProblem('')
    if (!a.signedIn) return setOpen({ kind: 'in', id: a.id, then: 'go' })
    // A sign-in that its hub ended asks for the password again; anything else is said here.
    hubActions.switchTo(a.id).catch((e) => (said(e) === SIGNED_OUT ? setOpen({ kind: 'in', id: a.id, then: 'go' }) : setProblem(said(e))))
  }
  const dots = (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
  )
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, height: '100%', background: 'var(--b-ground)', color: 'var(--b-t2)', font: '13px/1.5 var(--b-font)' }} onMouseDown={() => menu && setMenu('')}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 16, maxWidth: 680 }}>
        {accounts.map((a) => (
          <div key={a.id + a.url} style={SQUARE}>
            <button aria-label={(a.signedIn ? 'Go in as ' : 'Sign in as ') + a.name} onClick={() => goIn(a)} style={{ position: 'absolute', inset: 0, borderRadius: 12, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, color: 'inherit' }}>
              <Circle account={a} side={56} />
              <span className="cut" style={{ maxWidth: 120, fontSize: 13, fontWeight: 500, color: 'var(--b-t1)' }}>{a.name}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ position: 'absolute', right: 12, bottom: 12, color: 'var(--b-t3)' }}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </button>
            <button className="b" aria-label={'More for ' + a.name} aria-haspopup="menu" aria-expanded={menu === a.id} onMouseDown={(e) => e.stopPropagation()} onClick={() => setMenu(menu === a.id ? '' : a.id)} style={{ position: 'absolute', right: 6, top: 6, width: 26, height: 26, padding: 0, justifyContent: 'center' }}>
              {dots}
            </button>
            {menu === a.id && (
              <div className="pop" role="menu" onMouseDown={(e) => e.stopPropagation()} style={{ position: 'absolute', right: 6, top: 34, zIndex: 5, minWidth: 190, padding: 4, border: '1px solid var(--b-frame)', borderRadius: 8, background: 'var(--b-raised)', boxShadow: '0 12px 30px var(--b-shadow)' }}>
                <button className="b" role="menuitem" style={{ width: '100%' }} onClick={() => { setMenu(''); setOpen(a.signedIn ? { kind: 'edit', id: a.id } : { kind: 'in', id: a.id, then: 'edit' }) }}>Edit profile</button>
                <button className="b bad" role="menuitem" style={{ width: '100%' }} onClick={() => { setMenu(''); void hubActions.removeFromHere(a.id) }}>Remove from this computer</button>
              </div>
            )}
          </div>
        ))}
        <button aria-label="Add an account" onClick={() => setOpen({ kind: 'add' })} style={SQUARE}>
          <span aria-hidden="true" style={{ width: 56, height: 56, boxSizing: 'border-box', borderRadius: '50%', border: '1px solid var(--b-frame)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--b-t2)' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </span>
        </button>
      </div>
      <button className="b line" onClick={() => setOpen({ kind: 'add' })} style={{ height: 34, padding: '0 22px', borderRadius: 999 }}>Add account</button>
      {problem && <div className="warn" role="alert">{problem}</div>}
      {open?.kind === 'add' && (
        <Dialog label="Add account" width={340} onClose={() => setOpen(null)}>
          <SignIn onClose={() => setOpen(null)} />
        </Dialog>
      )}
      {open?.kind === 'in' && found && <Password account={found} then={open.then} onClose={() => setOpen(null)} onEdit={() => setOpen({ kind: 'edit', id: found.id })} />}
      {open?.kind === 'edit' && found && <Edit account={found} onClose={() => setOpen(null)} />}
    </div>
  )
}
