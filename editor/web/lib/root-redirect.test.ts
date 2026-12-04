import assert from "node:assert/strict";
import test from "node:test";

import {
  appendSearchToPath,
  ROOT_REDIRECT_DESTINATION,
} from "./root-redirect.ts";

test("appendSearchToPath returns bare destination when search is empty", () => {
  assert.equal(appendSearchToPath(ROOT_REDIRECT_DESTINATION, ""), "/dashboard");
  assert.equal(appendSearchToPath(ROOT_REDIRECT_DESTINATION, "?"), "/dashboard");
});

test("appendSearchToPath preserves UTM query string", () => {
  const search = "?utm_source=instagram&utm_medium=social&utm_campaign=exp_soc_01&utm_content=before";
  assert.equal(
    appendSearchToPath(ROOT_REDIRECT_DESTINATION, search),
    `/dashboard${search}`,
  );
});

test("appendSearchToPath preserves multiple query params", () => {
  const search = "?utm_source=a&gclid=123";
  assert.equal(
    appendSearchToPath(ROOT_REDIRECT_DESTINATION, search),
    `/dashboard${search}`,
  );
});

test("appendSearchToPath normalizes search without leading question mark", () => {
  assert.equal(
    appendSearchToPath(ROOT_REDIRECT_DESTINATION, "utm_source=a"),
    "/dashboard?utm_source=a",
  );
});

test("appendSearchToPath rejects open-redirect attempts", () => {
  assert.equal(
    appendSearchToPath(ROOT_REDIRECT_DESTINATION, "//evil.com"),
    "/dashboard",
  );
  assert.equal(
    appendSearchToPath(ROOT_REDIRECT_DESTINATION, "/\\evil"),
    "/dashboard",
  );
});

test("appendSearchToPath always targets /dashboard", () => {
  const target = appendSearchToPath(
    ROOT_REDIRECT_DESTINATION,
    "?utm_source=dev&utm_medium=test",
  );
  assert.ok(target.startsWith("/dashboard"));
  assert.ok(!target.startsWith("http"));
});
