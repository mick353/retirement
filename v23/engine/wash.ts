/* ========== NCC WASH ENGINE ==========
   Wash-only planning schedule. Separate interests preserve the original interest's component
   proportion; the merged method is retained only as an inefficient warning comparator. */
const DBT_RATE=0.17;              // 15% + 2% Medicare on the taxed element to an adult non-dependant
function computeWashPath(p: Profile,rows: LedgerRow[],W=STATE.wash){
  const sv=Number(p.dbSpecialValue??(p.grossPension||0)*16);
  const sourceGross=Math.max(0,Number(p.washSourceGross??p.lumpSum??0));
  const taxableShare=sourceGross>0?Math.max(0,Math.min(1,Number(p.lumpTaxableTaxed??0)/sourceGross)):0;
  let taxable=Math.max(0,Number(p.lumpTaxableTaxed??0));
  let dirty=sourceGross;               // only the original PSS lump; Hostplus components are unresolved
  let washes=0;
  const out=[];
  for(let rowIndex=0;rowIndex<rows.length;rowIndex++){
    const r=rows[rowIndex];
    const superBal=Math.max(0,(r.abp||0)+(r.acc||0));
    // Only the remaining original PSS principal is tracked. Once it leaves
    // the eligible balance, later growth or inflows cannot restore it.
    dirty=Math.min(dirty,superBal);
    taxable=Math.min(taxable,dirty*taxableShare);
    const tsb=sv+superBal;
    const priorRow=rows[Math.max(0,rowIndex-1)];
    // This engine has birthday snapshots, not actual 30 June balances.
    const priorPlanningTsb=sv+Math.max(0,(priorRow?.abp||0)+(priorRow?.acc||0));
    const dbtBefore=taxable*DBT_RATE;
    let amt=0, blocked="";
    const capacity=nccCapForTSB(priorPlanningTsb);
    if(!W.enabled) blocked="wash off";
    else if(r.launchSnapshot) blocked="opening snapshot";
    else if(r.age<W.startAge) blocked="before start age";
    else if(r.age>=W.cutoffAge) blocked="planning cutoff reached — verify legal timing";
    else if(washes>=Math.min(W.maxWashes,p.washMax??W.maxWashes)) blocked="source-limited max washes reached";
    else if(dbtBefore<=W.targetDBT) blocked="DBT target met";
    else if(W.method==="separate" && dirty<=0) blocked="taxable component exhausted";
    else {
      const sched=(W.schedule||{})[r.age];
      amt=(sched!==undefined&&sched!==null)?Number(sched):Number(W.annual||0);
      amt=Number.isFinite(amt)?Math.max(0,Math.min(amt,capacity,superBal,dirty)):0;
      if(amt<=0){blocked="amount 0";}
      else{
        let removed=0;
        if(W.method==="merged"){
          const share=superBal>0?taxable/superBal:0;
          removed=amt*share;
          dirty-=amt*dirty/superBal;
        }else{
          const take=Math.min(amt, dirty);
          removed=take*taxableShare;
          dirty=Math.max(0, dirty-take);
          amt=take;
        }
        taxable=Math.max(0, taxable-removed);
        washes++;
      }
    }
    const share=dirty>0?Math.min(1,taxable/dirty):0;
    out.push({age:r.age,superBal,tsb,priorPlanningTsb,share,taxable,dbt:taxable*DBT_RATE,wash:amt,washes,blocked,capacity,dirty});
  }
  return out;
}
