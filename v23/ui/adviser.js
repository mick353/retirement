(function(){
  "use strict";
  const CHAT_KEY="robinson-retirement-ai-chat-v23";
  const SITE_ORIGIN="https://robinson-retirement.mick353.chatgpt.site";
  const MAX_HISTORY=24;
  let open=false,streaming=false,abortController=null,referenceText="";
  let messages=loadMessages();

  function now(){return new Date().toISOString();}
  function id(prefix){return prefix+"-"+Date.now()+"-"+Math.random().toString(36).slice(2,8);}
  function welcome(){return{id:"welcome",role:"model",createdAt:now(),content:"I can review the exact V23 page you are viewing, including its current controls, rendered tables and chart data. Change the model first, then ask me to interpret what moved, what matters and what to verify."};}
  function loadMessages(){try{const parsed=JSON.parse(localStorage.getItem(CHAT_KEY)||"null");if(Array.isArray(parsed)&&parsed.length)return parsed.slice(-MAX_HISTORY);}catch(e){}return[welcome()];}
  function saveMessages(){try{localStorage.setItem(CHAT_KEY,JSON.stringify(messages.slice(-MAX_HISTORY)));}catch(e){}}
  function activePageId(){try{if(typeof currentPage==="string"&&currentPage)return currentPage;}catch(e){}return document.querySelector("section.page.active")?.id||"page-executive";}
  function activePage(){return document.getElementById(activePageId())||document.querySelector("section.page.active");}
  function activeTitle(){const page=activePage();const key=activePageId().replace(/^page-/,"");const nav=document.querySelector('nav.side a[data-page="'+key+'"]');return(nav?.textContent||page?.querySelector("h1,h2")?.textContent||key).trim();}
  function endpoint(){return location.hostname==="mick353.github.io"?SITE_ORIGIN+"/api/retirement-ai":"/api/retirement-ai";}
  function referenceUrl(){return new URL("model-reference.txt",document.baseURI).toString();}
  function cleanText(value,limit){return String(value||"").replace(/\s+/g," ").trim().slice(0,limit);}
  function sharedScenario(){try{return JSON.parse(localStorage.getItem("robinson-retirement-shared-scenario")||"null");}catch(e){return null;}}
  function controlSnapshot(root,limit){
    if(!root)return[];
    return Array.from(root.querySelectorAll('input:not([type="hidden"]):not([type="file"]),select')).slice(0,limit||100).map((el,index)=>{
      const label=el.labels?.[0]?.innerText||el.closest("label")?.innerText||el.getAttribute("aria-label")||el.id||("control "+(index+1));
      const value=(el.type==="checkbox"||el.type==="radio")?el.checked:el.value;
      const selected=el.tagName==="SELECT"?el.options[el.selectedIndex]?.textContent:null;
      return{id:el.id||null,label:cleanText(label,180),type:el.type||el.tagName.toLowerCase(),value,selected:cleanText(selected,120),disabled:!!el.disabled};
    });
  }
  function chartSnapshots(page){
    if(!page)return[];
    return Array.from(page.querySelectorAll("canvas[id]")).slice(0,8).map(canvas=>{
      let chart=null;try{chart=STATE?.charts?.[canvas.id]||null;}catch(e){}
      if(!chart)return{id:canvas.id,available:false};
      const labels=Array.from(chart.data?.labels||[]).slice(0,120);
      const datasets=Array.from(chart.data?.datasets||[]).slice(0,10).map(dataset=>({label:dataset.label||"Series",values:Array.from(dataset.data||[]).slice(0,120).map(value=>typeof value==="object"&&value!==null?{x:value.x??null,y:value.y??null}:value)}));
      return{id:canvas.id,available:true,labels,datasets};
    });
  }
  function deterministicOutputs(profile){
    try{
      const targetAge=Number(STATE.targetAge);const keyAges=[profile.retireAge,profile.retireAge+1,65,70,targetAge,80,85,90,95];
      const scenarios=Object.entries(SCENARIOS).map(([key,scenario])=>{
        const sim=runModel({profile,abpReturn:scenario.abp,accumReturn:scenario.accum});
        return{key,name:scenario.name,returnA:scenario.abp,returnB:scenario.accum,rows:sim.rows.filter(row=>keyAges.includes(row.age)).map(row=>({age:row.age,openingSnapshot:Boolean(row.launchSnapshot),poolA:row.abp,poolB:row.acc,poolC:row.poolC,total:row.total,targetTotalSpend:row.targetSpend,lifestyleGap:row.gap,pssPensionAvailable:row.pension,pssPensionConsumed:row.pensionSpent,pssPensionSurplusToPoolC:row.pensionToPoolC,actualPortfolioExit:row.fundedGap,spentFromMandatoryDraw:row.realExit,mandatoryDraw:row.mandDraw,extraPoolADraw:row.extraDraw}))};
      });
      const likely=runModel({profile,abpReturn:STATE.likely,accumReturn:STATE.likely*.85});
      const target=likely.rows.find(row=>row.age===targetAge)||likely.rows[likely.rows.length-1];
      const start=likely.rows[0]||{};
      return{scenarios,likelyTarget:target,likelyStart:start,likelyFirstYear:likely.rows.find(row=>!row.launchSnapshot)};
    }catch(e){return{error:"The live calculation snapshot could not be serialised."};}
  }
  const PRIVATE_REVIEW_PAGES=new Set(["page-reviewdelta","page-saveslots","page-recalibrate","page-checklist","page-decisions"]);
  function selectedAttachments(){
    return{
      reviews:document.getElementById("v23-ai-include-reviews")?.checked===true,
      notes:document.getElementById("v23-ai-include-notes")?.checked===true,
      history:document.getElementById("v23-ai-include-history")?.checked===true
    };
  }
  function selectedHistory(preferences){
    return preferences.history?messages.filter(message=>message.id!=="welcome").slice(-15):[];
  }
  function savedReviewInputs(){
    const slots=Object.fromEntries(["A","B","C"].flatMap(key=>{
      const slot=getSlot(key);
      if(!slot)return[];
      const {notes,slotNames,...state}=slot.state||{};
      return [[key,{savedAt:slot.savedAt,plan:slot.plan,state}]];
    }));
    return {slots,checklist:readChecklist()};
  }
  function buildContext(preferences){
    const page=activePage();let state={},profile={};
    try{state=captureScenarioState();}catch(e){}
    try{profile={...getProfile()};}catch(e){}
    const outputs=deterministicOutputs(profile);const shared=STATE.sharedImport?.scenario||sharedScenario();
    const firstYear=outputs.likelyFirstYear;
    const rail=state.profile==="michael"?"A":(isRailBProfile(profile)?"B":"Custom");
    const pageDetails=preferences.reviews||!PRIVATE_REVIEW_PAGES.has(activePageId());
    const pageText=pageDetails?cleanText(Array.from(page?.children||[])
      .filter(element=>!element.matches(".adviser-notes,[hidden]")&&element.getClientRects().length)
      .map(element=>element.innerText).join(" "),35000):"";
    const pageTables=pageDetails?Array.from(page?.querySelectorAll("table")||[])
      .filter(table=>!table.closest("[hidden],.adviser-notes")&&table.getClientRects().length)
      .slice(0,12).map((table,index)=>({index,text:cleanText(table.innerText,12000)})):[];
    const globalRoot=document.querySelector(".control-bar");
    return{
      metadata:{modelVersion:APP_VERSION,baselineDate:"2026-09-01",currency:"AUD",valueBasis:"Real dollars unless labelled otherwise",surface:"V23 detailed workbench",activePageId:activePageId(),activePageTitle:activeTitle(),capturedAt:now()},
      activeScenario:{
        rail,railName:profile.name||rail,pssElection:profile.pssElection||null,pssProjectionBasis:state.pssProjectionBasis,
        pssProjectionBasisDetail:PSS_PROJECTION_BASES[state.pssProjectionBasis]||PSS_PROJECTION_BASES["source-825"],
        totalSpendTarget:state.totalSpendTarget,realReturn:Number(state.likely||0),targetAge:Number(state.targetAge||75),
        firstOperatingPeriod:firstYear?{fromAge:firstYear.age-1,toAge:firstYear.age}:null,
        annualNetSpending:firstYear?.fundedTotalSpend??null,
        pssPensionSurplusToPoolC:firstYear?.pensionToPoolC??null,
        annualPortfolioDraw:firstYear?.fundedGap??null,
        modelledInvestmentCapitalAtTarget:outputs.likelyTarget?.total??null,
        sharedCommandCentreScenario:shared
      },
      v23State:state,
      plan:detailedPlanReceipt(state,profile),
      activeProfile:profile,
      activePage:{id:activePageId(),title:activeTitle(),renderedText:pageText,tables:pageTables,controls:pageDetails?controlSnapshot(page,100):[],charts:pageDetails?chartSnapshots(page):[]},
      globalControls:controlSnapshot(globalRoot,40),
      ...(preferences.reviews?{savedReviews:savedReviewInputs()}:{}),
      ...(preferences.notes?{adviserNotes:STATE.notes}:{}),
      deterministicOutputs:outputs,
      interpretationRules:["Use the active page, current control values and rendered outputs as the immediate review target.","Use firstOperatingPeriod for the annual cashflow summary. The opening snapshot contains balances and any one-off at retirement.","Explain changes; do not claim to modify controls or execute retirement actions.","When stochastic results are visible, report them as simulations and distinguish them from deterministic paths.","Rail/input source differences do not arise from the spending choice itself.","Keep the pre-retirement CSC provider basis separate from the post-retirement V23 real-return control. The 6% / 5% / 3% basis has four direct elections; its 100% pension estimate uses the later 9 September snapshot and $162,485.36 FAS."],
      links:{commandCentre:new URL(window.v23NavigationUrl?window.v23NavigationUrl("./"):"./",document.baseURI).toString(),atlas:new URL(window.v23NavigationUrl?window.v23NavigationUrl("./atlas.html"):"atlas.html",document.baseURI).toString(),modelReference:new URL("model-reference.html",document.baseURI).toString()}
    };
  }
  function promptSet(){
    const title=activeTitle();const id=activePageId();
    const review=["Review this page","Review the current "+title+" page using the controls, tables and chart data attached. Lead with the decision-relevant conclusion, then explain the three most important figures and anything I should verify."];
    const controls=["Explain controls","Explain which current controls materially drive the "+title+" results, what each one changes, and which sensitivity test would be most informative next."];
    let specialist=["Test next","Given the current "+title+" outputs, recommend three useful model changes to test next and explain what each test would reveal. Do not change anything yourself."];
    if(/montecarlo|histogram|longevity|sequence|sensitivity|breakeven|stress|probability|tornado/.test(id))specialist=["Interpret risk","Interpret the current risk results, separating deterministic assumptions from simulations and identifying the weak-path warning that matters most."];
    else if(/estate|wash|bequest/.test(id))specialist=["Review estate","Review the current estate, NCC wash and death-benefit-tax implications. Highlight the separate-interest control and any assumption needing professional confirmation."];
    else if(/income|reinvest|guardrails|oneoff/.test(id))specialist=["Review cashflow","Review current retirement cash flow, mandatory draws, extra Pool A draws and Pool C routing. Explain whether the spending rule is doing what the controls imply."];
    else if(/audit|reviewdelta|triggers|recalibrate|checklist|decisions/.test(id))specialist=["Governance check","Turn the current page into a concise annual-review checklist: settled items, changed inputs, evidence to refresh and triggers requiring action."];
    return[review,controls,specialist,["Challenge it","Act as a careful reviewer: identify the strongest conclusion on this page, the weakest assumption behind it and one plausible interpretation error to avoid."]];
  }
  function makeUI(){
    if(document.getElementById("v23-ai-panel"))return;
    const backdrop=document.createElement("button");backdrop.type="button";backdrop.className="v23-ai-backdrop";backdrop.setAttribute("aria-label","Close V23 AI adviser");backdrop.addEventListener("click",closePanel);
    const panel=document.createElement("section");panel.id="v23-ai-panel";panel.className="v23-ai-panel";panel.inert=true;panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-labelledby","v23-ai-title");panel.innerHTML=`
      <header class="v23-ai-head"><div class="v23-ai-orb">AI</div><div><small>Gemini · current V23 page attached</small><h2 id="v23-ai-title">V23 AI review</h2></div><button class="v23-ai-close" id="v23-ai-close" type="button">Close</button></header>
      <div class="v23-ai-context" id="v23-ai-context" aria-label="V23 context sent with each message"></div>
      <details class="v23-ai-disclosure" id="v23-ai-disclosure">
        <summary>Preview data before sending</summary>
        <p>Your message, active model and the public model reference go to Google Gemini through this site. Choose which saved information to add.</p>
        <label><input type="checkbox" id="v23-ai-include-reviews"> Include saved reviews and scenarios</label>
        <label><input type="checkbox" id="v23-ai-include-notes"> Include personal adviser notes</label>
        <label><input type="checkbox" id="v23-ai-include-history"> Include recent chat</label>
        <pre id="v23-ai-context-preview" tabindex="0"></pre>
      </details>
      <div class="v23-ai-prompts" id="v23-ai-prompts" aria-label="Page-aware suggested questions"></div>
      <div class="v23-ai-messages" id="v23-ai-messages" role="log" aria-live="polite"></div>
      <div class="v23-ai-error" id="v23-ai-error" role="alert" hidden></div>
      <form class="v23-ai-compose" id="v23-ai-form"><label for="v23-ai-input">Ask about the active V23 page</label><textarea id="v23-ai-input" maxlength="6000" rows="3" placeholder="Change the controls, then ask what moved and why."></textarea><div class="v23-ai-actions"><button id="v23-ai-clear" type="button">Reset chat</button><small>Enter to send · Shift + Enter for a new line</small><button class="stop" id="v23-ai-stop" type="button" hidden>Stop</button><button class="send" id="v23-ai-send" type="submit">Send</button></div></form>
      <footer class="v23-ai-foot">Current controls and rendered page outputs are captured when you send · interpretation only</footer>`;
    const launcher=document.createElement("button");launcher.type="button";launcher.className="v23-ai-launcher";launcher.id="v23-ai-launcher";launcher.setAttribute("aria-controls","v23-ai-panel");launcher.innerHTML='<span class="v23-ai-orb">AI</span><span><b>AI review</b><small id="v23-ai-launcher-page">Current V23 page</small></span>';
    launcher.addEventListener("click",openPanel);panel.querySelector("#v23-ai-close").addEventListener("click",closePanel);panel.querySelector("#v23-ai-clear").addEventListener("click",resetChat);panel.querySelector("#v23-ai-stop").addEventListener("click",()=>abortController?.abort());panel.querySelector("#v23-ai-form").addEventListener("submit",event=>{event.preventDefault();send();});panel.querySelector("#v23-ai-input").addEventListener("keydown",event=>{if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();send();}});
    panel.querySelector("#v23-ai-disclosure").addEventListener("toggle",refreshAttachmentPreview);
    panel.querySelector("#v23-ai-disclosure").addEventListener("change",refreshAttachmentPreview);
    document.body.append(backdrop,panel,launcher);renderAll();
    document.addEventListener("click",event=>{if(event.target.closest?.("nav.side a[data-page],button[data-v23-page]"))setTimeout(refreshPageContext,0);});
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&open)closePanel();});
  }
  function refreshAttachmentPreview(){
    const disclosure=document.getElementById("v23-ai-disclosure");
    if(!open||!disclosure?.open)return;
    const preferences=selectedAttachments();
    const message=document.getElementById("v23-ai-input").value.trim().slice(0,6000);
    const context=buildContext(preferences);
    delete context.metadata.capturedAt;
    const preview=document.getElementById("v23-ai-context-preview");
    const content=JSON.stringify({message,recentChat:selectedHistory(preferences),context},null,2);
    if(preview.textContent!==content)preview.textContent=content;
  }
  function refreshPageContext(){
    const title=activeTitle();const context=document.getElementById("v23-ai-context");if(context){context.textContent="";[title,(STATE?.profile==="michael"?"Michael":"Custom"),"Target "+STATE?.targetAge,"Likely "+((Number(STATE?.likely)||0)*100).toFixed(1)+"%"].forEach(text=>{const span=document.createElement("span");span.textContent=text;context.appendChild(span);});}
    const launcherPage=document.getElementById("v23-ai-launcher-page");if(launcherPage)launcherPage.textContent=title;
    const prompts=document.getElementById("v23-ai-prompts");if(prompts){prompts.textContent="";promptSet().forEach(([label,prompt])=>{const button=document.createElement("button");button.type="button";button.textContent=label;button.disabled=streaming;button.addEventListener("click",()=>{
      const input=document.getElementById("v23-ai-input");input.value=prompt;input.focus();renderAll();
    });prompts.appendChild(button);});}
    refreshAttachmentPreview();
  }
  function renderMessages(){
    const root=document.getElementById("v23-ai-messages");if(!root)return;root.textContent="";
    messages.forEach(message=>{const article=document.createElement("article");article.className="v23-ai-message "+message.role;const meta=document.createElement("div");meta.className="v23-ai-meta";const who=document.createElement("b");who.textContent=message.role==="user"?"You":"V23 AI";const time=document.createElement("time");try{time.textContent=new Intl.DateTimeFormat("en-AU",{hour:"numeric",minute:"2-digit"}).format(new Date(message.createdAt));}catch(e){}meta.append(who,time);const body=document.createElement("div");body.className="v23-ai-body";body.textContent=message.content||(streaming&&message.role==="model"?"Reviewing the current V23 page…":"");if(!message.content&&streaming)body.classList.add("v23-ai-thinking");article.append(meta,body);root.appendChild(article);});
    root.scrollTop=root.scrollHeight;
  }
  function renderAll(){renderMessages();refreshPageContext();const sendButton=document.getElementById("v23-ai-send");const stopButton=document.getElementById("v23-ai-stop");const input=document.getElementById("v23-ai-input");if(sendButton)sendButton.disabled=streaming||!input?.value.trim();if(stopButton)stopButton.hidden=!streaming;if(input)input.disabled=streaming;}
  function openPanel(){open=true;const panel=document.getElementById("v23-ai-panel");panel.inert=false;panel.classList.add("open");document.querySelector(".v23-ai-backdrop")?.classList.add("open");document.getElementById("v23-ai-launcher")?.setAttribute("aria-expanded","true");renderAll();setTimeout(()=>document.getElementById("v23-ai-input")?.focus(),60);}
  function closePanel(){open=false;const panel=document.getElementById("v23-ai-panel");panel.classList.remove("open");panel.inert=true;document.querySelector(".v23-ai-backdrop")?.classList.remove("open");const launcher=document.getElementById("v23-ai-launcher");launcher?.setAttribute("aria-expanded","false");launcher?.focus();}
  function resetChat(){abortController?.abort();messages=[welcome()];streaming=false;document.getElementById("v23-ai-error")?.setAttribute("hidden","");try{localStorage.removeItem(CHAT_KEY);}catch(e){}renderAll();}
  async function loadReference(){if(referenceText)return referenceText;try{const response=await fetch(referenceUrl(),{cache:"force-cache"});if(response.ok)referenceText=await response.text();}catch(e){}return referenceText;}
  function append(idValue,text){const message=messages.find(item=>item.id===idValue);if(message)message.content+=text;renderMessages();}
  async function send(){
    const input=document.getElementById("v23-ai-input");const content=String(input?.value??"").trim();if(!content||streaming)return;
    const preferences=selectedAttachments();
    const context=buildContext(preferences);
    const user={id:id("user"),role:"user",createdAt:now(),content:content.slice(0,6000)};const assistant={id:id("model"),role:"model",createdAt:now(),content:""};const conversation=selectedHistory(preferences).concat(user);messages=messages.concat(user,assistant).slice(-MAX_HISTORY);if(input)input.value="";streaming=true;const error=document.getElementById("v23-ai-error");if(error){error.hidden=true;error.textContent="";}abortController=new AbortController();renderAll();
    try{
      const modelReference=await loadReference();context.modelReference=modelReference;
      const response=await fetch(endpoint(),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages:conversation,context}),signal:abortController.signal});
      if(!response.ok){const payload=await response.json().catch(()=>({}));throw new Error(payload.error||"The V23 adviser is temporarily unavailable.");}if(!response.body)throw new Error("The adviser returned an empty response.");
      const reader=response.body.getReader();const decoder=new TextDecoder();let buffer="",received=false;
      while(true){const chunk=await reader.read();buffer+=decoder.decode(chunk.value||new Uint8Array(),{stream:!chunk.done});const lines=buffer.split("\n");buffer=chunk.done?"":(lines.pop()||"");for(const raw of lines){const line=raw.trim();if(!line.startsWith("data:"))continue;const data=line.slice(5).trim();if(!data||data==="[DONE]")continue;try{const parsed=JSON.parse(data);if(parsed.error)throw new Error(parsed.error);if(parsed.text){received=true;append(assistant.id,parsed.text);}}catch(parseError){if(parseError instanceof SyntaxError){received=true;append(assistant.id,data);}else throw parseError;}}if(chunk.done)break;}
      if(!received)append(assistant.id,"I did not receive a usable answer. Please try again.");
    }catch(requestError){if(abortController?.signal.aborted)append(assistant.id,"\n\nResponse stopped.");else{const message=requestError instanceof Error?requestError.message:"The V23 adviser is temporarily unavailable.";if(error){error.textContent=message;error.hidden=false;}append(assistant.id,"The AI review could not complete. Your V23 controls, calculations and saved settings are unaffected.");}}
    finally{abortController=null;streaming=false;saveMessages();renderAll();}
  }
  function start(){makeUI();const input=document.getElementById("v23-ai-input");input?.addEventListener("input",renderAll);setInterval(()=>{if(open)refreshPageContext();},1200);}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>setTimeout(start,0));else setTimeout(start,0);
})();
