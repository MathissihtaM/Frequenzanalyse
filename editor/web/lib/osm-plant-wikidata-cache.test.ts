import assert from "node:assert/strict";
import { test } from "node:test";
import { lookupGridPlantPhoto, mergeOsmPlantWikidataCache, type LoadedPlantPhotoCache } from "./osm-plant-wikidata-cache";

test("certified aerial crops require exact image bytes identity, source binding and visible rights metadata", () => {
  const sha = "c".repeat(64);
  const key = "world-wri-gppd:TEST001";
  const crop = {
    photo_catalog_plant_id: "wri:TEST001", photo_catalog_source_keys: [key],
    image_provider: "reviewed_geospatial_crop", image_kind: "aerial",
    image_review_run: "plant-photo-expansion-20261018-round2", image_sha256: sha,
    image_url: `/data/plant-images-20261018-round2/${sha}.jpg`,
    image_source_url: "https://www.pdok.nl/", image_credit: "Beeldmateriaal / PDOK",
    image_license: "CC BY 4.0", image_license_url: "https://creativecommons.org/licenses/by/4.0/",
    image_modifications: "Spatial crop",
  };
  const entity = { entity_type: "plant", properties: {}, observations: [{ source_id: "world-wri-gppd", source_record_id: "TEST001" }] };
  const lookup = (entry: typeof crop) => lookupGridPlantPhoto({ entries: { [key]: entry }, mastrIndex: {} }, entity);
  assert.equal(lookup(crop), crop);
  assert.equal(lookup({ ...crop, image_url: `https://entsomonitor.web.app/data/plant-images-20261018-round2/${sha}.jpg` })?.image_sha256, sha);
  assert.equal(lookup({ ...crop, image_url: `https://untrusted.test/data/plant-images-20261018-round2/${sha}.jpg` }), null);
  assert.equal(mergeOsmPlantWikidataCache({ id: "wri:TEST001" }, { entries: { [key]: crop }, mastrIndex: {} }).image_sha256, sha);
  assert.equal(lookup({ ...crop, image_sha256: "d".repeat(64) }), null);
  assert.equal(lookup({ ...crop, photo_catalog_source_keys: [] }), null);
  assert.equal(lookup({ ...crop, image_credit: "" }), null);
  assert.equal(lookup({ ...crop, image_license: "All rights reserved" }), null);
  assert.equal(lookup({ ...crop, image_modifications: "" }), null);
  assert.equal(lookup({ ...crop, image_review_run: "unreviewed" }), null);
});

const photo = { wikidata: "Q123", photo_catalog_qid: "Q123", image_sha1: "a".repeat(40), image_url: "https://img.test/plant.jpg" };
const cache: LoadedPlantPhotoCache = {
  entries: {
    Q123: photo,
    "world-gem-gipt-sites-2026-08:L123": photo,
    "world-wri-gppd:GEODB_45": { wikidata: "Q456", photo_catalog_qid: "Q456", image_sha1: "b".repeat(40), image_url: "https://img.test/other.jpg" },
    "world-gem-gipt-sites-2026-08:Llegacy": { wikidata: "Q789", image_url: "https://img.test/legacy.jpg", image_credit: "Wikimedia Commons", image_license: "Wikipedia lead image (Commons)" },
    "world-gem-gipt-sites-2026-08:Lcommons": { wikidata: "Q790", image_url: "https://img.test/commons.jpg", image_source_url: "https://commons.wikimedia.org/wiki/File:Licensed.jpg", image_license: "CC BY-SA 4.0", image_license_url: "https://creativecommons.org/licenses/by-sa/4.0/" },
    "world-gem-gipt-sites-2026-08:Lpd": { wikidata: "Q791", image_url: "https://img.test/pd.jpg", image_source_url: "https://commons.wikimedia.org/wiki/File:Public_domain.jpg", image_license: "Public domain" },
    "world-gem-gipt-sites-2026-08:Lgeneric": { wikidata: "Q792", image_url: "https://img.test/generic.jpg", image_source_url: "https://commons.wikimedia.org/wiki/File:Generic.jpg", image_license: "Wikipedia lead image (Commons)", image_license_url: "https://example.test/license" },
  },
  mastrIndex: {},
};

