import maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";

let protocol: Protocol | undefined;

/** Thematic and grid maps share MapLibre's single pmtiles:// handler. */
export function basePmtilesProtocol(): Protocol {
  if (!protocol) {
    protocol = new Protocol();
    maplibregl.addProtocol("pmtiles", protocol.tile);
  }
  return protocol;
}
