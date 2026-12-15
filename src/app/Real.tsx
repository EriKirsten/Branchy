/**
 * The real program: the screens of the design canvas with his own data behind them. Each screen is
 * the canvas's picture; its logic comes from `src/real`. What the canvas draws and the program
 * cannot do yet is shown as a plain "Not built yet".
 */
import { createElement, useEffect, useState, useSyncExternalStore, type Component } from 'react'
import { applyLook } from '../dc/looks'
import { hasReal, piece, registerReal, setLinkHandler, setReal } from '../dc/runtime'
import { defs } from '../dc/screens'
import { startsWith } from '../real/Home.dc'
import realBoard from '../real/Board.dc'
import realGroup from '../real/Group.dc'
import realChanges from '../real/Changes.dc'
import realGroups from '../real/Groups.dc'
import realHome from '../real/Home.dc'
import realMarket from '../real/Market.dc'
import realModels from '../real/Models.dc'
import realPerson from '../real/Person.dc'
import realRail from '../real/Rail.dc'
import realSettings from '../real/Settings.dc'
import realTerm from '../real/Term.dc'
import realTerms from '../real/Terms.dc'
import realViewer from '../real/Viewer.dc'
import realWork from '../real/Work.dc'
import { startCalls } from '../real/calling'
import { hub } from '../real/hub'
import { startHub } from '../real/hubClient'
import { placePressed, pressed } from '../real/keys'
import { followReal, go, nav, say } from '../real/nav'
import { actions, node, onPullFailed, startNode, type Conversation } from '../real/node'
import { outsideUrl, sizeWord } from '../real/files'
import { studioFor } from '../real/studios'
import { groupOf, hrefOf, startTasks } from '../real/tasks'
import { startTheirs } from '../real/theirs'
import { startUpdates } from '../real/updating'
import { askNotices, tell } from '../real/tell'
import { Accounts } from './Accounts'

/** A file he opened with Branchy from Windows ("Open with"), as the window tells it. */
interface OpenedFile {
  path: string
  name: string
  folder: string
  size: number
}
const inWindow = (window as unknown as { branchyWindow?: { takesFiles?: () => void } }).branchyWindow

type Logic = Parameters<typeof registerReal>[1]
const REAL: Record<string, unknown> = {
  T3Rail: realRail, T3Models: realModels, T3Terms: realTerms, T3Home: realHome, T3Settings: realSettings,
  T3Term: realTerm, T3Viewer: realViewer, T3Changes: realChanges, T3Market: realMarket, T3Person: realPerson, T3Groups: realGroups, T3Group: realGroup, T3Work: realWork, T3Board: realBoard,
}
for (const [name, logic] of Object.entries(REAL)) if (defs[name] && logic) registerReal(defs[name], logic as Logic)

const SIZES: Record<string, number> = { Small: 0.92, Normal: 1, Large: 1.1 }
const PLACES = ['home', 'groups', 'terminal', 'studio', 'market']
const NAMES: Record<string, string> = { groups: 'Groups', studio: 'Studio', market: 'Market', person: 'People', conversation: 'Conversations' }

function useStore<T>(store: { subscribe: (fn: () => void) => () => void; getState: () => T }): T {
  return useSyncExternalStore(store.subscribe, store.getState)
}

/** A place the canvas draws and the program does not have yet, or one that has nothing to show yet: the left side, and one plain line. */
function NotBuilt({ what, line = 'Not built yet.' }: { what: string; line?: string }) {
  const rail = piece('T3Rail')
  return (
    <div style={{ position: 'relative', display: 'flex', height: 'var(--b-h)', overflow: 'hidden', background: 'var(--b-ground)', color: 'var(--b-t2)', font: '13px/1.5 var(--b-font)' }}>
      {rail && createElement(rail as unknown as typeof Component, {} as never)}
      <main style={{ flex: '1 1 0', minWidth: 0, display: 'flex', margin: '8px 8px 8px 0', border: '1px solid var(--b-hair)', borderRadius: 10, background: 'var(--b-panel)' }}>
        <div className="b-empty" style={{ flex: 1 }}>
          <strong>{what}</strong>{line}
        </div>
      </main>
    </div>
  )
}

