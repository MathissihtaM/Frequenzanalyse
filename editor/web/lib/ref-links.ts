/**
 * Vordefinierte Kampagnen-Links für Social-Media-Kanäle.
 * Alle Links nutzen UTM-Parameter, die Firebase Analytics automatisch
 * als Traffic-Quellen auswertet (Akquisition → Traffic-Quellen).
 *
 * Verwendung:
 *   – Instagram Bio → REF_LINKS.instagram.bio.url
 *   – Instagram Story → REF_LINKS.instagram.story_solar.url
 *   – Alle Links → getAllRefLinks()
 */

const BASE = "https://powermonitor.net";

export interface RefLink {
  id: string;
  label: string;
  description: string;
  url: string;
  platform: Platform;
  destination: string;
}

export type Platform = "instagram" | "mastodon" | "generic";

function buildUrl(
  path: string,
  source: string,
  medium: string,
  campaign: string,
  content?: string,
): string {
  const url = new URL(path, BASE);
  url.searchParams.set("utm_source", source);
  url.searchParams.set("utm_medium", medium);
  url.searchParams.set("utm_campaign", campaign);
  if (content) url.searchParams.set("utm_content", content);
  return url.toString();
}

// ─── Instagram ───────────────────────────────────────────────────────────────

const instagramLinks: RefLink[] = [
  {
    id: "ig_bio",
    label: "Instagram Bio",
    description: "Link in der Instagram-Biografie → Dashboard",
    url: buildUrl("/dashboard", "instagram", "social", "bio"),
    platform: "instagram",
    destination: "/dashboard",
  },
  {
    id: "ig_bio_statistics",
    label: "Instagram Bio → Statistiken",
    description: "Link in der Instagram-Biografie → Statistiken-Übersicht",
    url: buildUrl("/statistics", "instagram", "social", "bio", "statistics"),
    platform: "instagram",
    destination: "/statistics",
  },
  {
    id: "ig_story_solar",
    label: "Instagram Story: Solar",
    description: "Story-Link für Solar-Erzeugungsstatistik",
    url: buildUrl(
      "/statistics/generation/solar",
      "instagram",
      "social",
      "story_solar",
    ),
    platform: "instagram",
    destination: "/statistics/generation/solar",
  },
  {
    id: "ig_story_market",
    label: "Instagram Story: Day-Ahead-Preis",
    description: "Story-Link für Day-Ahead-Strompreisstatistik",
    url: buildUrl(
      "/statistics/market/day-ahead-price",
      "instagram",
      "social",
      "story_market",
    ),
    platform: "instagram",
    destination: "/statistics/market/day-ahead-price",
  },
  {
    id: "ig_story_mix",
    label: "Instagram Story: Strommix",
    description: "Story-Link für den aktuellen Strommix",
    url: buildUrl(
      "/statistics/generation/mix",
      "instagram",
      "social",
      "story_mix",
    ),
    platform: "instagram",
    destination: "/statistics/generation/mix",
  },
  {
    id: "ig_story_map",
    label: "Instagram Story: Netzkarte",
    description: "Story-Link für die interaktive Netzkarte",
    url: buildUrl("/map", "instagram", "social", "story_map"),
    platform: "instagram",
    destination: "/map",
  },
  {
    id: "ig_post_analytics",
    label: "Instagram Post: Analytics-Explorer",
    description: "Link für Posts über den Daten-Explorer",
    url: buildUrl("/analytics", "instagram", "social", "post_analytics"),
    platform: "instagram",
    destination: "/analytics",
  },
  {
    id: "exp_soc_01_before",
    label: "EXP-SOC-01 Vorher (Bio → Dashboard)",
    description: "Instagram-Bio für SOC-01 Vorher-Phase → Dashboard",
    url: buildCampaignUrl(
      "/dashboard",
      "instagram",
      "social",
      "exp_soc_01",
      "before",
    ),
    platform: "instagram",
    destination: "/dashboard",
  },
  {
    id: "exp_soc_01_after",
    label: "EXP-SOC-01 Nachher (Bio → Statistiken)",
    description: "Instagram-Bio für SOC-01 Nachher-Phase → Statistik-Hub",
    url: buildCampaignUrl(
      "/statistics",
      "instagram",
      "social",
      "exp_soc_01",
      "after",
    ),
    platform: "instagram",
    destination: "/statistics",
  },
];

// ─── Mastodon ────────────────────────────────────────────────────────────────

const mastodonLinks: RefLink[] = [
  {
    id: "mastodon_post",
    label: "Mastodon Post",
    description: "Link für Mastodon-Posts → Startseite",
    url: buildUrl("/", "mastodon", "social", "post"),
    platform: "mastodon",
    destination: "/",
  },
  {
    id: "mastodon_statistics",
    label: "Mastodon → Statistiken",
    description: "Link für Mastodon-Posts → Statistiken",
    url: buildUrl("/statistics", "mastodon", "social", "post", "statistics"),
    platform: "mastodon",
    destination: "/statistics",
  },
];

// ─── Generisch ───────────────────────────────────────────────────────────────

const genericLinks: RefLink[] = [
  {
    id: "ref_page",
    label: "Ref-Seite (/ref)",
    description: "Dedizierte Landingpage für Social-Media-Traffic",
    url: buildUrl("/ref", "social", "referral", "landing"),
    platform: "generic",
    destination: "/ref",
  },
];

// ─── Exports ─────────────────────────────────────────────────────────────────

export const REF_LINKS = {
  instagram: Object.fromEntries(instagramLinks.map((l) => [l.id, l])) as Record<
    string,
    RefLink
  >,
  mastodon: Object.fromEntries(mastodonLinks.map((l) => [l.id, l])) as Record<
    string,
    RefLink
  >,
  generic: Object.fromEntries(genericLinks.map((l) => [l.id, l])) as Record<
    string,
    RefLink
  >,
};

export function getAllRefLinks(): RefLink[] {
  return [...instagramLinks, ...mastodonLinks, ...genericLinks];
}

/** Baut einen Custom-Kampagnen-Link. */
export function buildCampaignUrl(
  destination: string,
  source: string,
  medium: string,
  campaign: string,
  content?: string,
): string {
  return buildUrl(destination, source, medium, campaign, content);
}

/** Gibt den primären Instagram-Bio-Link zurück. */
export function getInstagramBioLink(): string {
  return REF_LINKS.instagram.ig_bio.url;
}
