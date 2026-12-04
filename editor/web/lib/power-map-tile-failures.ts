type TileAbortEvent = {
  type: string;
  sourceId?: string;
  tile?: {
    aborted?: boolean;
    tileID?: { key?: string | number };
  };
};

/** Retire only a failed tile that MapLibre explicitly removed/aborted.
 *
 * MapLibre 4.7 marks a tile aborted when removing it from the source pyramid,
 * then emits the public sourcedataabort event with that tile. This is no proof
 * of a successful request: other failed tiles and source-level errors remain.
 * In particular, idle/areTilesLoaded cannot prove recovery, because MapLibre
 * counts tiles in the "errored" state as loaded too.
 */
export function retireAbortedTileFailure(
  failures: Map<string, Set<string>>,
  event: TileAbortEvent,
): boolean {
  if (event.type !== "sourcedataabort" || event.tile?.aborted !== true || !event.sourceId) return false;
  const key = event.tile.tileID?.key;
  if (key === undefined) return false;
  const sourceFailures = failures.get(event.sourceId);
  if (!sourceFailures?.delete(String(key))) return false;
  if (sourceFailures.size === 0) failures.delete(event.sourceId);
  return true;
}
