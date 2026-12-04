/**
 * Manuelles EIC → Tile-Name-Alias-Mapping für ENTSO-E Per-Plant-Kraftwerke.
 *
 * Hintergrund: matchPlantByName nutzt bidirektionalen normalisierten Substring-Match
 * (MaStR-Kachelname ↔ ENTSO-E plant_name). Viele Kraftwerke scheitern daran, weil:
 *   - ENTSO-E verwendet Unterstriche / Bindestriche statt Leerzeichen (BERGKAMEN_A)
 *   - ENTSO-E transkribiert Umlaute (VOELKLINGEN statt Völklingen)
 *   - Blocknummern in verschiedenen Schreibweisen (Block 4 vs. HKW 4)
 *   - Abkürzungen (KW vs. Kraftwerk, HKW vs. Heizkraftwerk)
 *
 * Jeder Eintrag: EIC → Liste normalisierter Substrings des MaStR-Kachelnamens.
 * Normalisierung: toLowerCase + NFKD + Combining-Marks entfernen + Whitespace kollabiern.
 * Diacritics: ä→a, ö→o, ü→u, ß bleibt ß.
 *
 * Ein Alias matcht, wenn normalize(tileName).includes(alias) ODER alias.includes(normalize(tileName)).
 *
 * Quellen: ENTSO-E DE-LU Per-Plant-Index + MaStR Firestore (Stand Mai 2026).
 * Nicht matchbar (kein DE-MaStR-Eintrag): Vianden 1–11 (Luxemburg),
 * Kopswerk 2, Rodund 2, Obervermuntwerk 2 (Österreich).
 */

/**
 * EIC → Liste normalisierter Substrings des MaStR/PMTiles-Kachelnamens.
 * Diese werden in matchPlantByName zusätzlich zum regulären Substring-Match geprüft.
 */
