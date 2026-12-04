import {runOperatorPipeline,type SeriesPoint} from './operator-registry';
import type {ExplorerPipelineStep} from './explorer-types';

/** Process the computed values per campaign; never borrow raw-source slope caches. */
export function applyResultPipeline(points:SeriesPoint[],pipeline:ExplorerPipelineStep[]|undefined,ranges:readonly {start:number;end:number}[]):SeriesPoint[]{
  if(!pipeline?.length)return points;
  return ranges.flatMap(range=>runOperatorPipeline(
    points.filter(point=>point.t>=range.start&&point.t<range.end).map(({t,mw})=>({t,mw})),pipeline));
}
