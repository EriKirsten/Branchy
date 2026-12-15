import { describe, expect, it } from 'vitest'
import { anyOld, isMine, isShared, mineOf, ownSkills, ownSubscriptions, skillsOf, subscriptionsOf, takesOld, withMine, withSeen } from './owned'

type Thing = { id: string; owner?: string }
const a: Thing = { id: '1', owner: 'ana' }
const b: Thing = { id: '2', owner: 'ben' }
const old: Thing = { id: '3' }
const made: Thing = { id: '4' }

describe('whose a thing of the node is', () => {
  it('is the account it names, and nobody else', () => {
    expect(isMine(a, 'ana')).toBe(true)
    expect(isMine(a, 'ben')).toBe(false)
    expect(mineOf([a, b, old], 'ana')).toEqual([a])
    expect(mineOf([a, b, old], 'ben')).toEqual([b])
  })
  it('is nobody while it names no account, and in no account nothing is shown', () => {
    expect(isMine(old, 'ana')).toBe(false)
    expect(isMine(old, '')).toBe(false)
    expect(isMine({ owner: '' }, '')).toBe(false)
    expect(mineOf([a, b, old], '')).toEqual([])
  })
})

describe('one account changing its part of a list', () => {
  it('leaves what the others have, and names its own', () => {
    const next = withMine([a, b, old], [made], 'ana')
    expect(next).toEqual([b, old, { id: '4', owner: 'ana' }])
  })
  it('takes its own away when it holds none any more', () => {
    expect(withMine([a, b], [], 'ana')).toEqual([b])
  })
  it('changes nothing in no account', () => {
    expect(withMine([a, b], [], '')).toEqual([a, b])
  })
})

describe('what was made before conversations knew their account', () => {
  it('is noticed in any of the lists', () => {
    expect(anyOld([a, b], [])).toBe(false)
    expect(anyOld([a], [old])).toBe(true)
    expect(anyOld([{ owner: '' }])).toBe(true)
  })
  it('goes to the owner of this computer\'s hub, not to another account on it', () => {
    expect(takesOld({ here: true, owner: true, hubOwner: 'Erich' })).toBe(true)
    expect(takesOld({ here: true, owner: false, hubOwner: 'Erich' })).toBe(false)
  })
  it('goes to whoever is there while nobody took the hub, or when the hub is elsewhere', () => {
    expect(takesOld({ here: true, owner: false, hubOwner: '' })).toBe(true)
    expect(takesOld({ here: false, owner: false, hubOwner: 'Somebody' })).toBe(true)
  })
})

describe('the skills of an account', () => {
  type S = { id: string; name: string; locked?: boolean; owner?: string }
  const plan: S = { id: 'branchy-plan', name: 'plan', locked: true }
  const make: S = { id: 'branchy-make', name: 'make-skill', locked: true }
  const anas: S = { id: 's1', name: 'notes', owner: 'ana' }
  const bens: S = { id: 's2', name: 'notes', owner: 'ben' }
  const early: S = { id: 's3', name: 'old-one' }
  it('are the ones that come with Branchy, then its own, and never those of the account beside it', () => {
    expect(skillsOf([plan, make, anas, bens, early], 'ana')).toEqual([plan, make, anas])
    expect(skillsOf([plan, make, anas, bens, early], 'ben')).toEqual([plan, make, bens])
  })
  it('are only the ones of Branchy for an account that made none, and in no account', () => {
    expect(skillsOf([plan, make, anas, bens, early], 'cy')).toEqual([plan, make])
    expect(skillsOf([plan, make, anas, bens, early], '')).toEqual([plan, make])
  })
  it('let one of its own that is called like one of Branchy stand in its place, for that account alone', () => {
    const own: S = { id: 's4', name: 'plan', owner: 'ana' }
    expect(skillsOf([plan, make, own], 'ana')).toEqual([make, own])
    expect(skillsOf([plan, make, own], 'ben')).toEqual([plan, make])
  })
  it('count one from before as old, and never one of Branchy', () => {
    expect(anyOld(ownSkills([plan, make, anas]))).toBe(false)
    expect(anyOld(ownSkills([plan, make, anas, early]))).toBe(true)
  })
})

describe('the subscriptions of an account', () => {
  type Sub = { id: string; kind: string; owner?: string; name?: string }
  const local: Sub = { id: 'ollama', kind: 'local' }
  const example: Sub = { id: 'example', kind: 'example' }
  const anas: Sub = { id: 'claude', kind: 'subscription', owner: 'ana' }
  const bens: Sub = { id: 'claudeab12', kind: 'subscription', owner: 'ben' }
  const key: Sub = { id: 'codexkeycd34', kind: 'key', owner: 'ben' }
  const found: Sub = { id: 'codex', kind: 'subscription' }
  const all = [anas, local, bens, key, found, example]
  it('are its own and what is the computer\'s', () => {
    expect(subscriptionsOf(all, 'ana')).toEqual([anas, local, example])
    expect(subscriptionsOf(all, 'ben')).toEqual([local, bens, key, example])
  })
  it('are not a sign-in nobody took yet, and in no account only the computer\'s', () => {
    expect(subscriptionsOf(all, 'cy')).toEqual([local, example])
    expect(subscriptionsOf(all, '')).toEqual([local, example])
    expect(isShared(found)).toBe(false)
  })
  it('change for one account and stay for the others', () => {
    const next = withSeen(all, [local, { ...bens, name: 'Work' }, example], 'ben')
    expect(next).toEqual([anas, found, local, { ...bens, name: 'Work' }, example])
  })
  it('name the account on one it adds, and nobody on the computer\'s', () => {
    const next = withSeen([anas, local], [local, { id: 'new', kind: 'key' }], 'ben')
    expect(next).toEqual([anas, local, { id: 'new', kind: 'key', owner: 'ben' }])
  })
  it('count a sign-in from before as old, and never the computer\'s', () => {
    expect(anyOld(ownSubscriptions([local, example, anas]))).toBe(false)
    expect(anyOld(ownSubscriptions([local, example, anas, found]))).toBe(true)
  })
})
