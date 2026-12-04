import maplibregl from "maplibre-gl";
import { basePmtilesProtocol } from "./base-pmtiles-protocol";
import { createPmtilesHeaderPrewarmer } from "@/lib/power-map-pmtiles";
import { createPowerMapTileProtocol } from "@/lib/power-map-zoom-tiles";
import { createPowerMapElectricalTileProtocol } from "@/lib/power-map-electrical-tiles";
import { createPowerMapReleaseTileProtocol } from "@/lib/power-map-release-protocol";
import { getGridDataBaseUrl, type GridRelease } from "@/lib/grid-data";

let prewarmPmtilesHeader: ReturnType<typeof createPmtilesHeaderPrewarmer> | null = null;
let releasePmtilesProtocol: ReturnType<typeof createPowerMapReleaseTileProtocol> | null = null;

export function ensurePmtilesProtocol(release?: GridRelease) {
  if (!prewarmPmtilesHeader) {
    const protocol = basePmtilesProtocol();
    if (getGridDataBaseUrl()) {
      releasePmtilesProtocol = createPowerMapReleaseTileProtocol(protocol,
        createPowerMapElectricalTileProtocol(createPowerMapTileProtocol(protocol, { pointSymbols: true })));
    }
    maplibregl.addProtocol("pmtiles", releasePmtilesProtocol?.tile ?? protocol.tile);
    prewarmPmtilesHeader = createPmtilesHeaderPrewarmer(protocol);
  }
  if (release) releasePmtilesProtocol?.registerRelease(release);
  return prewarmPmtilesHeader;
}
