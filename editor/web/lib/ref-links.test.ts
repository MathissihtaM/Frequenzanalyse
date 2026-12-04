import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCampaignUrl,
  REF_LINKS,
} from "./ref-links.ts";

const EXP_SOC_01_BEFORE_URL =
  "https://powermonitor.net/dashboard?utm_source=instagram&utm_medium=social&utm_campaign=exp_soc_01&utm_content=before";

const EXP_SOC_01_AFTER_URL =
  "https://powermonitor.net/statistics?utm_source=instagram&utm_medium=social&utm_campaign=exp_soc_01&utm_content=after";

test("exp_soc_01_before URL is byte-identical to canonical campaign link", () => {
  assert.equal(REF_LINKS.instagram.exp_soc_01_before.url, EXP_SOC_01_BEFORE_URL);
  assert.equal(
    buildCampaignUrl("/dashboard", "instagram", "social", "exp_soc_01", "before"),
    EXP_SOC_01_BEFORE_URL,
  );
});

test("exp_soc_01_after URL is byte-identical to canonical campaign link", () => {
  assert.equal(REF_LINKS.instagram.exp_soc_01_after.url, EXP_SOC_01_AFTER_URL);
  assert.equal(
    buildCampaignUrl(
      "/statistics",
      "instagram",
      "social",
      "exp_soc_01",
      "after",
    ),
    EXP_SOC_01_AFTER_URL,
  );
});

test("exp_soc_01 registry entries use instagram platform and social medium", () => {
  for (const id of ["exp_soc_01_before", "exp_soc_01_after"] as const) {
    const link = REF_LINKS.instagram[id];
    assert.equal(link.platform, "instagram");
    assert.notEqual(link.destination, "/");
    const url = new URL(link.url);
    assert.equal(url.searchParams.get("utm_medium"), "social");
    assert.equal(url.searchParams.get("utm_campaign"), "exp_soc_01");
  }
});

test("exp_soc_01_before targets dashboard", () => {
  const link = REF_LINKS.instagram.exp_soc_01_before;
  assert.equal(link.destination, "/dashboard");
  assert.equal(new URL(link.url).pathname, "/dashboard");
  assert.equal(link.url, EXP_SOC_01_BEFORE_URL);
});

test("exp_soc_01_after targets statistics", () => {
  const link = REF_LINKS.instagram.exp_soc_01_after;
  assert.equal(link.destination, "/statistics");
  assert.equal(new URL(link.url).pathname, "/statistics");
  assert.equal(link.url, EXP_SOC_01_AFTER_URL);
});
