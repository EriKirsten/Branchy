import { describe, expect, it } from 'vitest'
import type { Studio } from './node'
import { aimOf, cameOn, chipName, crumbsOf, fitted, folderAt, stemOf, freePlace, holdsWord, kindWord, levelOf, lyingOn, noteName, notesOn, relOf, sentText, studioFor, thingsWord, tileOf, wayOf } from './studios'

const thing = (path: string, lies = true, off = false, more: { in?: string; folder?: boolean } = {}) => ({ path, x: 40, y: 96, lies, at: 1, off, ...more })
const note = (id: string, text: string, at = '') => ({ id, text, x: 400, y: 320, w: 170, h: 76, at: 1, in: at })
const studio = (conversation: string, changedAt: number, things = [thing('a.png')], notes = [] as ReturnType<typeof note>[]): Studio => ({ conversation, at: 1, changedAt, things, notes })

describe('which studio the Studio place shows', () => {
  const list = [studio('one', 10), studio('two', 30), studio('three', 20)]

  it('is the one of the conversation that was asked for', () => {
    expect(studioFor('three', list)?.conversation).toBe('three')
  })

  it('is the one that changed last when none was asked for, or the one asked for has none', () => {
    expect(studioFor('', list)?.conversation).toBe('two')
    expect(studioFor('gone', list)?.conversation).toBe('two')
  })

  it('is none when he has no studio', () => {
    expect(studioFor('', [])).toBeUndefined()
    expect(studioFor('one', [])).toBeUndefined()
  })
})

describe('what lies on a studio', () => {
  it('is every thing whose file is there', () => {
    expect(lyingOn(studio('one', 1, [thing('a.png'), thing('gone.png', false), thing('b.pdf')])).map((t) => t.path)).toEqual(['a.png', 'b.pdf'])
  })

  it('is not what he took off', () => {
    expect(lyingOn(studio('one', 1, [thing('a.png'), thing('off.png', true, true), thing('b.pdf')])).map((t) => t.path)).toEqual(['a.png', 'b.pdf'])
  })

  it('is, on one level, what lies in that folder: a thing kept before levels were built lies at the top', () => {
    const one = studio('one', 1, [thing('a.png'), thing('out', true, false, { in: '', folder: true }), thing('out/b.png', true, false, { in: 'out' }), thing('out/deep/c.png', true, false, { in: 'out/deep' }), thing('out/gone.png', false, false, { in: 'out' })])
    expect(lyingOn(one, '').map((t) => t.path)).toEqual(['a.png', 'out'])
    expect(lyingOn(one, 'out').map((t) => t.path)).toEqual(['out/b.png'])
    expect(lyingOn(one, 'nothere')).toEqual([])
    expect(lyingOn(one).length).toBe(4)
  })

  it('has his notes on the level he wrote them in', () => {
    const one = studio('one', 1, [thing('a.png')], [note('n1', 'Under the form.'), note('n2', 'In out', 'out')])
    expect(notesOn(one).map((k) => k.id)).toEqual(['n1', 'n2'])
    expect(notesOn(one, '').map((k) => k.id)).toEqual(['n1'])
    expect(notesOn(one, 'out').map((k) => k.id)).toEqual(['n2'])
    // a studio kept before notes were built has none
    expect(notesOn({ conversation: 'old', at: 1, changedAt: 1, things: [thing('a.png')] } as unknown as Studio)).toEqual([])
  })

  it('is counted in words', () => {
    expect([thingsWord(0), thingsWord(1), thingsWord(3)]).toEqual(['0 things', '1 thing', '3 things'])
    expect([holdsWord(0), holdsWord(1), holdsWord(120), holdsWord(999)]).toEqual(['Empty', '1 thing', '120 things', '999+ things'])
  })
})

