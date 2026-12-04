import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  extractStandLine,
  extractTitle,
  isIsoDate,
  parseMorningFilename,
} from "@/lib/morning/parse";
import {
  listMorningPackageDates,
  loadLatestMorningPackage,
  loadMorningPackage,
  resolveMorningDataSource,
} from "@/lib/morning/load-morning-packages";

const FIXTURE_MD = `# Dein Morgen-Paket — Sonntag, 2. August 2026

**Stand:** 2026-08-02 ~06:51 CEST · **Task:** T-949

## TL;DR

Gestern schlecht, heute ok.
`;

test("parseMorningFilename extracts ISO date from USER_MORNING file", () => {
  assert.equal(parseMorningFilename("USER_MORNING_2026-08-02.md"), "2026-08-02");
  assert.equal(parseMorningFilename("USER_MORNING_bad.md"), null);
  assert.equal(parseMorningFilename("2026-08-02.json"), null);
});

test("isIsoDate accepts YYYY-MM-DD only", () => {
  assert.equal(isIsoDate("2026-08-02"), true);
  assert.equal(isIsoDate("2026-8-2"), false);
  assert.equal(isIsoDate("not-a-date"), false);
});

test("extractStandLine and extractTitle parse morning markdown header", () => {
  assert.equal(extractStandLine(FIXTURE_MD), "2026-08-02 ~06:51 CEST · **Task:** T-949");
  assert.equal(extractTitle(FIXTURE_MD), "Dein Morgen-Paket — Sonntag, 2. August 2026");
  assert.equal(extractStandLine("no stand here"), null);
});

test("resolveMorningDataSource falls back to fixtures when pipeline dir empty", () => {
  const prev = process.env.MORNING_DATA_DIR;
  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "morning-empty-"));
  process.env.MORNING_DATA_DIR = emptyDir;
  try {
    const { source, dir } = resolveMorningDataSource();
    assert.equal(source, "fixtures");
    assert.ok(dir.endsWith(path.join("fixtures", "morning")));
  } finally {
    if (prev === undefined) delete process.env.MORNING_DATA_DIR;
    else process.env.MORNING_DATA_DIR = prev;
    fs.rmSync(emptyDir, { recursive: true, force: true });
  }
});

test("loadLatestMorningPackage picks newest fixture date", () => {
  const prev = process.env.MORNING_DATA_DIR;
  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "morning-empty-"));
  process.env.MORNING_DATA_DIR = emptyDir;
  try {
    const dates = listMorningPackageDates();
    assert.ok(dates.length >= 1);
    assert.equal(dates[0], "2026-08-02");

    const latest = loadLatestMorningPackage();
    assert.ok(latest);
    assert.equal(latest!.date, "2026-08-02");
    assert.ok(latest!.markdown.includes("TL;DR"));
    assert.ok(latest!.stand?.includes("2026-08-02"));

    const pkg = loadMorningPackage("2026-08-02");
    assert.ok(pkg);
    assert.equal(pkg!.title, "Dein Morgen-Paket — Sonntag, 2. August 2026");
  } finally {
    if (prev === undefined) delete process.env.MORNING_DATA_DIR;
    else process.env.MORNING_DATA_DIR = prev;
    fs.rmSync(emptyDir, { recursive: true, force: true });
  }
});

test("loadMorningPackage returns null for unknown date", () => {
  assert.equal(loadMorningPackage("1999-01-01"), null);
  assert.equal(loadMorningPackage("not-a-date"), null);
});
