export const EUROPE_FLOWS_HREF = "/europe-flows";
export const EUROPE_FLOWS_EDITOR_HREF = "/europe-flows/editor";

export function europeFlowsHref(query?: string): string {
  return query ? `${EUROPE_FLOWS_HREF}?${query}` : EUROPE_FLOWS_HREF;
}

export function europeFlowsZoneHref(zone: string): string {
  return `${EUROPE_FLOWS_HREF}?zone=${encodeURIComponent(zone)}`;
}
