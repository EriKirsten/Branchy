/**
 * The whole window. Branchy shows only real things. Branchy Dev can also show the example screens
 * of the design canvas, and says which of the two it is showing.
 */
import { useState } from 'react'
import { Example } from './Example'
import { Real } from './Real'
import { flavor } from './flavor'
import { WindowBar } from './WindowBar'

type Mode = 'example' | 'real'

export function App() {
  const [mode, setMode] = useState<Mode>(() => (flavor.dev && localStorage.getItem('branchy.mode') !== 'real' ? 'example' : 'real'))
  const pick = (next: Mode) => {
    localStorage.setItem('branchy.mode', next)
    setMode(next)
  }
  return (
    <div className="b-app">
      <WindowBar label={flavor.name}>
        {flavor.dev && (
          <>
            <button className="b-switch" aria-pressed={mode === 'example'} onClick={() => pick('example')}>
              Example screens
            </button>
            <button className="b-switch" aria-pressed={mode === 'real'} onClick={() => pick('real')}>
              Real
            </button>
          </>
        )}
      </WindowBar>
      <div className="b-stage">{mode === 'example' ? <Example /> : <Real />}</div>
    </div>
  )
}
