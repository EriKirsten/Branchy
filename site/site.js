// The one thing the pages do by themselves: a "Copy" button copies the text it points at.
for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const from = document.getElementById(button.dataset.copy)
    if (!from) return
    try {
      await navigator.clipboard.writeText(from.textContent.trim())
    } catch {
      // No clipboard (an old browser, or a page opened from a file): select the text, so Ctrl+C takes it.
      const range = document.createRange()
      range.selectNodeContents(from)
      const picked = window.getSelection()
      picked.removeAllRanges()
      picked.addRange(range)
      return
    }
    const said = button.textContent
    button.textContent = button.dataset.done || 'Copied'
    button.classList.add('done')
    setTimeout(() => {
      button.textContent = said
      button.classList.remove('done')
    }, 1600)
  })
}
