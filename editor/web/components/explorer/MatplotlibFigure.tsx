"use client";
import { displayNumber as num } from "@/lib/explorer-number-format";
import {useEffect,useMemo,useRef,useState, type RefObject, type PointerEvent} from "react";

type View = [number,number,number,number];
type Pair = [number,number];
type Row = Record<string,number|null>;
type Point = {x:number;y:number;z?:number;t:number};
type Spec = {mode:string; rows?:Row[]; points?:Point[]; domain?:Pair|number[]; series?:{key:string;label:string;unit:string}[]; labels?:string[]; [key:string]:unknown};
type Geometry = {box:View;x:Pair;y:Pair;projected?:Pair[]};
type Frame = Geometry & {url:string;spec:Spec;body:string};
const home:View=[0,1,0,1];

const date=new Intl.DateTimeFormat("de-DE",{timeZone:"UTC",dateStyle:"short",timeStyle:"short"});
const mix=(lo:number,hi:number,f:number)=>lo+(hi-lo)*f;

async function request(body:string, format:string, signal?:AbortSignal) {
  const response=await fetch("/render/"+format,{method:"POST",headers:{"Content-Type":"application/json"},body,signal});
  if(!response.ok) throw new Error("Matplotlib-Fehler "+response.status);
  return response;
}
export async function renderFigure(body:string, format:"svg"|"png", signal?:AbortSignal) {
  return (await request(body,format,signal)).blob();
}

