/**
 * Client pages that only exist as front-end mock-ups (hard-coded data, no
 * server behind them): social feed, copy trading and price alerts. Showing
 * invented traders, posts and alerts to real investors is misleading, so they
 * are hidden from every menu and route until they are actually built.
 * (16 Dec 2026 — removal of the fake "showcase" screens.)
 */
export const UNBUILT_CLIENT_PAGES: ReadonlySet<string> = new Set(['feed', 'copy', 'alerts']);

export function isClientPageAvailable(page: string): boolean {
  return !UNBUILT_CLIENT_PAGES.has(page);
}
