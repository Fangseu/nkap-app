// ══════════════════════════════════════════════════════════════
// CONFIGURATION EN ONGLETS
// asso · reunions · argent · bureau · outils · danger
// Le dernier onglet ouvert est mémorisé ; ouvrirConfig('reunions') ouvre
// la page directement sur un onglet (depuis une tâche, un lien…).
// Tous les champs restent dans la page : saveConf() enregistre l'ensemble,
// quel que soit l'onglet d'où on clique.
// ══════════════════════════════════════════════════════════════
var CFG_ONGLETS=["asso","reunions","argent","bureau","outils","discussion","danger"];
(function(){
  if(document.getElementById("cfg-css"))return;
  var s=document.createElement("style");s.id="cfg-css";
  s.textContent=
    ".cfg-tabs{display:flex;gap:6px;overflow-x:auto;padding:2px 2px 10px;margin-bottom:6px;scrollbar-width:thin;-webkit-overflow-scrolling:touch}"+
    ".cfg-tab{flex:0 0 auto;border:1px solid var(--border);background:var(--bg2);color:var(--text2);border-radius:999px;padding:8px 14px;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit;white-space:nowrap}"+
    ".cfg-tab:hover{color:var(--text);border-color:var(--accent)}"+
    ".cfg-tab.on{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}"+
    ".cfg-tab[data-cfg=danger].on{background:var(--red);border-color:var(--red);color:#fff}"+
    ".cfg-panel{display:none}.cfg-panel.on{display:block}"+
    ".cfg-save{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:14px}"+
    ".cfg-save-msg{font-size:13px;font-weight:600}";
  document.head.appendChild(s);
})();
function cfgOnglet(id){
  if(CFG_ONGLETS.indexOf(id)<0)id="asso";
  document.querySelectorAll("#page-configuration .cfg-tab").forEach(function(b){var on=b.getAttribute("data-cfg")===id;b.classList.toggle("on",on);b.setAttribute("aria-selected",on?"true":"false");});
  document.querySelectorAll("#page-configuration .cfg-panel").forEach(function(p){p.classList.toggle("on",p.getAttribute("data-cfg")===id);});
  try{localStorage.setItem("nk_cfg_onglet",id);}catch(e){}
}
function ouvrirConfig(id){window._cfgOngletDemande=id;G("configuration");}
(function(){
  var dernier="asso";try{dernier=localStorage.getItem("nk_cfg_onglet")||"asso";}catch(e){}
  cfgOnglet(dernier);
  if(typeof G!=="function")return;
  var _G0=G;
  G=function(p){
    var r=_G0.apply(this,arguments);
    if(p==="configuration"&&window._cfgOngletDemande){cfgOnglet(window._cfgOngletDemande);window._cfgOngletDemande=null;}
    return r;
  };
})();
