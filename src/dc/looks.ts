/**
 * The appearances. Each is the same set of values under other colours; every screen is written
 * with their names, so choosing one changes the whole program at once.
 * The values are the ones shown on the design canvas (board 1c).
 */
export interface Look {
  id: string
  name: string
  light: boolean
  values: Record<string, string>
}

const KEYS = ['ground', 'panel', 'lift', 'raised', 'pick', 'hair', 'frame', 'strong', 't1', 't2', 't3', 't4', 'rtint', 'redtext', 'red', 'green', 'face'] as const

const make = (id: string, name: string, light: boolean, row: string[], more: Record<string, string>): Look => {
  const values: Record<string, string> = {}
  KEYS.forEach((key, i) => (values[key] = row[i]))
  return { id, name, light, values: { ...values, ...more } }
}

const dark = (green: string) => ({ amber: '#e0a83a', gtint: green + '22', tip: '#26272c', facemid: '#6c6e75', unlit: '#45474e', mainhover: '#ffffff', veil: 'rgba(8,9,10,.88)', shadow: 'rgba(0,0,0,.55)' })
const light = (green: string, tip: string, veil: string) => ({ amber: '#b57f14', gtint: green + '22', tip, facemid: '#8b8d93', unlit: '#b9bbc0', mainhover: '#000000', veil, shadow: 'rgba(0,0,0,.18)' })

export const LOOKS: Look[] = [
  make('ink', 'Ink', false, ['#08090a', '#0f1011', '#131416', '#17181b', '#1d1e22', '#1c1d21', '#2a2c31', '#3b3e45', '#f7f8f8', '#d4d5d9', '#9c9da1', '#85878f', 'rgba(235,87,87,.14)', '#f27f7f', '#eb5757', '#4cc38a', '#e8e9ec'], dark('#4cc38a')),
  make('graphite', 'Graphite', false, ['#1a1b1e', '#212226', '#26272b', '#2a2b30', '#313238', '#2e2f34', '#3d3f45', '#50525a', '#f0f1f2', '#cfd0d4', '#a0a2a8', '#909298', 'rgba(235,87,87,.16)', '#f38b8b', '#eb5757', '#4cc38a', '#e8e9ec'], { ...dark('#4cc38a'), tip: '#383a40' }),
  make('midnight', 'Midnight', false, ['#070a12', '#0c111c', '#101624', '#141b2b', '#1a2236', '#182033', '#263049', '#384566', '#f2f5fb', '#cdd4e3', '#94a0b8', '#7e89a2', 'rgba(235,87,87,.15)', '#f38b8b', '#eb5757', '#4cc38a', '#e6ebf5'], { ...dark('#4cc38a'), tip: '#222b42' }),
  make('moss', 'Moss', false, ['#080b09', '#0e1310', '#121814', '#161d18', '#1c251f', '#1a221d', '#29342c', '#3a493f', '#f3f7f3', '#d0d8d1', '#98a59b', '#808d83', 'rgba(235,87,87,.15)', '#f38b8b', '#eb5757', '#55c890', '#e6ede7'], { ...dark('#55c890'), tip: '#242e27' }),
  make('paper', 'Paper', true, ['#f1f1ef', '#ffffff', '#f6f6f4', '#ffffff', '#ebebe8', '#e6e6e2', '#d6d6d1', '#b4b4ae', '#17181a', '#303236', '#5d6066', '#6b6e75', 'rgba(214,60,60,.10)', '#c23b3b', '#c24040', '#237b52', '#2a2c30'], light('#237b52', '#ffffff', 'rgba(241,241,239,.9)')),
  make('sand', 'Sand', true, ['#efe9df', '#faf6ef', '#f3eee5', '#fffbf4', '#e9e2d6', '#e3dccf', '#d2c9b9', '#afa491', '#221f1a', '#3a362f', '#6a6458', '#867f71', 'rgba(190,70,45,.11)', '#b5432f', '#c4513b', '#3f8f5f', '#332f28'], light('#3f8f5f', '#fffbf4', 'rgba(239,233,223,.9)')),
]

const ALWAYS: Record<string, string> = {
  out: 'cubic-bezier(.23,1,.32,1)',
  font: "'Inter Variable', 'Inter', 'Segoe UI', system-ui, sans-serif",
  serif: "'Cormorant Garamond', Georgia, serif",
  mono: "'IBM Plex Mono', Consolas, monospace",
}

/** Puts one appearance on the page. */
export function applyLook(id: string) {
  const look = LOOKS.find((l) => l.id === id) ?? LOOKS[0]
  const root = document.documentElement
  for (const [key, value] of Object.entries({ ...look.values, ...ALWAYS })) root.style.setProperty('--b-' + key, value)
  root.style.colorScheme = look.light ? 'light' : 'dark'
  root.dataset.look = look.id
  // The window gives its own edge the colour that lies behind everything, so the page does not sit in a darker frame.
  ;(window as unknown as { branchyWindow?: { ground?: (colour: string) => void } }).branchyWindow?.ground?.(look.values.ground)
}