test("grid plant photo lookup uses an exact reviewed GEM/WRI source record key", () => {
  const gem = lookupGridPlantPhoto(cache, {
    entity_type: "plant", properties: {}, observations: [
      { source_id: "world-gem-gipt-sites-2026-08", source_record_id: "L123" },
    ],
  });
  const wri = lookupGridPlantPhoto(cache, {
    entity_type: "generator", properties: {}, observations: [
      { source_id: "world-wri-gppd", source_record_id: "GEODB_45" },
    ],
  });
  assert.equal(gem?.image_url, photo.image_url);
  assert.equal(wri?.image_url, "https://img.test/other.jpg");
});

test("grid lookup does not broaden exact source IDs, guess from names, or select conflicting QIDs", () => {
  assert.equal(lookupGridPlantPhoto(cache, {
    entity_type: "plant", properties: { name: "L123" }, observations: [
      { source_id: "world-gem-gipt-sites-2026-08", source_record_id: "L12" },
    ],
  }), null);
  assert.equal(lookupGridPlantPhoto(cache, {
    entity_type: "plant", properties: { wikidata: "Q123" }, observations: [
      { source_id: "world-wri-gppd", source_record_id: "GEODB_45", properties: { wikidata_qid: "Q456" } },
    ],
  }), null);
  assert.equal(lookupGridPlantPhoto(cache, {
    entity_type: "substation", properties: { wikidata: "Q123" }, observations: [],
  }), null);
});

test("grid lookup rejects legacy generic cache labels and accepts auditable Commons/license metadata", () => {
  assert.equal(lookupGridPlantPhoto(cache, {
    entity_type: "plant", properties: { wikidata: "Q789" }, observations: [],
  }), null);
  assert.equal(lookupGridPlantPhoto(cache, {
    entity_type: "plant", properties: {}, observations: [
      { source_id: "world-gem-gipt-sites-2026-08", source_record_id: "Llegacy" },
    ],
  }), null);
  const commons = lookupGridPlantPhoto(cache, {
    entity_type: "plant", properties: {}, observations: [
      { source_id: "world-gem-gipt-sites-2026-08", source_record_id: "Lcommons" },
    ],
  });
  assert.equal(commons?.image_url, "https://img.test/commons.jpg");
  assert.equal(lookupGridPlantPhoto(cache, {
    entity_type: "plant", properties: {}, observations: [
      { source_id: "world-gem-gipt-sites-2026-08", source_record_id: "Lpd" },
    ],
  })?.image_url, "https://img.test/pd.jpg");
  assert.equal(lookupGridPlantPhoto(cache, {
    entity_type: "plant", properties: {}, observations: [
      { source_id: "world-gem-gipt-sites-2026-08", source_record_id: "Lgeneric" },
    ],
  }), null);
});

test("cache merge keeps existing photo metadata together when image URLs differ", () => {
  const existing = {
    id: "node/123",
    image_url: "https://tiles.test/existing.jpg",
    image_credit: "Existing credit",
    image_license: "Existing license",
    image_source_url: "https://source.test/existing",
    image_license_url: "https://license.test/existing",
    image_sha1: "a".repeat(40),
  };
  const cacheWithDifferentPhoto: LoadedPlantPhotoCache = {
    entries: {
      "node/123": {
        wikidata: "Q123",
        wikipedia_url: "https://en.wikipedia.org/wiki/Plant",
        image_url: "https://cache.test/new.jpg",
        image_credit: "Cache credit",
        image_license: "CC BY-SA 4.0",
        image_source_url: "https://commons.wikimedia.org/wiki/File:New.jpg",
        image_license_url: "https://creativecommons.org/licenses/by-sa/4.0/",
      },
    },
    mastrIndex: {},
  };

  const merged = mergeOsmPlantWikidataCache(existing, cacheWithDifferentPhoto);
  assert.equal(merged.image_url, existing.image_url);
  assert.equal(merged.image_credit, existing.image_credit);
  assert.equal(merged.image_license, existing.image_license);
  assert.equal(merged.image_source_url, existing.image_source_url);
  assert.equal(merged.image_license_url, existing.image_license_url);
  assert.equal(merged.image_sha1, existing.image_sha1);
  assert.equal(merged.wikidata, "Q123");
  assert.equal(merged.wikipedia_url, "https://en.wikipedia.org/wiki/Plant");
});