describe('the levels of a studio', () => {
  it('names the folders that lead to a level', () => {
    expect(crumbsOf('')).toEqual([])
    expect(crumbsOf('penitent/renders/clip_Idle')).toEqual([{ name: 'penitent', level: 'penitent' }, { name: 'renders', level: 'penitent/renders' }, { name: 'clip_Idle', level: 'penitent/renders/clip_Idle' }])
  })

  it('reads a path from the conversation\'s folder, however the record names it', () => {
    expect(relOf('~/Branchy/ab12', 'penitent/run.mp4')).toBe('penitent/run.mp4')
    expect(relOf('~/Branchy/ab12', './run.mp4')).toBe('run.mp4')
    expect(relOf('~/Branchy/ab12', '/home/he/Branchy/ab12/penitent/run.mp4')).toBe('penitent/run.mp4')
    expect(relOf('/srv/shop/', '/srv/shop/out/a.png')).toBe('out/a.png')
    expect(relOf('~/Branchy/ab12', '/home/he/Branchy/other/run.mp4')).toBeNull()
    expect(relOf('~/Branchy/ab12', '/mnt/c/x/home/he/Branchy/ab12/run.mp4')).toBeNull()
    expect(relOf('/srv/shop', '/srv/shopping/a.png')).toBeNull()
    expect(relOf('', '/home/he/a.png')).toBeNull()
    expect([levelOf('run.mp4'), levelOf('penitent/video/run.mp4')]).toEqual(['', 'penitent/video'])
  })

  it('lays a file that is being made where the node will lay it: the first free place of rows of three', () => {
    expect(freePlace([], [])).toEqual([40, 96])
    expect(freePlace([{ x: 40, y: 96 }, { x: 292, y: 96 }], [])).toEqual([544, 96])
    expect(freePlace([40, 292, 544].map((x) => ({ x, y: 96 })), [])).toEqual([40, 320])
    expect(freePlace([{ x: 40, y: 96 }], [{ x: 300, y: 100, w: 170, h: 96 }])).toEqual([544, 96])
  })
})

describe('where the agent\'s pointer stands', () => {
  const folder = '~/Branchy/ab12'
  const things = [
    thing('.branchy/files/brief.pdf', true, false, { in: '' }), thing('penitent', true, false, { in: '', folder: true }),
    thing('/home/he/Branchy/ab12/penitent/README.md', true, false, { in: 'penitent' }), thing('penitent/video', true, false, { in: 'penitent', folder: true }),
  ]

  it('is on the file its step reads or changes, when he looks at that file\'s level', () => {
    expect(aimOf({ face: 'read', file: 'penitent/README.md' }, folder, 'penitent', things)).toEqual({ at: 'thing', path: '/home/he/Branchy/ab12/penitent/README.md', writes: false })
    expect(aimOf({ face: 'write', file: '/home/he/Branchy/ab12/penitent/README.md' }, folder, 'penitent', things)).toEqual({ at: 'thing', path: '/home/he/Branchy/ab12/penitent/README.md', writes: true })
    expect(aimOf({ face: 'read', file: '.branchy/files/brief.pdf' }, folder, '', things).at).toBe('thing')
  })

  it('is at the place of a file it is making that is not there yet', () => {
    expect(aimOf({ face: 'write', file: 'penitent/new.py' }, folder, 'penitent', things)).toEqual({ at: 'new', path: 'penitent/new.py', writes: true })
    expect(aimOf({ face: 'read', file: 'penitent/new.py' }, folder, 'penitent', things).at).toBe('')
  })

  it('is on the folder that leads to its file, when he looks from above', () => {
    expect(aimOf({ face: 'write', file: 'penitent/video/run.mp4' }, folder, '', things)).toEqual({ at: 'folder', path: 'penitent', writes: true })
    expect(aimOf({ face: 'write', file: 'penitent/video/run.mp4' }, folder, 'penitent', things)).toEqual({ at: 'folder', path: 'penitent/video', writes: true })
    expect(aimOf({ face: 'write', file: 'other/x.py' }, folder, '', things).at).toBe('')
  })

  it('is nowhere when its step has no file, or the file lies above or beside what he looks at', () => {
    expect(aimOf(null, folder, '', things).at).toBe('')
    expect(aimOf({ face: 'run', file: '' }, folder, '', things).at).toBe('')
    expect(aimOf({ face: 'write', file: 'top.md' }, folder, 'penitent', things).at).toBe('')
    expect(aimOf({ face: 'write', file: 'penitent2/x.md' }, folder, 'penitent', things).at).toBe('')
    expect(aimOf({ face: 'write', file: '/etc/hosts' }, folder, '', things).at).toBe('')
  })
})

describe('how a thing is drawn', () => {
  it('goes by the kind of file', () => {
    expect(['out/Shot.PNG', 'turn.gif', 'scope.pdf', 'product.blend', 'notes.md', 'prices.csv', 'clip.mp4', 'voice.wav', 'all.zip'].map((p) => tileOf(p))).toEqual(['picture', 'picture', 'pdf', 'cube', 'text', 'text', 'film', 'sound', 'plain'])
    // a folder is a folder, whatever its name ends with
    expect([tileOf('renders', true), tileOf('shots.png', true)]).toEqual(['folder', 'folder'])
  })
  it('a sound is a sound whatever its kind of file', () => {
    expect(['a.mp3', 'b.WAV', 'c.ogg', 'd.m4a', 'e.flac'].map((p) => tileOf(p))).toEqual(['sound', 'sound', 'sound', 'sound', 'sound'])
  })
})

