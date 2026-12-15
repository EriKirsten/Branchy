/**
 * The strip on top of the window: Branchy has no Windows title bar, so this is where the window is
 * dragged and where Minimize, Full screen and Close are. In a browser it only shows the name.
 */
interface WindowApi {
  minimize: () => void
  fullscreen: () => void
  close: () => void
  drag: () => void
  pull?: () => void
}

const api = (window as unknown as { branchyWindow?: WindowApi }).branchyWindow

/** How far the mouse goes with the button held before a window that covers the screen comes down. */
const PULL = 6

/**
 * A press on the strip moves the window. A window that covers the screen stays on a press (a click
 * or a double click must not shrink it) and comes down once the mouse is dragged away with the
 * button held: the window then goes along with the mouse.
 */
function pressed(from: { x: number; y: number }) {
  api?.drag()
  const move = (e: MouseEvent) => {
    if ((e.buttons & 1) === 0) return done()
    if (Math.abs(e.clientX - from.x) < PULL && Math.abs(e.clientY - from.y) < PULL) return
    done()
    api?.pull?.()
  }
  const done = () => {
    window.removeEventListener('mousemove', move)
    window.removeEventListener('mouseup', done)
  }
  window.addEventListener('mousemove', move)
  window.addEventListener('mouseup', done)
}

export function WindowBar({ label, children }: { label: string; children?: React.ReactNode }) {
  return (
    <div
      className="b-bar"
      onMouseDown={(e) => {
        if (e.button === 0 && (e.target as HTMLElement).closest('button') === null) pressed({ x: e.clientX, y: e.clientY })
      }}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest('button') === null) api?.fullscreen()
      }}
    >
      <span className="b-bar-name">{label}</span>
      <span className="b-bar-mid">{children}</span>
      {api && (
        <span className="b-bar-buttons">
          <button aria-label="Minimize" onClick={() => api.minimize()}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.5 6h7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          </button>
          <button aria-label="Full screen" onClick={() => api.fullscreen()}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <rect x="2.5" y="2.5" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </button>
          <button aria-label="Close" className="b-bar-close" onClick={() => api.close()}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          </button>
        </span>
      )}
    </div>
  )
}
