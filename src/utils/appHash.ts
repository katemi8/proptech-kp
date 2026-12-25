export const APP_HASH_ROUTES = ['home', 'passes', 'allpasses', 'news', 'tickets', 'residents'] as const
export type AppHashRoute = (typeof APP_HASH_ROUTES)[number]

export function parseAppHash(): AppHashRoute | null {
  const match = window.location.hash.match(/^#\/?([^?&#]+)/)
  if (!match) return null
  const route = match[1] as AppHashRoute
  return APP_HASH_ROUTES.includes(route) ? route : null
}

export function writeAppHash(route: AppHashRoute) {
  const target = `#/${route}`
  if (window.location.hash !== target) window.location.hash = target
}

export function ensureAppHash(defaultRoute: AppHashRoute) {
  if (!parseAppHash()) {
    const base = `${window.location.pathname}${window.location.search}`
    window.history.replaceState(null, '', `${base}#/${defaultRoute}`)
  }
}

export type UkTab = 'kpp' | 'passes' | 'residents' | 'news' | 'tickets'

export type UkNavOptions = {
  passSubTab?: 'today' | 'all' | 'permanent'
  ticketFilter?: 'all' | 'new' | 'in_progress' | 'done'
  openNewsCreate?: boolean
}

export function ukTabFromHash(hash: AppHashRoute | null): UkTab {
  switch (hash) {
    case 'passes':
    case 'allpasses':
      return 'passes'
    case 'residents':
      return 'residents'
    case 'news':
      return 'news'
    case 'tickets':
      return 'tickets'
    case 'home':
    default:
      return 'kpp'
  }
}

export function ukHashFromTab(tab: UkTab): AppHashRoute {
  switch (tab) {
    case 'passes':
      return 'passes'
    case 'residents':
      return 'residents'
    case 'news':
      return 'news'
    case 'tickets':
      return 'tickets'
    case 'kpp':
      return 'home'
  }
}

export type ResidentTab = 'home' | 'passes' | 'news' | 'tickets'

export function residentTabFromHash(hash: AppHashRoute | null): ResidentTab {
  switch (hash) {
    case 'passes':
      return 'passes'
    case 'news':
      return 'news'
    case 'tickets':
      return 'tickets'
    case 'home':
    default:
      return 'home'
  }
}

export function residentHashFromTab(tab: ResidentTab): AppHashRoute {
  switch (tab) {
    case 'passes':
      return 'passes'
    case 'news':
      return 'news'
    case 'tickets':
      return 'tickets'
    case 'home':
      return 'home'
  }
}