import "@/lib/i18n/ns/map";
import type { IconName } from "@/components/ui/Icon";
import type { TranslationKey } from "@/lib/i18n/messages.generated";

export const SIDEBAR_MAP_MODES = [
  { id: "grid", href: "/map", icon: "gridNetwork", labelKey: "common.navGrid", shortKey: "common.navGrid", de: false },
  { id: "flows", href: "/europe-flows", icon: "powerFlows", labelKey: "common.navFlows", shortKey: "map.railFlows", de: false },
  { id: "plants", href: "/maps/templates", icon: "renewablePlants", labelKey: "common.navPlants", shortKey: "common.navPlants", de: true },
  { id: "redispatch", href: "/maps/redispatch", icon: "redispatch", labelKey: "map.redispatchMapTitle", shortKey: "map.redispatchMapTitle", de: true },
] as const satisfies readonly { id: string; href: string; icon: IconName; labelKey: TranslationKey; shortKey: TranslationKey; de: boolean }[];

const within = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

export function sidebarRouteContext(pathname: string) {
  const mapMode = within(pathname, "/map") ? "grid"
    : within(pathname, "/europe-flows") ? "flows"
      : within(pathname, "/maps/redispatch") ? "redispatch"
        : within(pathname, "/maps") ? "plants" : null;
  return { dashboard: pathname === "/" || pathname === "/dashboard", maps: mapMode !== null, data: within(pathname, "/statistics"), mapMode };
}

export type SidebarDisclosure = { pathname: string; data?: boolean };

/** Only statistics expand; direct map destinations never depend on disclosure state. */
export function sidebarStatisticsExpanded(pathname: string, manual: SidebarDisclosure): boolean {
  return manual.pathname === pathname && manual.data !== undefined ? manual.data : sidebarRouteContext(pathname).data;
}
