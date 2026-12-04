import assert from "node:assert/strict";
import test from "node:test";
import { SIDEBAR_MAP_MODES, sidebarRouteContext, sidebarStatisticsExpanded } from "./sidebar-navigation";

test("map routes resolve to one destination, including saved and operator maps", () => {
  for (const [path, mode] of [["/map/appearance", "grid"], ["/europe-flows/editor", "flows"], ["/maps/redispatch", "redispatch"], ["/maps/operator", "plants"], ["/maps/view", "plants"], ["/maps/mine", "plants"]]) {
    const context = sidebarRouteContext(path!);
    assert.equal(context.mapMode, mode);
    assert.equal(context.maps, true);
    assert.equal(context.data, false);
  }
  assert.equal(new Set(SIDEBAR_MAP_MODES.map(mode => mode.icon)).size, SIDEBAR_MAP_MODES.length);
});

test("section defaults distinguish statistics from analysis and account pages", () => {
  assert.equal(sidebarRouteContext("/statistics/generation/solar").data, true);
  for (const path of ["/dashboard", "/analytics", "/account", "/mapmaker", "/statistics-other"]) {
    assert.equal(sidebarRouteContext(path).data, false);
    assert.equal(sidebarRouteContext(path).maps, false);
  }
});

test("only statistics expand by route; explicit collapse still works on the current page", () => {
  const initial = { pathname: "" };
  for (const path of ["/dashboard", "/map", "/maps/templates", "/analytics"]) assert.equal(sidebarStatisticsExpanded(path, initial), false);
  assert.equal(sidebarStatisticsExpanded("/statistics/market/day-ahead-price", initial), true);
  const collapsed = { pathname: "/statistics", data: false };
  assert.equal(sidebarStatisticsExpanded("/statistics", collapsed), false);
  assert.equal(sidebarStatisticsExpanded("/statistics/generation", collapsed), true);
  assert.equal(sidebarStatisticsExpanded("/dashboard", { pathname: "/dashboard", data: true }), true);
});
