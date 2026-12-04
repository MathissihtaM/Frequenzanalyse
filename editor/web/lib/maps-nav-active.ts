/** Aktive Zustände für Links unter „Maps“ in der Sidebar. */

export function isMapsRouteActive(pathname: string): boolean {
  return (
    pathname.startsWith("/maps/templates") ||
    pathname.startsWith("/maps/redispatch") ||
    pathname.startsWith("/maps/create") ||
    pathname.startsWith("/maps/mine") ||
    pathname.startsWith("/maps/view") ||
    pathname === "/maps"
  );
}

export function isMapsLinkActive(
  pathname: string,
  href: string,
  searchParams?: URLSearchParams,
): boolean {
  if (href.startsWith("/maps/templates/")) return pathname.startsWith(href);
  if (href.startsWith("/maps/redispatch")) return pathname.startsWith("/maps/redispatch");
  if (href.startsWith("/maps/view?")) {
    if (pathname !== "/maps/view" || !searchParams) return false;
    const query = href.slice(href.indexOf("?") + 1);
    const expected = new URLSearchParams(query);
    return (
      searchParams.get("id") === expected.get("id") &&
      searchParams.get("owner") === expected.get("owner")
    );
  }
  if (href === "/maps/mine") return pathname.startsWith("/maps/mine");
  if (href === "/maps/create") return pathname.startsWith("/maps/create");
  return pathname === href;
}
