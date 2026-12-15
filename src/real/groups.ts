/**
 * What the screens that show groups share: how a group's sign is drawn, the roles and what each may
 * do, and the makers of models a group can allow. The signs and the makers are the canvas's own
 * lists (T3Group); the hub knows them by the same ids.
 */
import type { Group } from './hub'
import { hubActions } from './hubClient'

export const SIGNS = ['a', 'b', 'c', 'd', 'bag', 'code', 'pen', 'chart']

const SIGN_D: Record<string, string> = {
  bag: 'M6 8h12l-1 12H7zM9 8V6.5a3 3 0 016 0V8',
  code: 'M9 8l-4 4 4 4M15 8l4 4-4 4',
  pen: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  chart: 'M5 19v-7M12 19V5M19 19v-10',
}

export const SIGN_NAMES: Record<string, string> = { a: 'The letter', b: 'The letter, light', c: 'Two letters', d: 'The letter, outlined', bag: 'A bag', code: 'Code', pen: 'A pen', chart: 'A chart' }

/** The first letter of the last word: "Client product A" is A. */
export const autoMark = (name: string) => (name.trim().split(' ').pop()?.[0] || '?').toUpperCase()

export const twoMark = (name: string) => {
  const words = name.trim().split(' ').filter(Boolean)
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : name.trim().slice(0, 2) || '?').toUpperCase()
}

/** A mark of two letters is written smaller than one of one. */
export const sized = (mark: string, one: string, two: string) => (mark.length > 1 ? two : one)

// This file is not a screen's logic, so the build does not turn $names into the tokens of an appearance (src/dc/looks.ts) here:
// the tokens are named as they are.
const T1 = 'var(--b-t1)'
const GROUND = 'var(--b-ground)'
const STRONG = 'var(--b-strong)'
const FRAME = 'var(--b-frame)'

/** What fills a tile with a picture read from an address. */
export const filled = (url: string) => 'center / cover no-repeat url("' + url + '")'

/** A group's own picture as what fills its tile. Nothing while it is shown by a sign, or has no picture. */
export const pictureOfGroup = (group: { id: string; sign: string; picture?: number }) =>
  group.sign === 'pic' && group.picture ? filled(hubActions.groupPictureUrl(group.id, group.picture)) : ''

/**
 * How a sign is drawn: letters or a line drawing, and its colours on a given ground. A group shown by
 * its own picture has that picture as its ground and nothing drawn on it.
 */
export function lookOf(sign: string, name: string, ground: string, picture = '') {
  if (sign === 'pic' && picture) return { mark: '', d: '', hasD: false, bg: picture, fg: T1, line: FRAME }
  const d = SIGN_D[sign] || ''
  return {
    mark: d ? '' : sign === 'c' ? twoMark(name) : autoMark(name),
    d,
    hasD: !!d,
    bg: sign === 'b' ? T1 : sign === 'd' ? 'transparent' : ground,
    fg: sign === 'b' ? GROUND : T1,
    line: sign === 'b' ? T1 : sign === 'd' ? STRONG : FRAME,
  }
}

/** Where only letters fit (the left side, the list of groups, a card), a group is shown by its letters. */
export const lettersOf = (group: { sign: string; name: string }) => (group.sign === 'c' ? twoMark(group.name) : autoMark(group.name))

/** A group's small tile: its own picture, else its letters on the ground of the place. */
export const tileOf = (group: { id: string; sign: string; name: string; picture?: number }, ground: string) => {
  const picture = pictureOfGroup(group)
  return { mark: picture ? '' : lettersOf(group), tile: picture || ground }
}

export const ROLE_NOTES: [string, string][] = [
  ['Owner', 'Made the group. Cannot be changed.'],
  ['Admin', 'Runs the group: people, tasks, set-up'],
  ['Manager', 'Makes tasks and puts people on them'],
  ['Contributor', 'Works here with their own agents'],
  ['Viewer', 'Only looks. A client.'],
]

/** Agents one person has on one task: the hub's limit (`Tasks.cs`, `AgentsMost`). */
export const AGENTS_MOST = 9

/** The roles somebody can be invited with: every role but the owner's. */
export const GIVEN_ROLES = ROLE_NOTES.filter((r) => r[0] !== 'Owner')

/** A group's code as it is read and typed: two halves of four. */
export const codeWord = (code: string) => (code.length === 8 ? code.slice(0, 4) + '-' + code.slice(4) : code)

/** The owner and the admins run a group: its people and its set-up. */
export const runs = (role: string) => role === 'Owner' || role === 'Admin'

/** The makers of models a group can allow: id, name, their models, a word where there is no model to show. */
export const MAKERS: [string, string, string[], string][] = [
  ['anthropic', 'Anthropic', ['Fable 5.2', 'Opus 5.5', 'Sonnet 5.5', 'Haiku 5.5'], ''],
  ['openai', 'OpenAI', ['Sol 6.1', 'Terra 6.1'], ''],
  ['google', 'Google', ['Gemini 3.1 Pro', 'Gemini 3.5 Flash'], ''],
  ['xai', 'xAI', ['Grok'], ''],
  ['deepseek', 'DeepSeek', ['DeepSeek V4'], ''],
  ['mistral', 'Mistral', ['Mistral'], ''],
  ['alibaba', 'Alibaba', ['Qwen 3 Coder'], ''],
  ['meta', 'Meta', ['Llama'], 'runs on a computer'],
  ['moonshot', 'Moonshot', [], 'Kimi'],
  ['zhipu', 'Zhipu', [], 'GLM'],
  ['minimax', 'MiniMax', [], 'MiniMax'],
]

/** His groups in the order they are listed: by name, so a line does not jump when somebody writes. */
export const sorted = (groups: Group[]) => [...groups].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id))

export const peopleWord = (n: number) => n + (n === 1 ? ' person' : ' people')
