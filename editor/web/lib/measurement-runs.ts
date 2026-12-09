export const measurementRuns = [
  { id: "vergleich-2025-07", label: "Freiburg · Juli 2025 (Vergleich)", start: Date.parse("2025-06-30T22:00Z"), end: Date.parse("2025-07-31T22:00Z") },
  { id: "vergleich-2025-10", label: "Freiburg · Oktober 2025 (Vergleich)", start: Date.parse("2025-09-30T22:00Z"), end: Date.parse("2025-10-31T23:00Z") },
  { id: "vergleich-2026-07", label: "Freiburg · Juli 2026 (Vergleich)", start: Date.parse("2026-06-30T22:00Z"), end: Date.parse("2026-07-31T22:00Z") },
  { id: "vergleich-drift-2026-09-16", label: "Freiburg · Frequenzdrift 16. Sep. (±5 h)", start: Date.parse("2026-09-15T17:00Z"), end: Date.parse("2026-09-16T10:00Z") },
  { id: "mainz", label: "Mainz-Finthen · 1.–30. Okt.", start: Date.parse("2026-09-30T22:00Z"), end: Date.parse("2026-10-30T22:00Z") },
  { id: "kurz-4h", label: "Vermutlich Mainz · 5. Nov. (4 h)", start: Date.parse("2026-11-05T08:43Z"), end: Date.parse("2026-11-05T12:43Z") },
  { id: "kurz-16h", label: "Vermutlich Mainz · 5.–6. Nov. (16 h)", start: Date.parse("2026-11-05T15:00Z"), end: Date.parse("2026-11-06T07:00Z") },
  { id: "bonn", label: "Bonn · 9.–15. Nov.", start: Date.parse("2026-11-08T23:00Z"), end: Date.parse("2026-11-15T23:00Z") },
];

export function selectedMeasurementRuns(ids?: readonly string[]) {
  return measurementRuns.filter(run => !ids || ids.includes(run.id)).map(run => run.id);
}

