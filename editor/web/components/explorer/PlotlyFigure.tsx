"use client";
import { displayNumber, plotNumberFormat } from "@/lib/explorer-number-format";
import { plotlySeriesRows, type PlotRow } from "@/lib/plotly-series-rows";
import { buildDiurnalSamples, type DiurnalPeriod } from "@/lib/explorer-diurnal";
import {useEffect, useRef, useState, type RefObject} from "react";
import type * as Plotly from "plotly.js";

declare global { interface Window { Plotly: typeof Plotly } }
type Series = {key:string; label:string; unit:string; color:string};
type Point = {x:number; y:number; z?:number; t:number};
type Range = [number,number];
type Spec = {
  mode:string; type?:string; rows?:PlotRow[]; domain?:Range;
  series?:Series[]; median?:boolean; bands?:number[]; period?:string;
  showPoints?:boolean;
  sampleRows?:PlotRow[];
  points?:Point[]; labels?:string[]; fits?:{x:number;y:number}[][]; curve?:boolean;
  grid?:{xGrid:number[];yGrid:number[];zGrid:number[][]};
  ranges?:{xDomain:Range;yDomain:Range;zDomain?:Range};
};
type Trace = Partial<Plotly.PlotData>;
const config:Partial<Plotly.Config> = {responsive:true,displayModeBar:true,displaylogo:false,scrollZoom:true,locale:"de",doubleClick:"reset+autosize"};
const axis = {gridcolor:"#dce3e0",zerolinecolor:"#b9c6c1",automargin:true};
const numericAxis = {...axis,tickformat:plotNumberFormat,hoverformat:plotNumberFormat};
const stamp = (ms:number) => new Date(ms).toISOString().replace("T"," ").slice(0,16)+" UTC";

let plotlyReady: Promise<void> | undefined;
function loadPlotly(): Promise<void> {
  if (!plotlyReady) {
    const loadScript = (src: string) => new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Plotly konnte nicht geladen werden."));
      document.head.appendChild(script);
    });
    plotlyReady = (window.Plotly ? Promise.resolve() : loadScript("/vendor/plotly.min.js"))
      .then(() => loadScript("/vendor/plotly-locale-de.js").catch(() => undefined))
      .catch(error => { plotlyReady = undefined; throw error; });
  }
  return plotlyReady;
}

type Coordinate = "x" | "y" | "z";


