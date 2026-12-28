/* ========== CHART DEFAULTS ========== */
function getThemeColors(){
  const cs=getComputedStyle(document.documentElement);
  const g=k=>cs.getPropertyValue(k).trim();
  return{text:g("--text"),muted:g("--muted"),grid:g("--gridLine"),
    poolA:g("--poolA"),poolB:g("--poolB"),poolC:g("--poolC"),
    total:g("--total"),pension:g("--pension"),acc:g("--acc"),acc2:g("--acc2"),
    acc3:g("--acc3"),warn:g("--warn"),good:g("--good"),bad:g("--bad"),
    panel:g("--panel"),panel2:g("--panel2"),tooltipBg:g("--tooltipBg"),tooltipText:g("--tooltipText")};
}
function applyChartTheme(){
  if(typeof Chart==="undefined")return;
  const c=getThemeColors();
  Chart.defaults.color=c.text;Chart.defaults.borderColor=c.grid;
  Chart.defaults.font.family="-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,sans-serif";
  Chart.defaults.plugins.legend.labels.color=c.text;
  Chart.defaults.plugins.tooltip.enabled=true;
  Chart.defaults.plugins.tooltip.backgroundColor=c.tooltipBg||"#050816";
  Chart.defaults.plugins.tooltip.titleColor=c.tooltipText||"#ffffff";
  Chart.defaults.plugins.tooltip.bodyColor=c.tooltipText||"#ffffff";
  Chart.defaults.plugins.tooltip.footerColor=c.tooltipText||"#ffffff";
  Chart.defaults.plugins.tooltip.borderColor=c.acc;
  Chart.defaults.plugins.tooltip.borderWidth=1.5;
  Chart.defaults.plugins.tooltip.padding=12;
  Chart.defaults.plugins.tooltip.cornerRadius=8;
  Chart.defaults.plugins.tooltip.caretSize=7;
  Chart.defaults.plugins.tooltip.caretPadding=8;
  Chart.defaults.plugins.tooltip.boxPadding=5;
  Chart.defaults.plugins.tooltip.titleFont={weight:"700",size:13};
  Chart.defaults.plugins.tooltip.bodyFont={weight:"600",size:13};
  // Cleaner, thicker chart defaults
  Chart.defaults.elements.line.borderWidth=2.5;
  Chart.defaults.elements.line.tension=0.3;
  Chart.defaults.elements.point.radius=0;
  Chart.defaults.elements.point.hoverRadius=5;
  Chart.defaults.elements.point.hoverBorderWidth=2;
  Chart.defaults.plugins.legend.labels.padding=20;
  Chart.defaults.plugins.legend.labels.usePointStyle=true;
  Chart.defaults.plugins.legend.labels.pointStyleWidth=10;
  Chart.defaults.plugins.legend.labels.font={size:12,weight:'500'};
}

// Milestone annotation plugin (ages 65,75,80 on line charts)
const MilestonePlugin={
  id:"milestones",
  afterDraw(chart){
    if(!chart.config._milestones)return;
    const{ctx,scales:{x,y}}=chart;
    if(!x||!y)return;
    const tc=getThemeColors();
    const milestones=chart.config._milestones;
    milestones.forEach(({age,label})=>{
      const labels=chart.data.labels;const idx=labels.indexOf(age);
      if(idx<0)return;
      const px=x.getPixelForValue(idx);
      ctx.save();
      ctx.beginPath();ctx.moveTo(px,y.top);ctx.lineTo(px,y.bottom);
      ctx.strokeStyle=tc.muted+"88";ctx.lineWidth=1;ctx.setLineDash([4,4]);ctx.stroke();
      ctx.fillStyle=tc.muted;ctx.font="10px sans-serif";ctx.textAlign="center";
      ctx.fillText(label,px,y.top+11);
      ctx.restore();
    });
  }
};
if(typeof Chart!=="undefined")Chart.register(MilestonePlugin);

const crosshairOpts={interaction:{mode:"index",intersect:false}};
function makeCrossOpts(extra={}){return{...crosshairOpts,...extra,plugins:{...extra.plugins}};}

function makeChart(id,config){
  const ctx=document.getElementById(id);if(!ctx)return null;
  if(STATE.charts[id])STATE.charts[id].destroy();
  STATE.charts[id]=new Chart(ctx,config);
  wireChartFocus(id,ctx,config);
  return STATE.charts[id];
}

function wireChartFocus(id,canvas,config){
  if(!canvas)return;
  const heading=canvas.closest(".panel")?.querySelector("h2")?.textContent?.trim()||id;
  const series=(config?.data?.datasets||[]).map(dataset=>dataset.label).filter(Boolean).slice(0,6).join(", ");
  canvas.setAttribute("role","button");
  canvas.setAttribute("aria-roledescription","interactive chart");
  canvas.setAttribute("tabindex","0");
  canvas.setAttribute("aria-label",`${heading}. ${series?`Series: ${series}. `:""}Press Enter for an enlarged chart and numeric readout.`);
  canvas.title="Double-click or press Enter to open chart focus";
  if(canvas.dataset.focusWired)return;
  canvas.dataset.focusWired="1";
  canvas.addEventListener("dblclick",()=>openChartFocus(id));
  canvas.addEventListener("keydown",e=>{
    if(e.key==="Enter"||e.key===" "){e.preventDefault();openChartFocus(id);}
  });
}