export default function MatplotlibFigure({spec,exportSpec,formatTime}:{spec:Spec;exportSpec:RefObject<string|null>;formatTime:(t:number)=>string}) {
  const box=useRef<HTMLDivElement>(null),img=useRef<HTMLImageElement>(null);
  const [width,setWidth]=useState(0),[angle,setAngle]=useState(-60),[elevation,setElevation]=useState(25);
  const [frame,setFrame]=useState<Frame|null>(null),[error,setError]=useState("");
  const [tool,setTool]=useState<"pan"|"rect">("pan"),[inspect,setInspect]=useState(true);
  const [tip,setTip]=useState<{x:number;y:number;text:string[]}|null>(null);
  const [rect,setRect]=useState<number[]|null>(null);
  const drag=useRef<{x:number;y:number;u:number;v:number;view:View}|null>(null);
  const [history,setHistory]=useState({views:[home],index:0});
  const view=history.views[history.index];
  function commit(next:View) {
    if(!next.every(Number.isFinite)||next[1]-next[0]<1e-7||next[3]-next[2]<1e-7)return;
    setHistory(h=>{const views=[...h.views.slice(0,h.index+1),next].slice(-60);return {views,index:views.length-1}});
    setTip(null);
  }
  function zoom(u:number,v:number,f:number) {
    const x=mix(view[0],view[1],u),y=mix(view[2],view[3],v);
    commit([x+(view[0]-x)*f,x+(view[1]-x)*f,y+(view[2]-y)*f,y+(view[3]-y)*f]);
  }
  const key=JSON.stringify([spec.mode,spec.domain,spec.labels,spec.series?.map(s=>s.key)]);
  useEffect(()=>{setHistory({views:[home],index:0});setTip(null);setRect(null);drag.current=null},[key]);
  const body=useMemo(()=>{
    const domain=spec.domain;
    const ticks=domain?Array.from({length:6},(_,i)=>{const t=mix(domain[0],domain[1],mix(view[0],view[1],i/5));return [t,formatTime(t)]}):undefined;
    return JSON.stringify({...spec,ticks,width,angle,elevation,view});
  },[spec,width,angle,elevation,view,formatTime]);
  useEffect(()=>{if(!box.current)return;const observer=new ResizeObserver(([e])=>setWidth(Math.round(e.contentRect.width)));observer.observe(box.current);return ()=>observer.disconnect()},[]);
  useEffect(()=>()=>{if(frame)URL.revokeObjectURL(frame.url)},[frame]);
  useEffect(()=>{
    exportSpec.current=frame?.body??null;
    return ()=>{exportSpec.current=null};
  },[frame,exportSpec]);
  useEffect(()=>{
    if(!width)return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      let url="";
      try{
        const data=await (await request(body,"interactive",controller.signal)).json();
        url=URL.createObjectURL(new Blob([data.svg],{type:"image/svg+xml"}));
        const image=new Image();image.src=url;await image.decode();
        if(!controller.signal.aborted){setFrame({box:data.box,x:data.x,y:data.y,projected:data.projected,url,spec,body});url="";setError("");setTip(null)}
      }catch(err){if(!controller.signal.aborted)setError(String(err))}
      finally{if(url)URL.revokeObjectURL(url)}
    },100);
    return ()=>{clearTimeout(timer);controller.abort()};
    // The serialized body includes the complete plotted spec.
  },[body,width]);
  function coords(cx:number,cy:number){
    const image=img.current;if(!image||!frame||!image.naturalWidth)return null;
    const r=image.getBoundingClientRect(),scale=Math.min(r.width/image.naturalWidth,r.height/image.naturalHeight);
    const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
    const x=cx-r.left,y=cy-r.top;
    const fx=(x-(r.width-w)/2)/w,fy=(y-(r.height-h)/2)/h;
    const [left,top,bw,bh]=frame.box;
    const u=(fx-left)/bw,v=1-(fy-top)/bh;
    return {x,y,u,v,fx,fy,w,h,inside:u>=0&&u<=1&&v>=0&&v<=1};
  }
  const wheel=useRef<(e:WheelEvent)=>void>(()=>{});
  wheel.current=e=>{const c=coords(e.clientX,e.clientY);if(!c?.inside)return;e.preventDefault();zoom(c.u,c.v,Math.exp(Math.max(-1,Math.min(1,e.deltaY*(e.deltaMode?16:1)*.002))))};
  useEffect(()=>{const node=box.current;if(!node)return;const handle=(e:WheelEvent)=>wheel.current(e);node.addEventListener("wheel",handle,{passive:false});return ()=>node.removeEventListener("wheel",handle)},[]);
  function move(e:PointerEvent<HTMLDivElement>){
    const c=coords(e.clientX,e.clientY);if(!c||!frame)return;
    if(drag.current){if(tool==="rect")setRect([drag.current.x,drag.current.y,c.x,c.y]);return}
    if(!inspect||!c.inside){setTip(null);return}
    const data=frame.spec; let text:string[]=[];
    if(data.rows?.length){
      const target=mix(...frame.x,c.u);
      const row=data.rows.reduce((a,b)=>Math.abs(Number(a.t)-target)<=Math.abs(Number(b.t)-target)?a:b);
      if(Number(row.t)<frame.x[0]||Number(row.t)>frame.x[1]){setTip(null);return}
      text=[data.mode==="time"?date.format(Number(row.t))+" UTC":formatTime(Number(row.t)),...(data.series??[]).map(s=>s.label+": "+(row[s.key]==null?"—":num.format(Number(row[s.key])))+" "+s.unit)];
    }else if(data.points){
      let nearest:Point|undefined,best=16**2;
      data.points.forEach((p,i)=>{
        const uv=frame.projected?.[i];
        const dx=uv?(uv[0]-c.fx)*c.w:((p.x-frame.x[0])/(frame.x[1]-frame.x[0])-c.u)*frame.box[2]*c.w;
        const dy=uv?(uv[1]-c.fy)*c.h:((p.y-frame.y[0])/(frame.y[1]-frame.y[0])-c.v)*frame.box[3]*c.h;
        if(dx*dx+dy*dy<best){nearest=p;best=dx*dx+dy*dy}
      });
      if(nearest){const p=nearest;text=[date.format(p.t)+" UTC",...(data.labels??[]).map((l,i)=>l+": "+num.format([p.x,p.y,p.z??0][i]))]}
    }
    setTip(text.length?{x:c.x,y:c.y,text}:null);
  }
  function release(e:PointerEvent<HTMLDivElement>){
    const d=drag.current,c=coords(e.clientX,e.clientY);drag.current=null;setRect(null);
    if(!d||!c||Math.hypot(c.x-d.x,c.y-d.y)<5)return;
    const [l,r,b,t]=d.view;
    if(tool==="rect"){
      if(Math.abs(c.x-d.x)<5||Math.abs(c.y-d.y)<5)return;
      commit([mix(l,r,Math.min(d.u,c.u)),mix(l,r,Math.max(d.u,c.u)),mix(b,t,Math.min(d.v,c.v)),mix(b,t,Math.max(d.v,c.v))]);
    }else{
      const dx=(d.u-c.u)*(r-l),dy=(d.v-c.v)*(t-b);commit([l+dx,r+dx,b+dy,t+dy]);
    }
  }
  const button=(label:string,action:()=>void,disabled=false,pressed?:boolean)=><button type="button" className="pm-btn" aria-pressed={pressed} disabled={disabled} onClick={action} style={{fontWeight:pressed?700:400,opacity:disabled?.45:1}}>{label}</button>;
  return <div ref={box} className="w-full min-w-0">
    <div role="toolbar" aria-label="Diagrammwerkzeuge" className="flex flex-wrap gap-1">
      {button("Gesamtansicht",()=>{commit(home);setAngle(-60);setElevation(25)})}
      {button("Zurück",()=>setHistory(h=>({...h,index:h.index-1})),history.index===0)}
      {button("Vor",()=>setHistory(h=>({...h,index:h.index+1})),history.index===history.views.length-1)}
      {button("Verschieben",()=>setTool("pan"),false,tool==="pan")}
      {button("Zoomrahmen",()=>setTool("rect"),false,tool==="rect")}
      {button("−",()=>zoom(.5,.5,1.4))}{button("+",()=>zoom(.5,.5,1/1.4))}
      {button("Messwerte",()=>{setInspect(!inspect);setTip(null)},false,inspect)}
    </div>
    {spec.mode==="xyz" && <div className="flex flex-wrap gap-4 text-xs"><label>Drehwinkel <input type="range" min="-180" max="180" value={angle} onChange={e=>setAngle(+e.target.value)}/></label><label>Neigung <input type="range" min="-85" max="85" value={elevation} onChange={e=>setElevation(+e.target.value)}/></label></div>}
    <div style={{position:"relative",height:"min(460px,62vh)",touchAction:"none",cursor:tool==="pan"?"grab":"crosshair",userSelect:"none",overflow:"hidden"}}
      onPointerDown={e=>{const c=coords(e.clientX,e.clientY);if(e.button!==0||!c?.inside)return;drag.current={...c,view};e.currentTarget.setPointerCapture(e.pointerId);setTip(null)}}
      onPointerMove={move} onPointerUp={release} onPointerCancel={()=>{drag.current=null;setRect(null)}} onPointerLeave={()=>setTip(null)} onDoubleClick={()=>commit(home)}>
      {frame?<img ref={img} draggable={false} src={frame.url} alt="Matplotlib-Diagramm der gewählten Datenreihen" style={{width:"100%",height:"100%",objectFit:"contain"}}/>:<p role="status">{error||"Diagramm wird gezeichnet …"}</p>}
      {rect&&<div style={{position:"absolute",pointerEvents:"none",border:"1px solid #27695f",background:"#27695f22",left:Math.min(rect[0],rect[2]),top:Math.min(rect[1],rect[3]),width:Math.abs(rect[2]-rect[0]),height:Math.abs(rect[3]-rect[1])}}/>}
      {tip&&<div role="tooltip" style={{position:"absolute",pointerEvents:"none",left:tip.x,top:tip.y,transform:"translate("+ (tip.x>width/2?"calc(-100% - 10px)":"10px") +","+ (tip.y>200?"calc(-100% - 8px)":"8px") +")",background:"#fff",color:"#20342e",border:"1px solid #bcc9c4",borderRadius:5,padding:"7px 10px",fontSize:12}}>{tip.text.map((line,i)=><div key={i}>{line}</div>)}</div>}
    </div>
    {frame&&error&&<p role="alert">{error}</p>}
  </div>;
}
