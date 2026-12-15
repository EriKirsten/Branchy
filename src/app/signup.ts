/**
 * What may be written when an account is made: the rules the dialog shows while he types. The hub
 * decides in the end (service/Branchy.Hub/Hub.cs: CleanName, CleanEmail, GoodPassword), and its
 * rules are these: change both together.
 */
export const NAME_LEAST = 2
export const NAME_MOST = 20
export const PASSWORD_LEAST = 10
export const PASSWORD_MOST = 200

/** What stands above the box of the name. How long a name may be stands inside the box, at its right end. */
export const NAME_LABEL = 'The name others see'

/** What is wrong with a name, or nothing. Spaces at its ends do not count. */
export function nameProblem(name: string): string {
  const clean = name.trim()
  if (!clean) return 'Write your name'
  if (clean.length < NAME_LEAST) return 'A name has at least ' + NAME_LEAST + ' characters'
  if (clean.length > NAME_MOST) return 'A name has up to ' + NAME_MOST + ' characters'
  if (clean.includes('#')) return 'A name cannot have a # in it'
  // What nobody sees: control and format characters, a line's or a paragraph's end.
  if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(clean)) return 'A name cannot have that character in it'
  return ''
}

/** What is wrong with an e-mail, or nothing: something, an @, something, a point, something. */
export function emailProblem(email: string): string {
  const clean = email.trim()
  if (!clean) return 'Write your e-mail'
  if (clean.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@.]+$/.test(clean)) return 'An e-mail looks like name@example.com'
  return ''
}

export interface Rule {
  label: string
  met: boolean
}

/** The rules of a new password, each with whether what he typed meets it. No sign or digit is asked for: its length protects it. */
export function passwordRules(password: string): Rule[] {
  return [{ label: 'At least ' + PASSWORD_LEAST + ' characters', met: password.length >= PASSWORD_LEAST }]
}

/** What is wrong with a new password, or nothing. */
export function passwordProblem(password: string): string {
  if (!password) return 'Write a password'
  if (password.length > PASSWORD_MOST) return 'The password is too long'
  const unmet = passwordRules(password).find((rule) => !rule.met)
  return unmet ? 'The password needs: ' + unmet.label.toLowerCase() : ''
}
