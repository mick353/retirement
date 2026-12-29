const PSS_ELECTIONS = Object.freeze({
  "60-40":{key:"60-40",label:"60 / 40",pensionPct:60,lumpPct:40,grossPension:91_776.03,netPension:86_240.18,lumpSum:673_024.21,lumpTaxFree:160_278.23,lumpTaxableTaxed:512_745.98,lumpUntaxed:0,source:"00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026_60-40.pdf"},
  "65-35":{key:"65-35",label:"65 / 35",pensionPct:65,lumpPct:35,grossPension:99_424.03,netPension:93_888.34,lumpSum:588_896.19,lumpTaxFree:140_243.46,lumpTaxableTaxed:448_652.73,lumpUntaxed:0,source:"00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026_65-35.pdf"},
  "70-30":{key:"70-30",label:"70 / 30",pensionPct:70,lumpPct:30,grossPension:107_072.03,netPension:101_536.24,lumpSum:504_768.16,lumpTaxFree:120_208.67,lumpTaxableTaxed:384_559.49,lumpUntaxed:0,source:"00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026_70-30.pdf"},
  "100":{key:"100",label:"100% pension",pensionPct:100,lumpPct:0,grossPension:152_960.05,netPension:143_104.26,lumpSum:0,lumpTaxFree:0,lumpTaxableTaxed:0,lumpUntaxed:0,source:"00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026_100percent.pdf"}
});
const PSS_PRUDENT_ELECTIONS = Object.freeze({
  "60-40":{key:"60-40",label:"60 / 40",pensionPct:60,lumpPct:40,grossPension:88_571.01,netPension:80_672.54,lumpSum:649_520.78,lumpTaxFree:177_975.75,lumpTaxableTaxed:471_545.03,lumpUntaxed:0,fas:162_380.20,source:"00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026-diffCPIandReturns-60-40.pdf"},
  "65-35":{key:"65-35",label:"65 / 35",pensionPct:65,lumpPct:35,grossPension:95_951.93,netPension:88_053.42,lumpSum:568_330.69,lumpTaxFree:155_728.77,lumpTaxableTaxed:412_601.91,lumpUntaxed:0,fas:162_380.20,source:"00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026-diffCPIandReturns-65-35.pdf"},
  "70-30":{key:"70-30",label:"70 / 30",pensionPct:70,lumpPct:30,grossPension:103_332.85,netPension:95_434.30,lumpSum:487_140.59,lumpTaxFree:133_481.80,lumpTaxableTaxed:353_658.78,lumpUntaxed:0,fas:162_380.20,source:"00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator-1-9-2026-diffCPIandReturns-70-30.pdf"},
  "100":{key:"100",label:"100% pension",pensionPct:100,lumpPct:0,grossPension:147_713.96,netPension:135_575.70,lumpSum:0,lumpTaxFree:0,lumpTaxableTaxed:0,lumpUntaxed:0,fas:162_485.36,source:"00_SUPPLEMENTARY/PSS_Source_Docs/i-Estimator 2026Aug29_100--6-5-3.pdf"}
});
const PSS_PROJECTION_BASES=Object.freeze({
  "source-825":{key:"source-825",label:"Current CSC source basis",shortLabel:"8.2 / 5 / 2.5",fundEarnings:.082,salaryGrowth:.05,cpi:.025,realFundEarnings:1.082/1.025-1,realSalaryGrowth:1.05/1.025-1,sourceStatus:"source-backed",sourceDate:"1 September 2026",elections:PSS_ELECTIONS},
  "prudent-630":{key:"prudent-630",label:"Prudent sensitivity basis",shortLabel:"6 / 5 / 3",fundEarnings:.06,salaryGrowth:.05,cpi:.03,realFundEarnings:1.06/1.03-1,realSalaryGrowth:1.05/1.03-1,sourceStatus:"source-backed",sourceDate:"1 and 9 September 2026",elections:PSS_PRUDENT_ELECTIONS}
});
function normaliseProjectionBasis(value: unknown){return RETIREMENT_ENGINE.normaliseProjectionBasis(value);}
function normaliseElectionForBasis(basisKey: Basis,value: unknown){return RETIREMENT_ENGINE.normaliseElectionForBasis(basisKey,value);}
function railBProfileForElection(key: Election="60-40",basisKey: Basis="source-825"): Profile{
  const opening=RETIREMENT_ENGINE.railBOpeningPosition(key,basisKey);
  const label=opening.lumpPercent>0?`${opening.pensionPercent} / ${opening.lumpPercent}`:"100% pension";
  const tbcHeadroom=Math.max(0,opening.tbcHeadroom-TBC_PLANNING_BUFFER);
  const washMax=opening.lumpSum>0?Math.ceil(opening.lumpSum/RETIREMENT_ENGINE.PSS_WASH_ANNUAL_LIMIT):0;
  return{
    name:`Rail B · ${label}`,pssElection:opening.key,pssProjectionBasis:opening.basisKey,retireAge:60,
    grossPension:opening.grossPension,netPension:opening.netPension,lumpSum:opening.lumpSum,hostplus:opening.hostplus,tbc:TBC_AT_RETIREMENT,fas:opening.fas,
    floor:500,target:1000,strong:1500,defaultGap:Math.max(0,110_000-opening.netPension),
    defaultGapBands:[{age:60,amount:Math.max(0,110_000-opening.netPension),unit:"dollar"}],
    poolA_day1:opening.poolA,poolB_day1:0,poolC_day1:opening.poolC,tsbBuffer:TBC_PLANNING_BUFFER,
    dbSpecialValue:opening.dbSpecialValue,lumpTaxFree:opening.lumpTaxFree,lumpTaxableTaxed:opening.lumpTaxableTaxed,lumpUntaxed:opening.lumpTaxableUntaxed,
    washSourceGross:opening.lumpSum,washTaxableShare:opening.washTaxableShare,washMax,
    washEvidence:opening.washEvidence,
    tbcHeadroom,tbcExcess:opening.tbcExcess,washAge:61,washCapThrough:74,locked:false
  };
}

