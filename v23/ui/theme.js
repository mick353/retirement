const RETIREMENT_THEME_STORAGE_KEY="robinson-retirement-theme";
function normaliseRetirementTheme(value){return value==="dark"||value==="light"?value:null;}
function setRetirementTheme(value){
  const theme=normaliseRetirementTheme(value)||"dark";
  STATE.theme=theme;
  document.documentElement.setAttribute("data-theme",theme);
  const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute("content",theme==="dark"?"#03080f":"#eef3fb");
  try{if(!handoffDraft)localStorage.setItem(RETIREMENT_THEME_STORAGE_KEY,theme);}catch(e){}
  try{const url=new URL(location.href);if(url.searchParams.get("theme")!==theme){url.searchParams.set("theme",theme);history.replaceState(null,"",url.pathname+url.search+url.hash);}}catch(e){}
  return theme;
}
function initialiseRetirementTheme(){
  let stored=null;try{stored=localStorage.getItem(RETIREMENT_THEME_STORAGE_KEY);}catch(e){}
  const queryTheme=normaliseRetirementTheme(new URLSearchParams(location.search).get("theme"));
  return setRetirementTheme(queryTheme||normaliseRetirementTheme(stored)||STATE.theme);
}
