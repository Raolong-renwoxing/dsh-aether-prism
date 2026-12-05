import { ROUTE_PREFIX } from './package'

export const ROUTES = {
  BASE: ROUTE_PREFIX,
  PREFS: `${ROUTE_PREFIX}/prefs`,
  TELEMETRY: `${ROUTE_PREFIX}/telemetry`,
  MODELS: `${ROUTE_PREFIX}/models`,
  PARTITIONS: `${ROUTE_PREFIX}/partitions`,
  WALLPAPER: `${ROUTE_PREFIX}/wallpaper`,
  CACHE_CLEAR: `${ROUTE_PREFIX}/cache/clear`,
  EVENTS: `${ROUTE_PREFIX}/events`,
  HEALTH: `${ROUTE_PREFIX}/health`,
} as const
