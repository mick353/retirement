/* ========== GAP BAND HELPERS ========== */
// Existing schedules may use the year ending at 95. New birthday starts stop at 94.
const BAND_MIN_AGE=55,BAND_MAX_AGE=95;
const lastBandStart: (band: Band)=>number=band=>BAND_MAX_AGE-(band.startOnBirthday?1:0);
const bandAgeTimers: Map<number,ReturnType<typeof setTimeout>>=new Map();
function sortBands(b: Band[]){
  const byAge: Map<number,Band>=new Map();
  (b||[]).forEach(raw=>{
    const age=Math.round(Number(raw?.age));
    if(Number.isFinite(age))byAge.set(age,{...raw,age}); // Last declared value wins deterministically.
  });
  return [...byAge.values()].sort((a,c)=>a.age-c.age);
}
function duplicateBandAges(bands: Band[]){
  const seen: Set<number>=new Set(),duplicates: number[]=[];
  (bands||[]).forEach(b=>{const age=Math.round(Number(b?.age));if(seen.has(age)&&!duplicates.includes(age))duplicates.push(age);seen.add(age);});
  return duplicates;
}
function normaliseGapBands(bands: Band[]){
  // Preserve both previously shipped conventions when loading old schedules.
  const legacyBirthday=hasTotalSpendingBands(bands||[]);
  const cleaned=sortBands((bands||[]).map(b=>({...b,age:Math.max(BAND_MIN_AGE,Math.min(BAND_MAX_AGE,Math.round(Number(b?.age)||BAND_MIN_AGE))),unit:b?.unit||"dollar",startOnBirthday:b.startOnBirthday??legacyBirthday})));
  return{bands:cleaned,duplicateAges:duplicateBandAges(bands)};
}
function nextAvailableBandAge(){
  const used=new Set(STATE.gapBands.map(b=>Number(b.age)));
  const first=getProfile().retireAge,last=Math.max(first,...used);
  const available: (age:number)=>boolean=age=>!used.has(age)&&!STATE.gapBands.some(b=>firstBandClosingAge(b)===age+1);
  for(let age=last+1;age<BAND_MAX_AGE;age++)if(available(age))return age;
  for(let age=first;age<BAND_MAX_AGE;age++)if(available(age))return age;
  return null;
}
function bandAgeError(input: HTMLInputElement,index: number){
  const age=Number(input.value),band=STATE.gapBands[index];
  const first=getProfile().retireAge,last=lastBandStart(band);
  if(band===bandForOperatingYear(first+1,STATE.gapBands))return age===first?"":"The first budget must begin at retirement.";
  if(age===band.age)return ""; // Previously saved age may predate a revised retirement.
  if(!Number.isInteger(age)||age<first||age>last)return`Enter a whole age from ${first} to ${last}.`;
  if(STATE.gapBands.some((b,i)=>i!==index&&Number(b.age)===age))return`Age ${age} already starts another band. Keep moving through it if needed; calculations still use the last valid schedule until this age is unique.`;
  const closing=firstBandClosingAge({...band,age});
  if(closing<=first+1)return "Use a year after the retirement budget starts.";
  if(STATE.gapBands.some((b,i)=>i!==index&&firstBandClosingAge(b)===closing))return "Another band already covers this first spending year.";
  return"";
}
function showBandAgeError(input: HTMLInputElement,index: number,message: string){
  input.setAttribute("aria-invalid",message?"true":"false");
  input.setCustomValidity(message||"");
  let note=document.getElementById(`band-age-validation-${index}`);
  if(message){
    if(!note){note=document.createElement("div");note.id=`band-age-validation-${index}`;note.className="band-validation";input.closest(".band-row")?.insertAdjacentElement("afterend",note);}
    note.innerHTML=`<b>Band not applied.</b> ${message}`;
  }else if(note)note.remove();
}
function commitBandAge(input: HTMLInputElement,index: number){
  clearTimeout(bandAgeTimers.get(index));bandAgeTimers.delete(index);
  const message=bandAgeError(input,index);
  showBandAgeError(input,index,message);
  if(message)return false;
  const age=Number(input.value);
  if(input.readOnly||Number(STATE.gapBands[index]?.age)===age)return true;
  STATE.gapBands[index].age=age;
  STATE.gapBands=sortBands(STATE.gapBands);
  onBandChange({keepFields:STATE.gapBands[index]?.age===age});
  return true;
}
function previewBandAge(input: HTMLInputElement,index: number){
  clearTimeout(bandAgeTimers.get(index));
  const message=bandAgeError(input,index);
  showBandAgeError(input,index,message);
  if(!message)bandAgeTimers.set(index,setTimeout(()=>{if(document.body.contains(input))commitBandAge(input,index);},650));
}
function gapAtAge(age: number,bands: Band[]){
  const band=bandAtAge(age,bands);
  return band?band.amount:0;
}
function bandAtAge(age: number,bands: Band[]){
  if(!bands||!bands.length)return 0;
  const s=sortBands(bands);let v=s[0];
  for(const b of s){if(age>=b.age)v=b;else break;}
  return v;
}
function hasTotalSpendingBands(bands: Band[]){return bands.some(b=>b.unit==="totalDollar");}
function firstBandClosingAge(band: Band){return band.age+(band.startOnBirthday?1:0);}
function bandForOperatingYear(closingAge: number,bands: Band[]){
  let selected=bands[0];
  for(const band of bands){
    if(firstBandClosingAge(band)<=closingAge)selected=band;
  }
  return selected;
}
// An older first band may carry a later date but it always funded year one.
// Keep original bands in browser storage so a change of retirement age is reversible.
function operatingBands(bands: Band[],retireAge: number){
  const sorted=normaliseGapBands(bands).bands;
  if(!sorted.length)return [];
  const first=bandForOperatingYear(retireAge+1,sorted);
  return [{...first,age:retireAge,startOnBirthday:true},...sorted.slice(sorted.indexOf(first)+1)];
}
function bandsToString(bands: Band[],retireAge=getProfile().retireAge){
  if(!bands||!bands.length)return"(no gap)";
  const s=operatingBands(bands,retireAge);
  return s.map((b,i)=>{
    const nx=s[i+1];
    const start=i===0?b.age:firstBandClosingAge(b)-1;
    const rng=nx?`${start}–${Math.max(start,firstBandClosingAge(nx)-2)}`:`${start}+`;
    return `${rng}: ${formatBandValue(b)}`;
  }).join(" · ");
}
function formatBandValue(b: Band,formatMoney=fmt$){
  const u=b.unit||"dollar";
  if(u==="returnPct")return `${b.amount}% return`;
  if(u==="drawPct")return `${b.amount}% draw`;
  return `${formatMoney(b.amount)} ${u==="totalDollar"?"total":"extra"}`;
}
function avgGapBand(bands: [Band, ...Band[]],s: number,e: number){let sum=0,n=0;for(let a=s;a<=e;a++){const b=bandAtAge(a,bands) as Band;if((b?.unit||"dollar")==="dollar")sum+=b.amount;n++;}return n?sum/n:0;}
function avgSimGap(rows: LedgerRow[],s: number,e: number){
  const picked=rows.filter(r=>!r.launchSnapshot&&r.age>=s&&r.age<=e);
  return picked.length?picked.reduce((sum,r)=>sum+r.gap,0)/picked.length:0;
}
