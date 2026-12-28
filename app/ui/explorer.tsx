import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ScenarioState, Theme } from "../retirement-dashboard";
import { clamp, money, preciseReturn } from "./format";
import { MAX_FLAT_SPEND, sharedPageUrl } from "./scenario";

export type ExplorerPanel = "studio" | "cashflow" | "returns" | "map" | "trade";
export const EXPLORER_PANELS: { key: ExplorerPanel; label: string; copy: string }[] = [
  {key:"studio",label:"Visual studio",copy:"Six illustrations of the same plan. Change the illustration or inspect an age without changing your assumptions."},
  {key:"cashflow",label:"Income by year",copy:"See pension income, portfolio draws, funded spending and any shortfall year by year."},
  {key:"returns",label:"Return comparison",copy:"Compare real-return paths with the same pension election and spending. This is sensitivity analysis, not a probability forecast."},
  {key:"map",label:"How it fits together",copy:"Follow the pension, investment pools, objectives and retirement milestones."},
];
export function VisualExplorerPanel({scenario, theme, panel, view, onSpend, onView}: {
  scenario: ScenarioState; theme: Theme; panel: ExplorerPanel; view: string;
  onSpend: (value:number)=>void; onView: (value:string)=>void;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [height,setHeight]=useState(900);
  const [ready,setReady]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const [source]=useState(()=>sharedPageUrl(`atlas.html?embedded=1&panel=${panel}&view=${view}`,scenario,theme));
  const sendScenario=()=>frameRef.current?.contentWindow?.postMessage({channel:"retirement-explorer-v1",type:"scenario",scenario,theme},window.location.origin);
  useLayoutEffect(()=>{
    const receive=(event:MessageEvent)=>{
      if(event.origin!==window.location.origin || event.source!==frameRef.current?.contentWindow || event.data?.channel!=="retirement-explorer-v1")return;
      const data=event.data;
      if(data.type==="ready"){setReady(true);sendScenario();}
      if(data.type==="close-focus")setExpanded(false);
      if(data.type==="height" && Number.isFinite(data.height))setHeight(clamp(Math.ceil(data.height),240,14000));
      if(data.type==="spend" && Number.isFinite(data.spend))onSpend(clamp(data.spend,76000,MAX_FLAT_SPEND));
      if(data.type==="view" && ["horizon","river","orbit","waterfall","sunburst","table"].includes(data.view))onView(data.view);
    };
    window.addEventListener("message",receive);
    sendScenario();
    return()=>window.removeEventListener("message",receive);
  },[scenario,theme,onSpend,onView]);
  useEffect(()=>{
    if(!expanded)return;
    const previous=document.body.style.overflow;
    document.body.style.overflow="hidden";
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape")setExpanded(false);};
    window.addEventListener("keydown",escape);
    return()=>{document.body.style.overflow=previous;window.removeEventListener("keydown",escape);};
  },[expanded]);
  return <section className={`integrated-explorer ${expanded?"expanded":""}`} aria-label="Interactive plan explorer">
    <div className="explorer-frame-toolbar"><span>{ready?"Uses your active Command Centre plan":"Loading the interactive view…"}<br/><b>Rail {scenario.rail} · {scenario.rail==="A"?"March control":scenario.pssElection==="100"?"100% pension":scenario.pssElection} · {money(scenario.spend)}/yr · {preciseReturn(scenario.realReturn)} real return · target age {scenario.targetAge}</b></span><button className="secondary" type="button" aria-pressed={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?"Close focus view":"Focus view"}</button></div>
    <iframe ref={frameRef} src={source} title={`Retirement ${panel==="studio"?"six-view visual studio":panel}`} style={{height}} inert={!ready} aria-busy={!ready} onLoad={sendScenario} />
    {!ready && <p className="explorer-loading">Your scenario is being applied. If this stays here, <button type="button" className="secondary" onClick={()=>{const frame=frameRef.current;if(frame)frame.src=source;}}>retry the view</button>.</p>}
  </section>;
}
