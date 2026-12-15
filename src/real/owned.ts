/**
 * Whose a thing of the node is. One Branchy can hold several accounts (the squares of the start screen),
 * and each account sees its own conversations, with their studios, its own schedules, its own skills and
 * kits, and its own subscriptions and keys: nothing of the account beside it. The node keeps with each of
 * them the account it belongs to (the account's id on its hub) and hands the screens all of them; every
 * decision about what an account sees is here, node.ts applies it, and owned.test.ts tries each.
 *
 * Every account's: the skills that come with Branchy, and what is the computer's (the models that run on
 * it, the made-up agents of Branchy Dev). Not divided: the settings. They are this computer's.
 */
export interface Owned {
  /** The account it belongs to. Nothing: it was made before conversations knew their account. */
  owner?: string
}

/** Whether a thing is this account's. In no account, nothing is. */
export const isMine = (thing: Owned, account: string) => !!account && thing.owner === account

/** A list as one account sees it. */
export const mineOf = <T extends Owned>(all: T[], account: string): T[] => all.filter((thing) => isMine(thing, account))

/** The whole list after one account changed its part of it: what the others have stays, and its own carries its name. */
export const withMine = <T extends Owned>(all: T[], mine: T[], account: string): T[] =>
  account ? [...all.filter((thing) => !isMine(thing, account)), ...mine.map((thing) => ({ ...thing, owner: account }))] : all

/** A skill: one that comes with Branchy (locked, every account's), or an account's own. */
export interface OwnedSkill extends Owned {
  name: string
  locked?: boolean
}

/**
 * The skills as one account has them: the ones that come with Branchy, then its own. One of its own that an
 * earlier version let him call like one of Branchy's stands in its place (the node says the same, Skills.cs).
 */
export const skillsOf = <T extends OwnedSkill>(all: T[], account: string): T[] => {
  const mine = all.filter((skill) => !skill.locked && isMine(skill, account))
  return [...all.filter((skill) => skill.locked && mine.every((own) => own.name !== skill.name)), ...mine]
}

/** A skill somebody made himself: one of Branchy's is nobody's and is never taken. */
export const ownSkills = <T extends OwnedSkill>(all: T[]): T[] => all.filter((skill) => !skill.locked)

/** Whether a subscription is the computer's and so every account's: the models that run on it, the made-up agents of Branchy Dev. */
export const isShared = (subscription: { kind: string }) => subscription.kind === 'local' || subscription.kind === 'example'

/** The subscriptions as one account sees them: its own, and what is the computer's. A sign-in nobody took yet is not among them. */
export const subscriptionsOf = <T extends Owned & { kind: string }>(all: T[], account: string): T[] =>
  all.filter((subscription) => isShared(subscription) || isMine(subscription, account))

/** The whole list after one account changed what it sees of it: what the others have stays. (The node decides the same again, Catalogue.Put.) */
export const withSeen = <T extends Owned & { kind: string }>(all: T[], seen: T[], account: string): T[] => [
  ...all.filter((subscription) => !isShared(subscription) && !isMine(subscription, account)),
  ...seen.map((subscription) => (isShared(subscription) || !account ? subscription : { ...subscription, owner: account })),
]

/** The sign-ins and keys somebody has: what is the computer's is nobody's and is never taken. */
export const ownSubscriptions = <T extends { kind: string }>(all: T[]): T[] => all.filter((subscription) => !isShared(subscription))

/** Whether anything is left from before conversations knew their account. */
export const anyOld = (...lists: Owned[][]) => lists.some((list) => list.some((thing) => !thing.owner))

/**
 * Whether the account that is signed in takes what was made before conversations knew their account.
 * Until then one Branchy was one person's. On this computer's own hub that person is the hub's owner, and
 * anybody while nobody took the hub; signed in to a hub elsewhere, it is whoever opens Branchy first.
 */
export const takesOld = (hub: { here: boolean; owner: boolean; hubOwner: string }) => !hub.here || hub.owner || !hub.hubOwner
