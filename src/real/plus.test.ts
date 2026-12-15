import { describe, expect, it } from 'vitest'
import { folderFiles } from './files'
import { plusRows } from './plus'

const none = () => {}
const does = { files: none, folder: none, connect: none, skills: none, model: none, mode: none }
const now = { model: 'Example agent', effort: 'High', mode: 'Manual' }

describe('the menu of the plus beside a message box', () => {
  it('has its rows in one order, a line over each new part, and says what is chosen now', () => {
    const rows = plusRows(does, now)
    expect(rows.map((r) => r.name)).toEqual(['Add files…', 'Add a folder…', 'Connect a conversation', 'Skills and commands', 'Model', 'What it may do'])
    expect(rows.map((r) => r.rule)).toEqual([false, false, true, false, true, false])
    expect(rows.map((r) => r.more)).toEqual([false, false, true, true, true, true])
    expect(rows.map((r) => r.now)).toEqual(['', '', '', '', 'Example agent High', 'Manual'])
  })

  it('leaves the row out on a screen that cannot connect a conversation, and the line moves to the next', () => {
    const rows = plusRows({ ...does, connect: undefined }, { ...now, effort: '' }, 'Skills')
    expect(rows.map((r) => r.name)).toEqual(['Add files…', 'Add a folder…', 'Skills', 'Model', 'What it may do'])
    expect(rows.map((r) => r.rule)).toEqual([false, false, true, true, false])
    expect(rows[3].now).toBe('Example agent')
  })

  it('runs what the screen gave it', () => {
    const ran: string[] = []
    const rows = plusRows({ files: () => ran.push('files'), folder: () => ran.push('folder'), skills: () => ran.push('skills'), model: () => ran.push('model'), mode: () => ran.push('mode') }, now)
    rows.forEach((r) => r.run())
    expect(ran).toEqual(['files', 'folder', 'skills', 'model', 'mode'])
  })
})

describe('the files of a folder he gives', () => {
  const file = (path: string) => ({ name: path.split('/').pop() ?? '', webkitRelativePath: path }) as File

  it('are the ones in it and below, without what is hidden and without the folders tools fill', () => {
    const got = folderFiles(['refs/a.png', 'refs/poses/b.png', 'refs/.git/config', 'refs/.DS_Store', 'refs/node_modules/x/index.js', 'refs/__pycache__/a.pyc'].map(file))
    expect(got.files.map((f) => f.webkitRelativePath)).toEqual(['refs/a.png', 'refs/poses/b.png'])
    expect(got.left).toBe(0)
  })

  it('takes a folder whose own name begins with a dot, since he chose it', () => {
    expect(folderFiles(['.refs/a.png'].map(file)).files).toHaveLength(1)
  })

  it('gives so many at once and says how many it left', () => {
    const got = folderFiles(Array.from({ length: 130 }, (_, i) => file('refs/' + i + '.png')))
    expect([got.files.length, got.left]).toEqual([100, 30])
  })
})
