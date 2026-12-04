import { ENTSOE_CATALOG } from "./entsoe-catalog";
const catalog = [...ENTSOE_CATALOG];
export function useStatisticsSourceCatalog(zone: string) { return { catalog: zone === "DE_LU" ? catalog : [], loaded: true }; }
