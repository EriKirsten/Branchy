import { createElement, type Component } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { decode, parseTemplate } from '../../build/dc-plugin'
import { piece } from './runtime'
import { boards, defs } from './screens'

describe('the reader of a template', () => {
  it('reads tags, attributes, text and holes', () => {
    const tree = parseTemplate('<div class="a" data-x=\'1\'>Hi {{name}}<br><sc-if value="{{on}}"><b>yes</b></sc-if></div>')
    expect(tree).toHaveLength(1)
    const div = tree[0] as Exclude<(typeof tree)[0], string>
    expect(div.t).toBe('div')
    expect(div.a).toEqual([['class', 'a'], ['data-x', '1']])
    expect(div.c.map((c) => (typeof c === 'string' ? c : c.t))).toEqual(['Hi {{name}}', 'br', 'sc-if'])
  })

  it('keeps the text between tags as it is written, line breaks too', () => {
    const tree = parseTemplate('<span>0\n1\n2</span>')
    expect((tree[0] as { c: unknown[] }).c).toEqual(['0\n1\n2'])
  })

  it('turns written signs into the signs', () => {
    expect(decode('a &amp; b &#10;&hellip;')).toBe('a & b \n…')
  })
})

describe('what an agent changed, on a screen of its own', () => {
  const draw = (props: Record<string, unknown>) => renderToStaticMarkup(createElement(piece('T3Changes') as unknown as typeof Component, props as never))

  it('shows a small change with every file opened', () => {
    const html = draw({})
    expect(html).toContain('3 files')
    expect(html).not.toContain('Large diff')
    expect(html).not.toContain('{{')
    expect(html.split('aria-expanded="true"').length - 1).toBe(3)
  })

  it('folds the files of a large one, and opens the one he clicked', () => {
    const html = draw({ large: 'true', pick: 'src/checkout/prices.ts' })
    expect(html).toContain('Large diff')
    expect(html.split('aria-expanded="true"').length - 1).toBe(1)
    expect(html).toContain('priceOf(zone, kg)')
    expect(html).not.toContain('Prices include tax')
  })
})

describe('every board of the canvas', () => {
  it('is a screen the app knows', () => {
    expect(Object.keys(defs).length).toBeGreaterThan(15)
    for (const [file, board] of Object.entries(boards)) expect(piece(board.screen), file).toBeTruthy()
  })

  for (const [file, board] of Object.entries(boards)) {
    it('draws ' + file, () => {
      const html = renderToStaticMarkup(createElement(piece(board.screen) as unknown as typeof Component, { start: board.start } as never))
      expect(html.length).toBeGreaterThan(200)
      expect(html).not.toContain('Missing piece')
      expect(html).not.toContain('{{')
    })
  }
})