async function newConversation() {
  const first = startsWith()
  if (!first.model) {
    say('No model yet. Add a subscription in Market, Models')
    return
  }
  const made = await actions.create({ model: first.model, account: first.account, effort: first.effort, mode: first.mode })
  go('conversation', made.id)
}

/** What a conversation needed a moment ago, so a change can be told once. */
const told = new Map<string, string>()
function tellChanges(list: Conversation[]) {
  const route = nav.getState().route
  for (const c of list) {
    const before = told.get(c.id)
    told.set(c.id, c.state)
    if (before === undefined || before === c.state) continue
    const looking = (route.place === 'conversation' && route.id === c.id) || (route.place === 'task' && route.id === c.groupTask && route.open === c.group)
    if (c.state === 'approve' || c.state === 'asks') tell('need', c.title, c.last || 'It needs you', looking)
    else if (c.state === 'replied') tell('reply', c.title, c.last || 'It replied', looking)
  }
}

export function Real() {
  const n = useStore(node)
  const route = useStore(nav).route
  const notice = useStore(nav).notice
  const h = useStore(hub)
  const [opened, setOpened] = useState<OpenedFile | null>(null)

  useEffect(() => {
    const onOpen = (e: Event) => {
      const file = (e as CustomEvent<OpenedFile>).detail
      if (file && typeof file.path === 'string' && typeof file.name === 'string') setOpened(file)
    }
    window.addEventListener('branchy-open', onOpen)
    // Only now can a file be shown; one he started Branchy with has waited for this.
    inWindow?.takesFiles?.()
    // Inside the window nothing asks him: the window allows its own page to show notices, and Settings switch them.
    if (inWindow) askNotices()
    return () => window.removeEventListener('branchy-open', onOpen)
  }, [])

  useEffect(() => {
    setReal(true)
    setLinkHandler(followReal)
    startNode()
    // Before the hub is asked anything: what it says of a call has somebody to hear it.
    startCalls()
    startHub()
    onPullFailed((name, why) => say(name + ': ' + why))
    const stop = node.subscribe((state) => tellChanges(state.conversations))
    // His agents on tasks of groups: the hub is told where each stands.
    const stopTasks = startTasks()
    // The agents of the other people on a task are read, and his own are read by them: the hub passes it on and keeps none of it.
    const stopTheirs = startTheirs()
    // A new version: the window says where it stands, and the hub he is signed in to elsewhere is asked for one.
    const stopUpdates = startUpdates()
    return () => {
      stop()
      stopTasks()
      stopTheirs()
      stopUpdates()
      setReal(false)
      setLinkHandler(() => {})
    }
  }, [])

  // The Studio place shows the studio of the conversation it names; without one, the studio that changed last. It
  // stays that one while he is there, also when another studio changes meanwhile.
  const studio = route.place === 'studio' ? studioFor(route.id, n.studios.filter((s) => n.conversations.some((c) => c.id === s.conversation))) : undefined
  const pinned = studio ? studio.conversation : ''
  useEffect(() => {
    const now = nav.getState().route
    if (pinned && now.place === 'studio' && now.id !== pinned) nav.setState({ route: { ...now, id: pinned } })
  }, [pinned, route])

  const look = typeof n.settings.look === 'string' ? n.settings.look : ''
  useEffect(() => {
    if (look) applyLook(look)
  }, [look])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // While Settings waits for the new keys of one of these, the keys go there.
      const at = document.activeElement
      if (at instanceof HTMLElement && at.classList.contains('st-key') && at.getAttribute('aria-pressed') === 'true') return
      if (pressed(e, 'k_new')) {
        e.preventDefault()
        void newConversation()
      } else if (pressed(e, 'k_fold')) {
        e.preventDefault()
        void actions.settings({ fold: node.getState().settings.fold !== true })
      } else if (pressed(e, 'k_switch')) {
        e.preventDefault()
        const list = node.getState().conversations
        if (!list.length) return
        const now = nav.getState().route
        const at = now.place === 'conversation' ? list.findIndex((c) => c.id === now.id) : now.place === 'task' ? list.findIndex((c) => c.groupTask === now.id && c.group === now.open) : -1
        followReal(hrefOf(list[(at + 1) % list.length]))
      } else {
        const place = placePressed(e)
        if (place >= 0) {
          e.preventDefault()
          go(PLACES[place])
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!n.ready) return <div className="b-empty">{n.lost ? <><strong>Branchy's service does not answer</strong>Trying again…</> : 'Starting…'}</div>
  // Without the hub his agents still work; only the people are away. In no account, he is on the start screen.
  if (h.state === 'unknown') return <div className="b-empty">Starting…</div>
  if (h.state === 'signedOut') return <Accounts />

  const zoom = SIZES[String(n.settings.size)] ?? 1
  const screens: Record<string, [string, Record<string, unknown>]> = {
    home: ['T3Home', {}],
    terminal: ['T3Terms', { open: route.open }],
    conversation: ['T3Term', { conv: route.id }],
    market: ['T3Market', { start: route.open }],
    settings: ['T3Settings', { start: route.open }],
    person: ['T3Person', { chat: route.id, open: route.open }],
    groups: ['T3Groups', {}],
    group: ['T3Group', { group: route.id, start: route.open }],
    task: ['T3Work', { task: route.id, group: route.open }],
    studio: ['T3Board', { conv: pinned, level: route.open }],
  }
  // A conversation that is his work on a task of a group is shown as that task.
  const onA = route.place === 'conversation' ? n.conversations.find((c) => c.id === route.id && !!groupOf(c)) : undefined
  // A task that is gone (deleted, or he left its group) leaves him on the group, or on the groups.
  const tasksOf = route.place === 'task' ? h.tasks[route.open] : undefined
  const noGroup = route.place === 'task' && !h.groups.some((g) => g.id === route.open)
  const noTask = route.place === 'task' && !noGroup && !!tasksOf && !tasksOf.some((t) => t.id === route.id)
  const found: [string, Record<string, unknown>] | undefined = onA ? ['T3Work', { task: onA.groupTask, group: onA.group, agent: onA.id }] : noGroup ? ['T3Groups', {}] : noTask ? ['T3Group', { group: route.open, start: '' }] : screens[route.place]
  // A screen without his own data behind it is not shown with made-up data: it says it is not built.
  const made = found && hasReal(found[0]) ? piece(found[0]) : undefined
  // He has no studio yet: one is made in a conversation, with the button "Studio".
  const noStudio = route.place === 'studio' && !studio
  // A conversation that was deleted while he looked at it leaves him on the Terminal page.
  const gone = route.place === 'conversation' && !n.conversations.some((c) => c.id === route.id)
  return (
    <div style={{ zoom, height: '100%', ['--b-h' as string]: `calc((100vh - var(--b-bar)) / ${zoom})` }}>
      {gone ? (
        createElement(piece('T3Terms') as unknown as typeof Component, { key: 'gone' } as never)
      ) : noStudio ? (
        <NotBuilt what="Studio" line="No studio yet." />
      ) : made && found ? (
        createElement(made as unknown as typeof Component, { key: route.place + ':' + (route.place === 'studio' ? pinned : route.id) + ':' + route.visit, ...found[1] } as never)
      ) : (
        <NotBuilt what={NAMES[route.place] ?? 'This place'} />
      )}
      {opened &&
        createElement(piece('T3Viewer') as unknown as typeof Component, {
          key: 'opened:' + opened.path,
          file: opened.name,
          size: sizeWord(opened.size),
          from: opened.folder,
          src: outsideUrl(opened.path),
          where: 'win:' + opened.path,
          onClose: () => setOpened(null),
        } as never)}
      {n.lost && <div className="b-notice">Branchy's service does not answer. Trying again…</div>}
      {notice && !n.lost && <div className="b-notice" role="status">{notice}</div>}
    </div>
  )
}