export const ENTSOE_EIC_ALIASES: Record<string, string[]> = {
  // ── Konventionell / Verbrennung ─────────────────────────────────────────────

  // BERGKAMEN_A → Bergkamen A
  "11WD7BERG1S--A-X": ["bergkamen a"],

  // Block AGuD (EIC: NORF = Norfors?) → SWD KWL AGuD
  "11WD7NORF5GAGUDC": ["agud"],

  // GuD Dormagen → Dormagen GT1 / GT2 / DT
  "11WD7BRAU5G-GUDH": ["dormagen"],

  // HAMBORN-4 → Hamborn 4
  "11WD7BEEC5XHAM4I": ["hamborn 4"],

  // HAMBORN-5 → Hamborn 5
  "11WD7BEEC5XHAM5G": ["hamborn 5"],

  // HERDECKE_H6 → Cuno Heizkraftwerk Herdecke H6
  "11WD7HERD2G-H6-X": ["herdecke h6", "cuno herdecke"],

  // HERNE_4 → Herne 4
  "11WD7HERN2S--4-X": ["herne 4"],

  // HKW Altbach/Deizisau 2 → Heizkraftwerk Altbach/Deizisau HKW 2
  // (Slash in Normalisierung bleibt, da normalizePlantName ihn nicht entfernt)
  "11WD4AL1U1C2---O": ["altbach/deizisau hkw 2", "altbach/deizisau 2", "deizisau hkw 2"],

  // HKW Tiefstack GuD → Tiefstack (Block 20 / GuD GT41+GT42+DT40)
  "11WD8TIEF5G-GUDI": ["tiefstack"],

  // HKW-Niehl-3 → GuD Niehl 3 RheinEnergie
  "11WD7OPLA1G--318": ["niehl 3"],

  // KW Jänschwalde Block B → Jänschwalde B (jä→ja nach Normalisierung)
  "11WD8JAEN1L---BB": ["janschwalde b", "jänschwalde b"],

  // KW Jänschwalde Block C → Jänschwalde C
  "11WD8JAEN1L---C9": ["janschwalde c", "jänschwalde c"],

  // KW Jänschwalde Block D → Jänschwalde D
  "11WD8JAEN1L---D7": ["janschwalde d", "jänschwalde d"],

  // KW Lippendorf Block R → Kraftwerk Lippendorf Block R
  "11WD8LIPD1L---R6": ["lippendorf block r", "lippendorf r"],

  // KW Lippendorf Block S → Kraftwerk Lippendorf Block S
  "11WD8LIPD1L---S4": ["lippendorf block s", "lippendorf s"],

  // KW Mittelsbueren Block 4 → Mittelsbueren/Mittelsbüren Block 4
  // Normalisierungsform hängt vom MaStR-Eintrag ab (ü→u oder "ue")
  "11WD2BRE4000115K": ["mittelsbu", "mittelsbueren"],

  // GKB Mittelsbueren GuD → Mittelsbüren GuD (selbe Normalisierungsproblematik)
  "11WD2GKBK000335V": ["mittelsbu", "mittelsbueren"],

  // KW Schwarze Pumpe Block A → Kraftwerk Schwarze Pumpe Block A
  "11WD8SWPU1L---AK": ["schwarze pumpe block a", "schwarze pumpe a"],

  // KW Schwarze Pumpe Block B → Kraftwerk Schwarze Pumpe Block B
  "11WD8SWPU1L---BI": ["schwarze pumpe block b", "schwarze pumpe b"],

  // Knapsack 1 → Knapsack I (GT11 + GT12 + DT10)
  "11WD7KWKN-KW-EEN": ["knapsack i", "knapsack 1"],

  // Knapsack 2 → Kraftwerk Knapsack II
  "11WD7KWKN-20-EEW": ["knapsack ii", "knapsack 2"],

  // Lichterfelde GUD → GuD Lichterfelde (Gasturbine + Dampfturbine)
  "11W0-0000-0103-9": ["lichterfelde"],

  // GKM AG Amprion → Großkraftwerk Mannheim (Amprion-Netz)
  // ß bleibt nach Normalisierung, ö→o
  "11W0-0000-0006-5": ["großkraftwerk mannheim", "grosskraftwerk mannheim", "gkm mannheim"],

  // GKM AG TNG → Großkraftwerk Mannheim (TNG/Terranets-Netz)
  "11W0-0000-0005-8": ["großkraftwerk mannheim", "grosskraftwerk mannheim", "gkm mannheim"],

  // RUHRORT-4 → Ruhrort 4
  "11WD7BEEC5XRUH4E": ["ruhrort 4"],

  // VOELKLINGEN_HKV → Völklingen (ö→o, aber ENTSO-E schreibt "oe")
  // normalize("Völklingen") = "volklingen", ENTSO-E "VOELKLINGEN" = "voelklingen" → kein Match ohne Alias
  "11WD7VOLK5S-HKVM": ["volklingen", "völklingen"],

  // VOELKLINGEN_MKV → Völklingen
  "11WD7VOLK5S-MKV2": ["volklingen", "völklingen"],

  // WALSUM_10 → Walsum 10
  "11WD7WALS1S--10A": ["walsum 10"],

  // WEIHER_C → Weiher 3 (Block C in MaStR als „3" erfasst)
  "11WD7WEIH2S--C-A": ["weiher 3", "weiher c"],

  // HKW Reuter West Block D → HKW Reuter West Block D (Vattenfall Berlin, stillgelegt 2017)
  "11WD8REUW1C---DD": ["reuter west block d", "reuter west d"],

  // HKW Reuter West Block E → HKW Reuter West Block E
  "11WD8REUW1C---EB": ["reuter west block e", "reuter west e"],

  // DEWHV______1_____ → Kraftwerk Wilhelmshaven (Uniper)
  "11WD2WILH0001255": ["wilhelmshaven"],

  // ── Pumpspeicher (Wasser/Speicher) ───────────────────────────────────────────

  // PSW Goldisthal PSS A–D → Pumpspeicherkraftwerk Goldisthal (4 Maschinen à 265 MW)
  "11WD8GOLD1H---AL": ["goldisthal"],
  "11WD8GOLD1H---BJ": ["goldisthal"],
  "11WD8GOLD1H---CH": ["goldisthal"],
  "11WD8GOLD1H---DF": ["goldisthal"],

  // PSW Markersbach PSS A–F → Pumpspeicherwerk Markersbach (6 Maschinen à 175 MW, LEAG)
  "11WD8MARK1H---AM": ["markersbach"],
  "11WD8MARK1H---BK": ["markersbach"],
  "11WD8MARK1H---CI": ["markersbach"],
  "11WD8MARK1H---DG": ["markersbach"],
  "11WD8MARK1H---EE": ["markersbach"],
  "11WD8MARK1H---FC": ["markersbach"],

  // Waldeck II M5 / M6 → Pumpspeicherwerk Waldeck II (E.ON, Hessen, 2×215 MW)
  "11WD2W2M1000073I": ["waldeck ii", "waldeck 2"],
  "11WD2W2M20000748": ["waldeck ii", "waldeck 2"],

  // Koepchenwerk → Pumpspeicher Koepchenwerk Herdecke (stillgelegt 1994, ggf. kein MaStR-Eintrag)
  "11WD7KOEP2P--5-G": ["koepchenwerk"],

  // KW Rheinfelden DE → KW Rheinfelden Maschinen 1–5 (Laufwasser, Hochrhein)
  "11WD4KWRHF5M1-4I": ["rheinfelden maschine", "kw rheinfelden"],

  // Radag → RADAG M1–M3 + Wehrkraftwerk (Laufwasser, Augst-Wyhlen)
  "11W0-0000-0146-L": ["radag"],

  // Witznau → Kleines Laufwasserkraftwerk, Schwarzwald-Baar (ggf. kein großer MaStR-Eintrag)
  "11WD4WITZ5H-SD76": ["witznau"],

  // ── Luxemburgische Pumpspeicher (kein MaStR-Eintrag, aber Tiles könnten existieren) ──

  // Vianden 1–11 (SEO, Sauer, Luxembourg) — ENTSO-E DE-LU Regelzone, kein DE-MaStR
  "11WD7VIAN2H-1-1O": ["vianden"],
  "11WD7VIAN2H-1-2M": ["vianden"],
  "11WD7VIAN2H-1-3K": ["vianden"],
  "11WD7VIAN2H-1-4I": ["vianden"],
  "11WD7VIAN2H-2-5C": ["vianden"],
  "11WD7VIAN2H-2-6A": ["vianden"],
  "11WD7VIAN2H-2-78": ["vianden"],
  "11WD7VIAN2H-2-86": ["vianden"],
  "11WD7VIAN2H-2-94": ["vianden"],
  "11WD72VIA2H--10R": ["vianden"],
  "11WD72VIA2H--11P": ["vianden"],

  // ── Österreichische Pumpspeicher (in MaStR unter anderem Namen) ───────────────

  // Kopswerk 2 M2/M3 (illwerke vkw, Vorarlberg) — in MaStR als Kopswerk I (andere Anlage)
  "11WD43KOP2HM2--H": ["kopswerk"],
  "11WD43KOP2HM3--D": ["kopswerk"],

  // Rodund 2 (illwerke vkw) — in MaStR als Rodundwerk I (anderes Krafthaus)
  "11WD43ROW2H----I": ["rodundwerk", "rodund"],

  // Obervermuntwerk 2 M2 (illwerke vkw, 360 MW, 2021) — ggf. noch nicht in MaStR
  "11W0-0000-0110-E": ["obervermuntwerk"],
};
