import assert from "node:assert/strict";
import { test } from "node:test";
import { firebaseGridArchiveReleaseId, firebaseGridArchiveUrl, gridArchiveReleaseId, gridTransportArchiveUrl, immutableGridArchiveUrl } from "./grid-archive-url.ts";
const release = "append-map-append-197-20261015";
const url = `https://firebasestorage.googleapis.com/v0/b/entsomonitor.firebasestorage.app/o/tiles%2Fpower-${release}.pmtiles?alt=media`;
const transport = { kind: "firebase-storage", bucket: "entsomonitor.firebasestorage.app", object: `tiles/power-${release}.pmtiles` };

test("production archive transport maps one immutable flat public object to its canonical Firebase media URL", () => {
  assert.equal(firebaseGridArchiveUrl(release), url);
  assert.equal(gridTransportArchiveUrl(transport, release), url);
  assert.equal(firebaseGridArchiveReleaseId(url), release);
  assert.equal(gridArchiveReleaseId(url), release);
  assert.equal(immutableGridArchiveUrl(url, release), url);
  assert.equal(immutableGridArchiveUrl(url, "another-release"), null);
});

test("untrusted buckets, paths, mutable aliases, descriptor extras and arbitrary queries cannot opt in", () => {
  for (const descriptor of [null, [], {}, { ...transport, kind: "https" }, { ...transport, bucket: "other.appspot.com" },
    { ...transport, object: "tiles/power.pmtiles" }, { ...transport, object: `tiles/power-other.pmtiles` },
    { ...transport, object: `tiles/grid/releases/${release}/power.pmtiles` }, { ...transport, token: "secret" }]) {
    assert.throws(() => gridTransportArchiveUrl(descriptor, release), /invalid_tile_transport/);
  }
  for (const invalid of [url + "&token=secret", url + "&generation=1", url + "&alt=media", url + "#fragment", url.replace("https:", "http:"),
    url.replace("entsomonitor.firebasestorage.app", "foreign.appspot.com"), url.replace("tiles%2F", "other%2F"), url.replace("tiles%2F", "tiles%252F"),
    url.replace("tiles%2F", "tiles%2f"), url.replace("?alt=media", "?token=secret&alt=media"), url.replace("?alt=media", "?alt=media&"),
    url.replace("?alt=media", ""), " " + url, url.replace("https://", "https://user:secret@"), url.replace("googleapis.com", "googleapis.com.evil.test")]) {
    assert.equal(firebaseGridArchiveReleaseId(invalid), undefined, invalid);
    assert.equal(immutableGridArchiveUrl(invalid, release), null, invalid);
    assert.equal(gridArchiveReleaseId(invalid), undefined, invalid);
  }
});

test("queryless local and existing HTTPS archives retain exact release extraction", () => {
  for (const archive of [`http://127.0.0.1:8765/releases/${release}/power.pmtiles`, `https://grid.example/base/releases/${release}/power.pmtiles`]) {
    assert.equal(immutableGridArchiveUrl(archive, release), archive);
    assert.equal(gridArchiveReleaseId(archive), release);
    assert.equal(gridArchiveReleaseId(archive + "?token=value"), undefined);
  }
});