const PROFILES: Record<"michael" | "custom",Profile> = {
  michael: {
    name:"Michael", retireAge:60,
    grossPension:78382, netPension:76042,
    lumpSum:574802, hostplus:317448,
    tbc:TBC_AT_RETIREMENT,
    floor:1200, target:1500, strong:1750,
    defaultGap:24000,
    defaultGapBands:[{age:60, amount:24000, unit:"dollar"}],
    poolA_day1:840887, poolB_day1:0, poolC_day1:51362, tsbBuffer:TBC_PLANNING_BUFFER,
    dbSpecialValue:1254112.64,lumpTaxFree:141581.47,lumpTaxableTaxed:433220.20,lumpUntaxed:0,washSourceGross:574801.67,washTaxableShare:433220.20/574801.67,washMax:5,
    washEvidence:"March 2026 Rail A iEstimator: PSS lump components are $141,581.47 tax-free, $433,220.20 taxable-taxed and $0 untaxed. Hostplus components remain unresolved and are not assigned the PSS component ratio.",
    washAge:61, washCapThrough:74,
    locked:true
  },
  custom: {
    name:"Custom", retireAge:60,
    grossPension:78382, netPension:76042,
    lumpSum:574802, hostplus:317448,
    tbc:TBC_AT_RETIREMENT,
    floor:1200, target:1500, strong:1750,
    defaultGap:24000,
    defaultGapBands:[{age:60, amount:24000, unit:"dollar"}],
    poolA_day1:840887, poolB_day1:0, poolC_day1:51362, tsbBuffer:TBC_PLANNING_BUFFER,
    dbSpecialValue:1254112.64,lumpTaxFree:141581.47,lumpTaxableTaxed:433220.20,lumpUntaxed:0,washSourceGross:574801.67,washTaxableShare:433220.20/574801.67,washMax:5,
    washEvidence:"March 2026 Rail A iEstimator: PSS lump components are $141,581.47 tax-free, $433,220.20 taxable-taxed and $0 untaxed. Hostplus components remain unresolved and are not assigned the PSS component ratio.",
    washAge:61, washCapThrough:74,
    locked:false
  }
};

