/** Display precision for numeric quantities in local Analytics. */
export const significantDigits = 5;
export const plotNumberFormat = `.${significantDigits}g`;
export const displayNumber = new Intl.NumberFormat("de-DE", {
  minimumSignificantDigits: significantDigits,
  maximumSignificantDigits: significantDigits,
});
