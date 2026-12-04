import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { resolveInitialZone, zoneForCountry } from "./initial-zone";
import countryDefaultZones from "./country-default-zones.json";

test("first visit uses the detected country, not the browser language", async () => {
  assert.deepEqual(await resolveInitialZone(null, null, async () => "FR"), { zone: "FR", source: "automatic" });
  assert.equal(zoneForCountry("de"), "DE_LU");
  assert.equal(zoneForCountry("LU"), "DE_LU");
  assert.equal(zoneForCountry("IE"), "IE_SEM");
  assert.equal(zoneForCountry("SE"), "SE_3");
});

test("manual selection takes precedence and does not need a location request", async () => {
  assert.deepEqual(await resolveInitialZone(null, "AT", async () => { throw new Error("must not fetch"); }), {
    zone: "AT", source: "manual",
  });
});

test("a map link is temporary and leaves the saved dashboard preference intact", async () => {
  const saved = "FR" as const;
  assert.deepEqual(await resolveInitialZone("UA", saved), { zone: "UA", source: "link" });
  assert.deepEqual(await resolveInitialZone(null, saved), { zone: "FR", source: "manual" });
});

test("unsupported countries and failed detection use an explicitly marked fallback", async () => {
  for (const detect of [async () => "US", async () => null, async () => { throw new Error("offline"); }]) {
    assert.deepEqual(await resolveInitialZone(null, null, detect), { zone: "DE_LU", source: "fallback" });
  }
});

test("every supported country has the matching Firebase country response", () => {
  for (const country of Object.keys(countryDefaultZones)) {
    const response = JSON.parse(readFileSync(new URL(`../../public/country-content/ALL_${country.toLowerCase()}/visitor-country.json`, import.meta.url), "utf8"));
    assert.equal(response.country, country);
    assert.ok(zoneForCountry(country));
  }
});


test("Belgian location detection is independent of the display language and accepts country-code whitespace", async () => {
  assert.deepEqual(await resolveInitialZone(null, null, async () => "BE"), { zone: "BE", source: "automatic" });
  assert.equal(zoneForCountry(" be "), "BE");
});

test("invalid link countries preserve a valid manual preference", async () => {
  assert.deepEqual(await resolveInitialZone("invalid", "BE", async () => { throw new Error("must not fetch"); }), {
    zone: "BE", source: "manual",
  });
});