const V23_DEFAULT_CUSTOM_PROFILE={...PROFILES.custom};
let customProfileBase=V23_DEFAULT_CUSTOM_PROFILE;
const V23_CUSTOM_FIELDS: Record<string,keyof ProfileInputs>={
  cf_retire:"retireAge",cf_grossPension:"grossPension",cf_netPension:"netPension",
  cf_lump:"lumpSum",cf_hostplus:"hostplus",cf_tbc:"tbc",cf_gap:"defaultGap",
  cf_floor:"floor",cf_target:"target",cf_strong:"strong"
};
const V23_CUSTOM_PSS_FIELDS: (keyof ProfileInputs)[]=["grossPension","netPension","lumpSum"];
const V23_DATED_OPENING_FIELDS: (keyof ProfileInputs)[]=[...V23_CUSTOM_PSS_FIELDS,"hostplus"];

function validateCustomProfileInputs(inputs: CustomInputs): CustomInputs{
  const entries: [keyof ProfileInputs,number|undefined][]=Object.values(V23_CUSTOM_FIELDS).map(key=>[key,inputs?.[key]]);
  return Object.fromEntries(entries.filter(([key,value])=>Number.isFinite(value)&&value!>=0&&
    (key!=="retireAge"||(Number.isInteger(value)&&value!>=55&&value!<=70))));
}

function profileWithCustomInputs(base: Profile,inputs: CustomInputs): Profile{
  const overrides=validateCustomProfileInputs(inputs);
  const profile: Profile={...base,...overrides};
  if(!Object.keys(overrides).length)return profile;
  profile.customInputs=overrides;
  const customAge=Object.hasOwn(overrides,"retireAge")&&overrides.retireAge!==base.retireAge;
  const datedInputs=V23_DATED_OPENING_FIELDS.every(key=>Object.hasOwn(overrides,key));
  if(customAge&&(!datedInputs||(overrides.retireAge!<60&&overrides.hostplus!==0))){
    profile.pendingRetireAge=profile.retireAge;
    profile.retireAge=base.retireAge;
    for(const key of V23_DATED_OPENING_FIELDS)profile[key]=base[key];
  }
  if(["grossPension","lumpSum","hostplus","tbc"].some(key=>profile[key as keyof ProfileInputs]!==base[key as keyof ProfileInputs])){
    const total=profile.lumpSum+profile.hostplus;
    profile.dbSpecialValue=profile.grossPension*16;
    const headroom=Math.max(0,profile.tbc-profile.dbSpecialValue);
    profile.tbcHeadroom=Math.max(0,headroom-(profile.tsbBuffer??0));
    profile.tbcExcess=Math.max(0,profile.dbSpecialValue-profile.tbc);
    profile.poolA_day1=Math.min(total,profile.tbcHeadroom);
    profile.poolB_day1=0;
    profile.poolC_day1=total-profile.poolA_day1;
  }
  if(profile.defaultGap!==base.defaultGap||profile.retireAge!==base.retireAge){
    profile.defaultGapBands=[{age:profile.retireAge,amount:profile.defaultGap,unit:"dollar"}];
  }
  if(profile.lumpSum!==base.lumpSum||profile.retireAge!==base.retireAge){
    // A manually entered lump has no verified component split.
    profile.customLumpWithoutComponents=true;
    Object.assign(profile,{lumpTaxFree:0,lumpTaxableTaxed:0,lumpUntaxed:0,washSourceGross:0,washTaxableShare:0,washMax:0,
      washEvidence:"The custom PSS lump has no verified component split. Source-based wash and after-tax estimates are unavailable."});
  }
  return profile;
}

function customSourceProfile(election: Election|null,basis: Basis){
  return election?railBProfileForElection(election,basis):V23_DEFAULT_CUSTOM_PROFILE;
}

function restoreCustomInputs(inputs: CustomInputs){
  STATE.customProfileInputs=validateCustomProfileInputs(inputs);
  PROFILES.custom=profileWithCustomInputs(customProfileBase,STATE.customProfileInputs);
}

function planningInputsOnly(inputs: CustomInputs|undefined): CustomInputs{
  const dated=inputs?.retireAge!==undefined&&inputs.retireAge!==60;
  const openingFields=dated?V23_DATED_OPENING_FIELDS:V23_CUSTOM_PSS_FIELDS;
  return Object.fromEntries(Object.entries(inputs||{}).filter(([key])=>key!=="retireAge"&&!openingFields.includes(key as keyof ProfileInputs)));
}
