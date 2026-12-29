"use strict";
const APP_VERSION = "v23.17";
const RETIREMENT_ENGINE = window.RetirementEngine;
if (!RETIREMENT_ENGINE) throw new Error("The canonical retirement engine did not load");
const TBC_AT_RETIREMENT = RETIREMENT_ENGINE.TRANSFER_BALANCE_CAP;
const TBC_PLANNING_BUFFER = RETIREMENT_ENGINE.TRANSFER_BALANCE_BUFFER;
const HOSTPLUS_AT_60 = RETIREMENT_ENGINE.HOSTPLUS_OPENING_ANCHOR;

/** @param {number} age Birthday ending the projection period. */
function mandRate(age: number){
  return RETIREMENT_ENGINE.abpMinimumRateForEndingAge(age);
}

/** @param {number} tsb Prior planning balance, with no bring-forward assumption. */
function nccCapForTSB(tsb: number){
  if(tsb>=TBC_AT_RETIREMENT)return 0;
  return RETIREMENT_ENGINE.PSS_WASH_ANNUAL_LIMIT;
}

function salaryYearLabel(){return STATE.salaryTaxYear.replace("-","–");}
/** @param {number} gross */
function residentIncomeTax(gross: number){
  return RETIREMENT_ENGINE.incomeTax(gross,STATE.salaryTaxYear==="2027-28"?"2027-28":"2026-27");
}

// Keep the workbench's original bisection bounds and arithmetic order.
/** @param {number} netIncome */
function grossSalaryEquivalent(netIncome: number){
  let lo=Math.max(0,netIncome),hi=Math.max(500000,lo*2);
  if(!Number.isFinite(hi))throw Error('Salary comparison exceeds the supported range.');
  for(let i=0;i<70;i++){
    const mid=lo+(hi-lo)/2;
    const afterTax=mid-residentIncomeTax(mid)-mid*.02;
    if(afterTax<netIncome)lo=mid;else hi=mid;
  }
  return hi;
}