function pearson(points: Point[], a: Coordinate, b: Coordinate): number | null {
  if (points.length < 2) return null;
  let meanA=0, meanB=0, sumAA=0, sumBB=0, sumAB=0;
  // Online centred sums avoid subtracting two nearly equal raw second moments.
  for (const [i,point] of points.entries()) {
    const x=point[a], y=point[b];
    if (x==null || y==null || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const dx=x-meanA, dy=y-meanB;
    meanA+=dx/(i+1);
    meanB+=dy/(i+1);
    sumAA+=dx*(x-meanA);
    sumBB+=dy*(y-meanB);
    sumAB+=dx*(y-meanB);
  }
  if (sumAA<=0 || sumBB<=0) return null;
  return Math.max(-1, Math.min(1, sumAB / Math.sqrt(sumAA*sumBB)));
}

function figure(spec:Spec, formatTime:(t:number)=>string) {
  const traces:Trace[]=[];
  const layout:Partial<Plotly.Layout>={
    autosize:true,margin:{l:65,r:35,b:55,t:35},paper_bgcolor:"#fff",plot_bgcolor:"#fff",
    font:{family:"Geist, Arial, sans-serif",color:"#263b36",size:12},showlegend:false,
    uirevision:JSON.stringify([spec.mode,spec.period,spec.domain,spec.labels,spec.series?.map(s=>s.key),spec.ranges]),
  };
  if(spec.mode==="xy"||spec.mode==="xyz"){
    const points=spec.points??[], labels=spec.labels??[], ranges=spec.ranges;
    const pairs: [Coordinate,Coordinate][] = spec.mode==="xyz" ? [["x","y"],["x","z"],["y","z"]] : [["x","y"]];
    const statistics=pairs.map(([a,b])=>{
      const r=pearson(points,a,b);
      return "r("+a+", "+b+") = "+(r===null?"nicht definiert":displayNumber.format(r));
    });
    layout.margin={...layout.margin,b:90};
    layout.annotations=[{xref:"paper",yref:"paper",x:0,y:0,yshift:-58,xanchor:"left",yanchor:"top",showarrow:false,
      text:"Pearson · "+statistics.join("    ·    ")+"    ·    n = "+points.length.toLocaleString("de-DE"),
      font:{size:12,color:"#344d45"}}];
    const axes=labels.map((text,i)=>({...numericAxis,title:{text},range:[ranges?.xDomain,ranges?.yDomain,ranges?.zDomain][i]}));
    const cloud:Trace={type:"scatter",mode:"markers",x:points.map(p=>p.x),y:points.map(p=>p.y),
      text:points.map(p=>stamp(p.t)),marker:{color:"#326c62",size:5,opacity:.6},name:"Messwerte",
      hovertemplate:"%{text}<br>"+labels[0]+": %{x:"+plotNumberFormat+"}<br>"+labels[1]+": %{y:"+plotNumberFormat+"}"+(spec.mode==="xyz"?"<br>"+labels[2]+": %{z:"+plotNumberFormat+"}":"")+"<extra></extra>"};
    if(spec.mode==="xyz"&&spec.grid){
      traces.push({type:"surface",x:spec.grid.xGrid,y:spec.grid.yGrid,z:spec.grid.zGrid,
        colorscale:[[0,"#becfc7"],[1,"#397969"]],opacity:.55,showscale:false,hoverinfo:"skip"} as Trace);
      traces.push({...cloud,type:"scatter3d",z:points.map(p=>p.z!),marker:{...cloud.marker,size:3}});
      layout.scene={xaxis:axes[0],yaxis:axes[1],zaxis:axes[2],dragmode:"orbit"};
    }else{
      traces.push(cloud);
      for(const line of spec.fits??[])traces.push({type:"scatter",mode:"lines",name:"Ausgleichskurve",x:line.map(p=>p.x),y:line.map(p=>p.y),line:{color:"#a45539",dash:spec.curve?"dash":"solid"}});
      layout.xaxis=axes[0];layout.yaxis=axes[1];
    }
    return {traces,layout};
  }
  const input=spec.rows??[];
  const rows=spec.mode==="time" ? input.flatMap((row,i) =>
    i && Number(row.t)-Number(input[i-1].t)>900000
      ? [{t:Number(input[i-1].t)+900000} as PlotRow,row] : [row]) : input;
  const series=spec.series??[],units=[...new Set(series.map(s=>s.unit))];
  const profile=spec.mode==="diurnal";
  const domain=spec.domain;
  layout.hovermode=profile&&spec.showPoints?"closest":"x unified";layout.barmode="group";
  layout.xaxis={...axis,type:profile?"linear":"date",
    range:domain?.map(t=>profile?t:new Date(t).toISOString()),
    showticklabels:true,ticks:"outside",
    domain:[0,1-Math.min(.32,Math.max(0,units.length-2)*.07)],
    title:{text:profile?(spec.period==="week"?"Wochentag":spec.period==="month"?"Tag im Monat":"Uhrzeit"):"Zeit (UTC)"}};
  if(profile && domain){
    const step=spec.period==="week"?86400000:spec.period==="month"?5*86400000:4*3600000;
    const count=Math.floor((domain[1]-domain[0])/step)+1;
    const labels=Array.from({length:count},(_,i)=>domain[0]+step*i);
    const ticktext=labels.map((t,i)=>spec.period==="day"&&i===count-1?"24:00":formatTime(t));
    Object.assign(layout.xaxis,{tickmode:"array",tickvals:labels,ticktext});
  }
  units.forEach((unit,i)=>{
    const id=i===0?"yaxis":"yaxis"+(i+1);
    Object.assign(layout,{[id]:{...numericAxis,title:{text:unit},...(i?{overlaying:"y",side:"right",anchor:"free",autoshift:true,position:layout.xaxis!.domain![1],showgrid:false}:{})}});
  });
  for(const s of series){
    const channelRows=plotlySeriesRows(rows,s.key);
    const timestamps=channelRows.map(row=>Number(row.t));
    const x=timestamps.map(t=>profile?t:new Date(t).toISOString());
    const values=(key:string)=>channelRows.map(row=>row[key]??null);
    const times=timestamps.map(t=>profile?formatTime(t):stamp(t));
    const index=units.indexOf(s.unit);
    const yaxis=index?"y"+(index+1):"y";
    const line={color:s.color,width:1.6};
    for(const pct of [...(spec.bands??[])].sort((a,b)=>b-a)){
      const band={type:"scatter",mode:"lines",x,yaxis,hoverinfo:"skip",showlegend:false,line:{width:0}} as Trace;
      traces.push({...band,y:values(s.key+"_ci"+pct+"_lo")},{...band,y:values(s.key+"_ci"+pct+"_hi"),fill:"tonexty",fillcolor:s.color+"22"});
    }
    if(profile&&spec.showPoints){
      const samples=buildDiurnalSamples(spec.sampleRows??[],s.key,(spec.period??"day") as DiurnalPeriod);
      traces.push({type:"scattergl",mode:"markers",x:samples.map(p=>p.t),y:samples.map(p=>p.value),yaxis,
        name:s.label+" · Einzelwerte",showlegend:false,marker:{color:s.color,size:3,opacity:.2},
        text:samples.map(p=>stamp(p.sourceTime)),
        hovertemplate:"%{text}<br>"+s.label+": %{y:"+plotNumberFormat+"} "+s.unit+"<extra></extra>"});
    }
    const bar=spec.type==="bar";
    const mode="lines";
    traces.push({type:bar?"bar":"scatter",mode,x,y:values(s.key),yaxis,name:s.label,line,marker:{color:s.color,size:4},
      text:times,hovertemplate:"%{text}<br>"+s.label+": %{y:"+plotNumberFormat+"} "+s.unit+"<extra></extra>",
      ...(spec.type==="area"?{fill:"tozeroy"}:spec.type==="stack"?{stackgroup:"stack"+index}:{})});
    if(spec.median)traces.push({type:"scatter",mode,x,y:values(s.key+"_median"),yaxis,name:s.label+" · Median",line:{...line,dash:"dash"},marker:{color:s.color,size:4}});
  }
  return {traces,layout};
}

export default function PlotlyFigure({spec,formatTime,plotRef,onExportPng}:{onExportPng:()=>void;spec:Spec;formatTime:(t:number)=>string;plotRef:RefObject<HTMLDivElement|null>}) {
  const host=useRef<HTMLDivElement>(null);
  const pngAction=useRef(onExportPng);
  useEffect(()=>{pngAction.current=onExportPng},[onExportPng]);
  const [ready,setReady]=useState(false),[error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    loadPlotly().then(()=>{if(active)setReady(true)}).catch(e=>{if(active)setError(String(e))});
    return ()=>{active=false};
  },[]);
  useEffect(()=>{
    const el=host.current;if(!el||!ready)return;
    const observer=new ResizeObserver(()=>{if(el.classList.contains("js-plotly-plot"))window.Plotly.Plots.resize(el)});
    observer.observe(el);plotRef.current=el;
    return ()=>{observer.disconnect();window.Plotly.purge(el);plotRef.current=null};
  },[plotRef,ready]);
  useEffect(()=>{
    if(!host.current||!ready)return;
    let active=true;
    const {traces,layout}=figure(spec,formatTime);
    window.Plotly.react(host.current,traces,layout,{
      ...config,
      modeBarButtonsToRemove:["toImage"],
      modeBarButtonsToAdd:[{name:"Als PNG exportieren",icon:window.Plotly.Icons.camera,click:()=>pngAction.current()}],
    }).then(()=>{if(active)setError("")}).catch(e=>{if(active)setError(String(e))});
    return ()=>{active=false};
  },[ready,spec,formatTime]);
  return <div className="w-full min-w-0">
    <div ref={host} aria-label="Interaktives Plotly-Diagramm" style={{width:"100%",height:"min(540px,65vh)",minHeight:320}}/>
    {error&&<p role="alert">{error}</p>}
  </div>;
}
