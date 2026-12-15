import { describe, expect, it } from 'vitest'
import { type Point, boxOf, fileOf, isLoop, lineOf, nextN, partName, sizeOf, smallOf, tagOf } from './pen'

const ring: Point[] = [[100, 100], [200, 80], [300, 100], [320, 200], [200, 260], [90, 200], [100, 110]]

describe('what he drew with the pen', () => {
  it('is a loop when it has more than three points and is more than 12 wide and high', () => {
    expect(isLoop(ring)).toBe(true)
  })

  it('is nothing after a mere press or a short stroke', () => {
    expect(isLoop([[5, 5]])).toBe(false)
    expect(isLoop([[5, 5], [6, 6], [7, 7]])).toBe(false)
    expect(isLoop([[5, 5], [9, 9], [12, 6], [8, 4], [5, 5]])).toBe(false)
  })

  it('is nothing when it is only a flat line, however long', () => {
    expect(isLoop([[0, 50], [100, 52], [200, 50], [300, 51], [400, 50]])).toBe(false)
  })

  it('has the smallest box around its points', () => {
    expect(boxOf(ring)).toEqual({ x: 90, y: 80, w: 230, h: 180 })
    expect(boxOf([])).toEqual({ x: 0, y: 0, w: 0, h: 0 })
  })

  it('is drawn as one path that starts at the first point and ends at the last', () => {
    const d = lineOf(ring)
    expect(d.startsWith('M100 100Q200 80 250 90')).toBe(true)
    expect(d.endsWith('L100 110')).toBe(true)
    expect(lineOf([[1, 1]])).toBe('')
  })
})

describe('the name of a part', () => {
  it('is its number', () => {
    expect(partName(3)).toBe('Part 3')
    expect(fileOf(3)).toBe('part-3.png')
  })

  it('counts on from the highest that is there, also after one in the middle was taken away', () => {
    expect(nextN([])).toBe(1)
    expect(nextN([{ n: 1 }, { n: 3 }])).toBe(4)
  })

  it('stands over the loop, at its highest point', () => {
    expect(tagOf(ring)).toEqual([170, 56])
  })
})

describe('the small picture of a part in the message box', () => {
  const things = [{ x: 120, y: 120, w: 100, h: 60 }, { x: 300, y: 240, w: 100, h: 60 }, { x: 600, y: 600, w: 100, h: 60 }]

  it('shows the things inside the loop, cut at its edges, and none that lies outside', () => {
    const small = smallOf(ring, things, 24, 16, 1)
    expect(small.things.map((q) => q.at)).toEqual([0, 1])
    for (const q of small.things) {
      expect(q.x).toBeGreaterThanOrEqual(0)
      expect(q.y).toBeGreaterThanOrEqual(0)
      expect(q.x + q.w).toBeLessThanOrEqual(24)
      expect(q.y + q.h).toBeLessThanOrEqual(16)
    }
  })

  it('fits the line into the picture too', () => {
    const numbers = (smallOf(ring, things, 24, 16, 1).d.match(/-?[0-9.]+/g) ?? []).map(Number)
    expect(numbers.length).toBeGreaterThan(4)
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...numbers)).toBeLessThanOrEqual(24)
  })
})

describe('the picture of a part that goes with the message', () => {
  it('is the loop with an edge around it, drawn twice as fine', () => {
    expect(sizeOf(ring)).toEqual({ w: 262, h: 212, k: 2 })
  })

  it('is never longer than 1600 dots on a side', () => {
    const large = sizeOf([[0, 0], [3000, 0], [3000, 1000], [0, 1000], [0, 10]])
    expect(Math.round(large.w * large.k)).toBe(1600)
    expect(large.h * large.k).toBeLessThan(1600)
  })
})
