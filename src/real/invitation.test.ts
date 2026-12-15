import { describe, expect, it } from 'vitest'
import { INVITED, readInvitation, whereWord, writeInvitation } from './invitation'

describe('an invitation that says where the hub is', () => {
  it('holds the addresses and the hub\'s code, and reads back as it was written', () => {
    const line = writeInvitation(['http://192.168.1.20:5330', 'http://26.10.20.30:5330'], 'ABCD-EFGH-JKLM')
    expect(line.startsWith('B1.')).toBe(true)
    expect(readInvitation(line)).toEqual({ addresses: ['http://192.168.1.20:5330', 'http://26.10.20.30:5330'], code: 'ABCD-EFGH-JKLM' })
    expect(readInvitation('  ' + line + '\n')).toEqual(readInvitation(line))
  })
  it('shows no address at a glance', () => {
    const line = writeInvitation(['http://192.168.1.20:5330'], 'ABCD-EFGH-JKLM')
    expect(line).not.toContain('192')
    expect(line).not.toContain('5330')
    expect(line).not.toContain('ABCD')
  })
  it('puts the numbers before a name, each address once, eight at most', () => {
    expect(readInvitation(writeInvitation(['http://my-pc:5330', 'http://10.0.0.5:5330/', '10.0.0.5:5330', 'http://[fe80::1]:5330'], 'A'))?.addresses).toEqual(['http://10.0.0.5:5330', 'http://[fe80::1]:5330', 'http://my-pc:5330'])
    expect(readInvitation(writeInvitation(Array.from({ length: 12 }, (_, i) => 'http://10.0.0.' + i + ':5330'), 'A'))?.addresses.length).toBe(8)
  })
  it('keeps https and may be without a code: then it only says where the hub is', () => {
    expect(readInvitation(writeInvitation(['https://hub.example.org'], ''))).toEqual({ addresses: ['https://hub.example.org'], code: '' })
  })
  it('is not written without an address, nor with a code that is none', () => {
    expect(writeInvitation([], 'ABCD')).toBe('')
    expect(writeInvitation(['not an address'], 'ABCD')).toBe('')
    expect(writeInvitation(['http://10.0.0.5:5330/path'], 'ABCD')).toBe('')
    expect(writeInvitation(['http://10.0.0.5:5330'], 'AB CD')).toBe('')
  })
  it('reads nothing that is not exactly one: an address, the hub\'s own code, a broken line', () => {
    expect(readInvitation('http://10.0.0.5:5330')).toBeNull()
    expect(readInvitation('ABCD-EFGH-JKLM')).toBeNull()
    expect(readInvitation('')).toBeNull()
    expect(readInvitation('B1.')).toBeNull()
    expect(readInvitation('B1.!!!')).toBeNull()
    expect(readInvitation('B1.' + 'A'.repeat(2000))).toBeNull()
  })
  it('takes no address that is more than a machine and a port', () => {
    const made = (inside: string) => 'B1.' + btoa(inside).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(readInvitation(made('10.0.0.5:5330|ABCD'))).toEqual({ addresses: ['http://10.0.0.5:5330'], code: 'ABCD' })
    expect(readInvitation(made('10.0.0.5:5330/api/x|ABCD'))).toBeNull()
    expect(readInvitation(made('user@10.0.0.5:5330|ABCD'))).toBeNull()
    expect(readInvitation(made('10.0.0.5:5330?x=1|ABCD'))).toBeNull()
    expect(readInvitation(made('javascript:alert(1)|ABCD'))).toBeNull()
    expect(readInvitation(made('10.0.0.5:5330|AB<CD'))).toBeNull()
    expect(readInvitation(made('|ABCD'))).toBeNull()
    expect(readInvitation(made('10.0.0.5:5330'))).toBeNull()
  })
  it('names a hub by its address, and one reached through an invitation not by it', () => {
    expect(whereWord('http://10.0.0.5:5330', [])).toBe('10.0.0.5:5330')
    expect(whereWord('http://10.0.0.5:5330', ['http://10.0.0.9:5330'])).toBe('10.0.0.5:5330')
    expect(whereWord('http://10.0.0.5:5330', ['http://10.0.0.5:5330'])).toBe(INVITED)
    expect(INVITED).not.toMatch(/\d/)
  })
})