function openChartFocus(id){
  const chart=STATE.charts[id];if(!chart)return;
  const wrap=document.getElementById("chart-focus"),img=document.getElementById("chart-focus-img"),title=document.getElementById("chart-focus-title"),readout=document.getElementById("chart-focus-readout");
  if(!wrap||!img)return;
  title.textContent=chart.config?.data?.datasets?.[0]?.label?`${id} · ${chart.config.data.datasets[0].label}`:id;
  img.src=chartFocusImage(chart);
  if(readout)readout.innerHTML=chartFocusReadout(chart);
  wrap.classList.add("show");wrap.setAttribute("aria-hidden","false");
}
function closeChartFocus(){
  const wrap=document.getElementById("chart-focus"),img=document.getElementById("chart-focus-img"),readout=document.getElementById("chart-focus-readout");
  if(wrap){wrap.classList.remove("show");wrap.setAttribute("aria-hidden","true");}
  if(img)img.removeAttribute("src");
  if(readout)readout.innerHTML="";
}
function chartFocusImage(chart){
  const src=chart.canvas;
  const out=document.createElement("canvas");
  out.width=src.width;out.height=src.height;
  const ctx=out.getContext("2d");const tc=getThemeColors();
  ctx.fillStyle=tc.panel2||"#0e1530";
  ctx.fillRect(0,0,out.width,out.height);
  ctx.drawImage(src,0,0);
  return out.toDataURL("image/png");
}
function chartFocusReadout(chart){
  const labels=chart.data?.labels||[];
  const datasets=(chart.data?.datasets||[]).filter(d=>Array.isArray(d.data)&&d.data.length);
  if(!datasets.length)return`<div class="label">No tabular values available for this chart.</div>`;
  let idx=labels.findIndex(v=>Number(v)===STATE.targetAge);
  if(idx<0)idx=labels.length-1;
  const label=labels[idx]!==undefined?labels[idx]:"latest";
  const rows=datasets.slice(0,10).map(d=>{
    const raw=d.data[Math.min(idx,d.data.length-1)];
    const val=typeof raw==="object"&&raw!==null?(raw.y??raw.x??0):raw;
    const numeric=Number(val);
    const isPct=(d.label||"").includes("%")||(d.label||"").includes("P(")||(Number.isFinite(numeric)&&Math.abs(numeric)<=100&&chart.options?.scales?.y?.max===100);
    const shown=Number.isFinite(numeric)?(isPct?numeric.toFixed(1)+"%":fmtFull(numeric)):String(val);
    return`<tr><td style="text-align:left">${d.label||"Series"}</td><td>${shown}</td></tr>`;
  }).join("");
  return`<div class="label">Quick values at ${label}</div><table><tbody>${rows}</tbody></table>`;
}

function renderTable(elId,rows,headers){
  const tbl=document.getElementById(elId);if(!tbl)return;
  let h="<thead><tr>"+headers.map(c=>`<th>${c}</th>`).join("")+"</tr></thead><tbody>";
  rows.forEach(r=>{h+="<tr>"+r.map((c,i)=>`<td${i===0?" style='text-align:left'":""}>${c}</td>`).join("")+"</tr>";});
  tbl.innerHTML=h+"</tbody>";
}

/* ========== STATUS HELPERS ========== */
function investmentLevels(p){
  const minimum=(p.floor??0)*1000,target=p.target*1000,strong=p.strong*1000;
  return {minimum,target:target>minimum?target:null,strong:strong>Math.max(minimum,target||0)?strong:null};
}
function targetStatus(capital,p){
  const goal=investmentLevels(p).minimum;
  const met=capital>=goal,margin=capital-goal;
  return {
    cls:met?"good":"bad",
    label:met?"Minimum goal met":"Below minimum goal",
    detail:margin===0?`Exactly at the ${fmtFull(goal)} minimum`:
      `${fmtFull(Math.abs(margin))} ${met?"above":"below"} the ${fmtFull(goal)} minimum`
  };
}
function capitalReferenceLabel(p,key){
  return `Profile ${key}${investmentLevels(p)[key]===null?" (reference only)":""}`;
}
function guardrailIndex(capital,p){
  const {minimum,target,strong}=investmentLevels(p);
  if(capital<minimum+100000)return 0;
  if(target!==null&&capital<target)return 1;
  if(strong===null||capital<strong)return 2;
  return capital<strong+250000?3:4;
}
function pillHtml(s,prefix=""){
  return`<span class="status-pill ${s.cls}">${prefix}${s.label}<span class="muted"> · ${s.detail}</span></span>`;
}
