import { describe, expect, it } from 'vitest'
import { usedSaid, usedWords, windowName } from './meter'

const five = { minutes: 300, used: 14, resetsAt: 2 }
const week = { minutes: 10080, used: 47, resetsAt: 9 }

describe('how full a subscription is, in words', () => {
  it('gives each window its number, the shorter window first, and names each for a reader of the screen', () => {
    expect(usedWords(47, [week, five])).toBe('14% · 47%')
    expect(usedSaid(47, [week, five])).toBe('14 percent of 5 hours used, 47 percent of 7 days used')
  })

  it('shows a window that has ended as empty beside the one that stands', () => {
    expect(usedWords(86, [{ minutes: 300, used: 0, resetsAt: 0 }, { minutes: 10080, used: 86, resetsAt: 9 }])).toBe('0% · 86%')
  })

  it('is the one number when the node knows no windows, or only one', () => {
    expect(usedWords(31)).toBe('31%')
    expect(usedWords(31, [])).toBe('31%')
    expect(usedWords(31, [week])).toBe('31%')
    expect(usedSaid(31)).toBe('31 percent used')
  })

  it('is nothing when the tool has not said', () => {
    expect(usedWords(-1, [five, week])).toBe('')
    expect(usedSaid(-1)).toBe('')
  })

  it('reads a length out in hours or days where it is a whole number of them', () => {
    expect([windowName(300), windowName(10080), windowName(1440), windowName(60), windowName(90)]).toEqual(['5 hours', '7 days', '1 day', '1 hour', '90 minutes'])
  })
})