test("cache merge replaces orphaned photo metadata as a complete group when selecting its photo", () => {
  const merged = mergeOsmPlantWikidataCache({
    id: "node/123",
    image_credit: "Stale credit",
    image_license: "Stale license",
    image_license_url: "https://license.test/stale",
  }, {
    entries: {
      "node/123": {
        image_url: "https://cache.test/selected.jpg",
        image_credit: "Cache credit",
        image_source_url: "https://commons.wikimedia.org/wiki/File:Selected.jpg",
        image_sha1: "b".repeat(40),
        photo_catalog_qid: "Q789",
      },
    },
    mastrIndex: {},
  });

  assert.equal(merged.image_url, "https://cache.test/selected.jpg");
  assert.equal(merged.image_credit, "Cache credit");
  assert.equal(merged.image_source_url, "https://commons.wikimedia.org/wiki/File:Selected.jpg");
  assert.equal(merged.image_sha1, "b".repeat(40));
  assert.equal(merged.photo_catalog_qid, "Q789");
  assert.equal("image_license" in merged, false);
  assert.equal("image_license_url" in merged, false);
});

test("cache merge fills only missing metadata when tile and cache use the same photo URL", () => {
  const merged = mergeOsmPlantWikidataCache({
    id: "node/123",
    image_url: "https://cache.test/same.jpg",
    image_credit: "Tile credit",
    image_sha1: "c".repeat(40),
  }, {
    entries: {
      "node/123": {
        image_url: "https://cache.test/same.jpg",
        image_credit: "Cache credit",
        image_license: "CC BY 4.0",
        image_source_url: "https://commons.wikimedia.org/wiki/File:Same.jpg",
        image_license_url: "https://creativecommons.org/licenses/by/4.0/",
        image_sha1: "d".repeat(40),
      },
    },
    mastrIndex: {},
  });

  assert.equal(merged.image_url, "https://cache.test/same.jpg");
  assert.equal(merged.image_credit, "Tile credit");
  assert.equal(merged.image_license, "CC BY 4.0");
  assert.equal(merged.image_source_url, "https://commons.wikimedia.org/wiki/File:Same.jpg");
  assert.equal(merged.image_license_url, "https://creativecommons.org/licenses/by/4.0/");
  assert.equal(merged.image_sha1, "c".repeat(40));
});

test("reviewed satellite previews resolve through their exact source record and retain their licence", () => {
  const sourceKey = "world-gem-gipt-sites-2026-08:L1000001";
  const sha1 = "e".repeat(40);
  const satellite = {
    photo_catalog_plant_id: "gem:L1000001", photo_catalog_source_keys: [sourceKey],
    image_provider: "copernicus_sentinel_2_l2a", image_kind: "satellite", image_sha1: sha1,
    image_url: `/data/plant-images-20261017/${sha1}.jpg`,
    image_source_url: "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_29SQB_20260924_0_L2A",
    image_license: "Copernicus Sentinel data licence", image_license_url: "https://cds.climate.copernicus.eu/licences/ec-sentinel",
    image_credit: "Contains modified Copernicus Sentinel data 2026", image_acquired_at: "2026-09-24T11:21:09Z",
  };
  const entity = { entity_type: "plant", properties: {}, observations: [
    { source_id: "world-gem-gipt-sites-2026-08", source_record_id: "L1000001" },
  ] };
  const lookup = (entry = satellite) => lookupGridPlantPhoto({ entries: { [sourceKey]: entry }, mastrIndex: {} }, entity);
  assert.equal(lookup()?.image_url, satellite.image_url);
  assert.equal(lookup({ ...satellite, photo_catalog_source_keys: ["world-gem-gipt-sites-2026-08:Ldifferent"] }), null);
  assert.equal(lookup({ ...satellite, image_credit: "Copernicus" }), null);
  assert.equal(lookup({ ...satellite, image_url: "https://example.test/unverified.jpg" }), null);
  assert.equal(lookupGridPlantPhoto({ entries: { [sourceKey]: satellite }, mastrIndex: {} }, {
    ...entity, properties: { wikidata: "Q999" },
  }), null);
});