describe('a thing he drags onto a folder', () => {
  const folders = [{ id: 'f:a', x: 0, y: 0, w: 100, h: 80 }, { id: 'f:b', x: 50, y: 40, w: 100, h: 80 }, { id: 'f:c', x: 400, y: 0, w: 100, h: 80 }]
  it('goes to the folder under his pointer, the one on top where two lie over each other', () => {
    expect(folderAt(folders, [10, 10], [])).toBe('f:a')
    expect(folderAt(folders, [60, 50], [])).toBe('f:b')
    expect(folderAt(folders, [450, 80], [])).toBe('f:c')
  })
  it('to none where no folder lies, and never to one he holds', () => {
    expect(folderAt(folders, [300, 300], [])).toBe('')
    expect(folderAt(folders, [60, 50], ['f:b'])).toBe('f:a')
    expect(folderAt(folders, [10, 10], ['f:a'])).toBe('')
  })
})

describe('a thing that came while the agent works', () => {
  it('is the last one that was not there before and that he did not put there himself', () => {
    expect(cameOn(['f:a'], ['f:a', 'f:b', 'f:c'], [])).toBe('f:c')
    expect(cameOn(['f:a'], ['f:a', 'f:b', 'f:c'], ['f:c'])).toBe('f:b')
    expect(cameOn(['f:a'], ['f:a'], [])).toBe('')
    expect(cameOn(['f:a', 'f:b'], ['f:a'], [])).toBe('')
  })
  it('is none on a level that was not seen before: what lies there is not new', () => {
    expect(cameOn(null, ['f:a', 'f:b'], [])).toBe('')
  })
})

describe('what a picked thing is called', () => {
  it('a folder says that it is one', () => {
    expect([chipName('penitent', true), chipName('walk.mp4', false)]).toEqual(['penitent folder', 'walk.mp4'])
  })
  it('the name before the ending is what is marked for another name', () => {
    expect([stemOf('walk.mp4'), stemOf('renders'), stemOf('a.b.png'), stemOf('.env')]).toEqual([4, 7, 3, 4])
  })

  it('names a note by how it begins', () => {
    expect(noteName('On a narrow window the summary goes under the form.')).toBe('On a narrow window the summa')
    expect(noteName('  Two\nlines  ')).toBe('Two lines')
    expect(noteName('  \n ')).toBe('Note')
  })

  it('says in two words what a file is, for the head of its menu', () => {
    expect(['out/Shot.PNG', 'scope.pdf', 'product.blend', 'chair.glb', 'notes.md', 'prices.csv', 'main.ts', 'README', 'clip.mp4', 'voice.mp3', 'all.zip'].map(kindWord))
      .toEqual(['PNG picture', 'PDF document', 'Blender file', '3D file', 'Markdown text', 'Table', 'Text', 'Text', 'MP4 video', 'MP3 sound', 'ZIP file'])
  })

  it('opens a .blend and a .glb in Blender, a .pdf in the PDF reader, anything else in the viewer', () => {
    expect(['a/product.blend', 'chair.GLB', 'scope.pdf', 'shot.png', 'notes.md', 'chair.fbx', 'clip.mp4', 'all.zip'].map(wayOf))
      .toEqual(['Open in Blender', 'Open in Blender', 'Open in the PDF reader', 'Open', 'Open', 'Open', 'Open', 'Open'])
  })

  it('sends a picked note as its text, before what he wrote, and adds no word', () => {
    expect(sentText(['Under the form.', ' On a phone too. '], ' Make it so. ')).toBe('Under the form.\n\nOn a phone too.\n\nMake it so.')
    expect(sentText([], 'Only this')).toBe('Only this')
    expect(sentText(['', 'Only the note'], '')).toBe('Only the note')
  })

  it('shows a picture whole: made smaller until it fits, never larger than it is', () => {
    expect(fitted(1600, 900)).toEqual([200, 113])
    expect(fitted(390, 844)).toEqual([88, 190])
    expect(fitted(120, 80)).toEqual([120, 80])
    expect(fitted(16, 16)).toEqual([48, 48])
    expect(fitted(0, 0)).toEqual([200, 136])
  })
})
