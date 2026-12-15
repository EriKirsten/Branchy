/**
 * The name of a button waits a moment before it shows, against showing by accident. While one is open the
 * next ones come at once: moving along a row of icons, he reads them without waiting at each. The shared
 * styles read `data-tipwarm` on the page for that; this says when it holds.
 */
const WAIT = 400
const COOL = 300

export function warmTips() {
  const root = document.documentElement
  let warm = 0
  let cool = 0
  const tipOf = (at: EventTarget | null) => (at instanceof Element ? at.closest('[data-tip]') : null)
  document.addEventListener('pointerover', (e) => {
    if (!tipOf(e.target)) return
    window.clearTimeout(cool)
    if (root.dataset.tipwarm !== undefined || warm) return
    warm = window.setTimeout(() => {
      warm = 0
      root.dataset.tipwarm = ''
    }, WAIT)
  })
  document.addEventListener('pointerout', (e) => {
    const from = tipOf(e.target)
    if (!from || tipOf(e.relatedTarget) === from) return
    window.clearTimeout(warm)
    warm = 0
    window.clearTimeout(cool)
    cool = window.setTimeout(() => {
      delete root.dataset.tipwarm
    }, COOL)
  })
}
