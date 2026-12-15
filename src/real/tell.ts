/**
 * Telling him that something happened while he looks elsewhere: a notice of the computer and a
 * short sound, each only when he switched it on in Settings for that kind of thing.
 *   need    an agent needs him (Approve, Asks)
 *   reply   an agent replied
 *   person  a person wrote to him
 *   call    somebody calls him: the sound rings until the call is answered, declined or over
 */
import { node } from './node'

const FIRST: Record<string, boolean> = { n_need: true, s_need: true, n_reply: true, s_reply: true, n_person: true, s_person: true, n_call: true, s_call: true }

/** How long a notice stays on the screen when he does not come back to Branchy. */
const STAYS = 4000

export const tellsOn = (id: string): boolean => {
  const own = (node.getState().settings.notes ?? {}) as Record<string, boolean>
  return own[id] !== undefined ? own[id] : !!FIRST[id]
}

let audio: AudioContext | null = null

/** Two soft notes; a different pair for each kind, made here so no sound file is needed. */
function sound(kind: string) {
  try {
    audio ??= new AudioContext()
    // A window that was left alone for a while puts its sound to sleep.
    if (audio.state !== 'running') void audio.resume().catch(() => {})
    const notes = kind === 'need' ? [660, 880] : kind === 'reply' ? [784, 587] : kind === 'call' ? [740, 587, 740, 587] : [523, 659]
    const start = audio.currentTime
    notes.forEach((frequency, i) => {
      const tone = audio!.createOscillator()
      const loud = audio!.createGain()
      tone.type = 'sine'
      tone.frequency.value = frequency
      loud.gain.setValueAtTime(0, start + i * 0.13)
      loud.gain.linearRampToValueAtTime(0.11, start + i * 0.13 + 0.02)
      loud.gain.exponentialRampToValueAtTime(0.0001, start + i * 0.13 + 0.34)
      tone.connect(loud).connect(audio!.destination)
      tone.start(start + i * 0.13)
      tone.stop(start + i * 0.13 + 0.36)
    })
  } catch {
    // No sound on this computer.
  }
}

/** Asks the computer once whether Branchy may show notices. */
export function askNotices() {
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission().catch(() => {})
}

/** The notices on the screen now. */
const shown = new Set<Notification>()

function put(notice: Notification) {
  shown.add(notice)
  const away = () => {
    shown.delete(notice)
    notice.close()
  }
  notice.onclose = () => shown.delete(notice)
  setTimeout(away, STAYS)
}

// He is back in Branchy: what the notices said is in front of him. The page hears it itself, and
// the window says so too ("branchy-front"), since a page inside a window is not always told.
if (typeof window !== 'undefined') {
  const back = () => {
    for (const notice of [...shown]) notice.close()
    shown.clear()
  }
  window.addEventListener('focus', back)
  window.addEventListener('branchy-front', back)
}

/** The call that rings now: what repeats its sound, and its notice. */
let ringing: { again: ReturnType<typeof setInterval>; notice: Notification | null } | null = null

/**
 * Somebody calls. The sound rings again and again until `stopRing`; the notice shows while he is
 * not looking at the window, and pressing it brings him to the conversation (`open`).
 */
export function ring(title: string, text: string, open: () => void) {
  stopRing()
  const tone = () => {
    if (tellsOn('s_call')) sound('call')
  }
  tone()
  let notice: Notification | null = null
  if (tellsOn('n_call') && typeof Notification !== 'undefined' && Notification.permission === 'granted' && !document.hasFocus()) {
    try {
      notice = new Notification(title, { body: text, silent: true })
      const mine = notice
      shown.add(mine)
      mine.onclose = () => shown.delete(mine)
      mine.onclick = () => {
        window.focus()
        open()
        mine.close()
      }
    } catch {
      // The computer refused it.
    }
  }
  ringing = { again: setInterval(tone, 2400), notice }
}

/** The call was answered, declined or is over: it rings no more. */
export function stopRing() {
  if (!ringing) return
  clearInterval(ringing.again)
  if (ringing.notice) {
    shown.delete(ringing.notice)
    ringing.notice.close()
  }
  ringing = null
}

/** A notice and a sound for one kind of thing, when he is not looking at the window (or at that place). */
export function tell(kind: 'need' | 'reply' | 'person', title: string, text: string, looking: boolean) {
  if (looking && document.hasFocus()) return
  if (tellsOn('s_' + kind)) sound(kind)
  if (tellsOn('n_' + kind) && typeof Notification !== 'undefined' && Notification.permission === 'granted' && !document.hasFocus()) {
    try {
      put(new Notification(title, { body: text, silent: true }))
    } catch {
      // The computer refused it.
    }
  }
}
