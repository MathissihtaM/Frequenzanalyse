/** Transparent plotting layers inherit their painted ancestor for portable exports. */
export function chartExportBackground(container: HTMLElement): string {
  for (let element: HTMLElement | null = container; element; element = element.parentElement) {
    const color = getComputedStyle(element).backgroundColor.trim();
    if (color && color !== "transparent" && !/^rgba\([^)]*,\s*0(?:\.0+)?\s*\)$/.test(color) && !/\/\s*0(?:\.0+)?%?\s*\)$/.test(color)) return color;
  }
  return "#ffffff";
}
