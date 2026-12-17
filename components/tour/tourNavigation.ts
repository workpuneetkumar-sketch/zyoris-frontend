/**
 * Route helpers for tour steps whose route carries a query string,
 * e.g. "/marketing?tab=social" (the Marketing page reads `?tab=` to pick a tab).
 *
 * Pushing a URL that only differs by its query does not remount the page,
 * so a page that reads its tab from the URL on mount would not switch tabs.
 * For that case we also emit TOUR_ROUTE_EVENT, which such pages can listen to.
 */

export const TOUR_ROUTE_EVENT = "zyoris:tour-route-change";

export interface TourRouteEventDetail {
  route: string;
}

export function splitTourRoute(route: string): { path: string; query: string } {
  const index = route.indexOf("?");
  if (index === -1) return { path: route, query: "" };
  return { path: route.slice(0, index), query: route.slice(index + 1) };
}

/** True when the browser is already showing this route (path and, if given, query). */
export function isOnTourRoute(route: string | undefined, pathname: string | null): boolean {
  if (!route || !pathname) return false;
  const { path, query } = splitTourRoute(route);
  if (pathname !== path) return false;
  if (!query) return true;
  if (typeof window === "undefined") return false;
  const current = new URLSearchParams(window.location.search);
  const wanted = new URLSearchParams(query);
  for (const [key, value] of Array.from(wanted.entries())) {
    if (current.get(key) !== value) return false;
  }
  return true;
}

/** Navigate to a tour route; also notifies the page when only the query changes. */
export function navigateToTourRoute(
  push: (href: string) => void,
  route: string,
  pathname: string | null
): void {
  push(route);
  const { path, query } = splitTourRoute(route);
  if (typeof window !== "undefined" && query && pathname === path) {
    window.dispatchEvent(
      new CustomEvent<TourRouteEventDetail>(TOUR_ROUTE_EVENT, { detail: { route } })
    );
  }
}
