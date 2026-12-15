/**
 * Which of the two programs this is. The window says so; in a browser during development it is
 * Branchy Dev unless the address says `?flavor=branchy`.
 */
interface Injected {
  name: string
  dev: boolean
  /** The hub this window starts at while it is signed in nowhere, when it is not this computer's own: Branchy Test starts at the hub of the Branchy beside it. */
  hub?: string
}

const injected = (window as unknown as { branchyApp?: Injected }).branchyApp
const asked = new URLSearchParams(location.search).get('flavor')

export const flavor: Injected = injected ?? (asked === 'branchy' ? { name: 'Branchy', dev: false } : { name: 'Branchy Dev', dev: true })
