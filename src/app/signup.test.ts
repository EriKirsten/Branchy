import { describe, expect, it } from 'vitest'
import { emailProblem, nameProblem, passwordProblem, passwordRules } from './signup'

describe('a name for a new account', () => {
  it('takes two to twenty characters, spaces at the ends not counted', () => {
    expect(nameProblem('Al')).toBe('')
    expect(nameProblem('  Al  ')).toBe('')
    expect(nameProblem('A'.repeat(20))).toBe('')
    expect(nameProblem('José Ångström')).toBe('')
    expect(nameProblem("O'Neil-Smith Jr.")).toBe('')
  })
  it('says what is wrong', () => {
    expect(nameProblem('')).toBe('Write your name')
    expect(nameProblem('   ')).toBe('Write your name')
    expect(nameProblem('A')).toBe('A name has at least 2 characters')
    expect(nameProblem('A'.repeat(21))).toBe('A name has up to 20 characters')
    expect(nameProblem('Al#1')).toBe('A name cannot have a # in it')
    expect(nameProblem('Al​ex')).toBe('A name cannot have that character in it')
    expect(nameProblem('Al\nex')).toBe('A name cannot have that character in it')
  })
})

describe('an e-mail for a new account', () => {
  it('is something, an @, something, a point, something', () => {
    expect(emailProblem('a@b.c')).toBe('')
    expect(emailProblem(' name@example.com ')).toBe('')
    expect(emailProblem('first.last+tag@mail.example.org')).toBe('')
  })
  it('says what is wrong', () => {
    expect(emailProblem('')).toBe('Write your e-mail')
    for (const wrong of ['name', 'name@', '@example.com', 'name@example', 'name@example.', 'na me@example.com', 'name@@example.com', 'name@.com'])
      expect(emailProblem(wrong), wrong).toBe('An e-mail looks like name@example.com')
    expect(emailProblem('a'.repeat(200) + '@b.c')).toBe('An e-mail looks like name@example.com')
  })
})

describe('a password for a new account', () => {
  it('needs ten characters, and nothing else', () => {
    expect(passwordRules('123456789').every((rule) => rule.met)).toBe(false)
    expect(passwordRules('1234567890').every((rule) => rule.met)).toBe(true)
    expect(passwordProblem('ten letters')).toBe('')
    expect(passwordProblem('with spaces in it')).toBe('')
  })
  it('says what is wrong', () => {
    expect(passwordProblem('')).toBe('Write a password')
    expect(passwordProblem('too short')).toBe('The password needs: at least 10 characters')
    expect(passwordProblem('x'.repeat(201))).toBe('The password is too long')
  })
})
