declare module "vt-pbf" {
  export type WritableFeature = {
    id?: number;
    type: number;
    properties: Record<string, unknown>;
    loadGeometry(): { x: number; y: number }[][];
  };
  export type WritableLayer = {
    name: string;
    version?: number;
    extent: number;
    length: number;
    feature(index: number): WritableFeature;
  };
  export function fromVectorTileJs(tile: { layers: Record<string, WritableLayer> }): Uint8Array;
}
