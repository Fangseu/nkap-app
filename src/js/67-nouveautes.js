// ================================================================
// NOUVEAUTÉS (28/12/2026)
// 1. Fenêtre « Quoi de neuf » montrée une fois après une mise à jour
//    (texte différent pour les membres et pour le bureau).
// 2. Historique « Nouveautés » en tête de l'onglet Aide (membre) et du Guide (bureau).
// 3. Bandeau « Nouvelle version disponible — Recharger » : build.js écrit
//    /version.json et remplace __NK_VERSION__ ; une page restée ouverte compare.
// Pour annoncer une mise à jour : ajouter une entrée EN TÊTE de NK_NOUVEAUTES
// (id = date AAAA-MM-JJ, lignes courtes, sans émoji, une liste vide = rien à montrer).
// ================================================================
var NK_NOUVEAUTES=[
  {id:"2026-12-28b",titre:"Décembre 2026 (suite)",
   membres:[],
   bureau:[
     "Discussion : trois nouvelles fonctions à activer dans Configuration → Discussion.",
     "Annonce officielle : épinglée en haut, vous voyez qui l'a lue et vous pouvez relancer les autres.",
     "Points pour l'ordre du jour : les membres proposent et soutiennent (+1), vous retenez ou écartez.",
     "Carte de soutien : chacun laisse un mot pour un membre (deuil, naissance, mariage…), puis vous remettez la carte."
   ]},
  {id:"2026-12-28",titre:"Décembre 2026",
   membres:[
     "Discussion : touchez un message pour y répondre, réagissez d'un geste, et tapez @ pour citer un membre.",
     "Réunions : dites si vous venez et ajoutez une remarque, par exemple « j'arriverai en retard ».",
     "Profil : touchez votre photo pour la changer.",
     "Nouveau look, plus sobre. Sur téléphone, les onglets sont en bas de l'écran."
   ],
   bureau:[
     "Tableau de bord : le bloc « À faire » rassemble ce qui attend une action.",
     "Réunions régulières : option « Jour à fixer plus tard » quand le mois est connu mais pas le jour.",
     "Configuration → Réunions : vous pouvez montrer aux membres qui vient (avec les noms).",
     "Les membres peuvent ajouter une remarque à leur présence ; vous la voyez dans la colonne Réponses.",
     "Discussion : répondre à un message, réactions et @mention.",
     "Configuration → Discussion : choisissez ce que propose la Discussion (réponses, réactions, @mention, wizz) ou désactivez-la.",
     "Accès membres : un membre qui a déjà un compte Nkap. reçoit un e-mail « Rejoindre l'association », sans nouveau mot de passe."
   ]}
];
var NK_VERSION="__NK_VERSION__";

function _nkNouvCle(public_){return "nk_nouv_vu_"+public_+"_"+((window.CU&&CU.id)||"x");}
function _nkNouvListe(e,public_){return (public_==="bureau"?e.bureau:e.membres)||[];}
// Entrées pas encore vues (au plus 2) ; un compte créé après l'entrée ne la voit pas
function _nkNouvAVoir(public_){
  if(!window.CU||window._DEMO_MODE||window._supportActif)return [];
  var vu=lsGet(_nkNouvCle(public_),"");
  var cree=String((CU&&CU.created_at)||"").slice(0,10);
  return NK_NOUVEAUTES.filter(function(e){
    return _nkNouvListe(e,public_).length&&e.id>vu&&!(cree&&cree>e.id);
  }).slice(0,2);
}
function nkNouveautesFenetre(public_){
  if(E("nk-nouv"))return;
  var L=_nkNouvAVoir(public_);
  if(!L.length){if(NK_NOUVEAUTES[0])lsSet(_nkNouvCle(public_),NK_NOUVEAUTES[0].id);return;}
  var d=document.createElement("div");d.id="nk-nouv";
  d.innerHTML='<div class="nk-nouv-boite" role="dialog" aria-modal="true" aria-labelledby="nk-nouv-t">'+
    '<div class="nk-nouv-t" id="nk-nouv-t">Quoi de neuf dans Nkap.</div>'+
    L.map(function(e){return '<div class="nk-nouv-d">'+esc(e.titre||e.id)+'</div><ul>'+_nkNouvListe(e,public_).map(function(x){return '<li>'+esc(x)+'</li>';}).join("")+'</ul>';}).join("")+
    '<div class="nk-nouv-b"><button type="button" class="nk-lien" onclick="nkNouveautesFermer(\''+public_+'\',true)">Toutes les nouveautés</button>'+
    '<button type="button" class="btn btn-primary" onclick="nkNouveautesFermer(\''+public_+'\')">Compris</button></div></div>';
  d.addEventListener("click",function(ev){if(ev.target===d)nkNouveautesFermer(public_);});
  document.body.appendChild(d);
}
function nkNouveautesFermer(public_,voirTout){
  if(NK_NOUVEAUTES[0])lsSet(_nkNouvCle(public_),NK_NOUVEAUTES[0].id);
  var d=E("nk-nouv");if(d)d.remove();
  if(voirTout){
    if(public_==="bureau"){if(typeof G==="function")G("guide");}
    else if(typeof switchMbTab==="function"){switchMbTab("aide");window.scrollTo(0,0);}
  }
}
// Historique complet (onglet Aide / page Guide)
function nkNouveautesHTML(public_){
  var L=NK_NOUVEAUTES.filter(function(e){return _nkNouvListe(e,public_).length;});
  if(!L.length)return "";
  return '<details class="card nk-nouv-hist" style="margin-bottom:14px"'+(L.length===1?' open':'')+'><summary class="nk-titre" style="cursor:pointer;font-size:17px">Nouveautés</summary>'+
    L.map(function(e){return '<div class="nk-nouv-d">'+esc(e.titre||e.id)+'</div><ul>'+_nkNouvListe(e,public_).map(function(x){return '<li>'+esc(x)+'</li>';}).join("")+'</ul>';}).join("")+
    '</details>';
}
(function(){
  var css=document.createElement("style");
  css.textContent=
    '#nk-nouv{position:fixed;inset:0;background:rgba(17,24,39,.45);z-index:9000;display:flex;align-items:center;justify-content:center;padding:16px}'+
    '.nk-nouv-boite{background:var(--card,#fff);border-radius:8px;max-width:440px;width:100%;max-height:85vh;overflow:auto;padding:22px 22px 18px}'+
    '.nk-nouv-t{font-family:var(--nk-serif,serif);font-size:22px;font-weight:600;color:var(--text);margin-bottom:6px}'+
    '.nk-nouv-d{font-size:12px;font-weight:600;color:var(--text3);margin-top:10px}'+
    '#nk-nouv ul,.nk-nouv-hist ul{margin:6px 0 0;padding-left:18px;font-size:14px;line-height:1.55;color:var(--text2)}'+
    '#nk-nouv li,.nk-nouv-hist li{margin-bottom:5px}'+
    '.nk-nouv-b{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:16px}'+
    '.nk-nouv-b .nk-lien{background:none;border:none;padding:0;cursor:pointer;font-size:13px;color:var(--accent-ink);text-decoration:underline}'+
    '#nk-maj{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:8999;background:#111827;color:#fff;border-radius:8px;padding:9px 10px 9px 14px;font-size:13px;display:flex;align-items:center;gap:10px;max-width:calc(100% - 20px)}'+
    '#nk-maj button{background:#fff;color:#111827;border:none;border-radius:6px;padding:6px 12px;font-weight:600;font-size:13px;cursor:pointer;white-space:nowrap}'+
    '#nk-maj .nk-maj-x{background:none;color:#fff;padding:0 4px;font-size:18px}';
  document.head.appendChild(css);

  // Espace membre : fenêtre + historique en tête de l'onglet Aide
  if(typeof renderMembrePortal==="function"){
    var _r=renderMembrePortal;
    renderMembrePortal=function(){
      var res=_r.apply(this,arguments);
      try{
        var aide=E("mbt-aide");
        if(aide&&!aide.querySelector(".nk-nouv-hist"))aide.insertAdjacentHTML("afterbegin",nkNouveautesHTML("membres"));
        setTimeout(function(){var s=E("screen-membre");if(s&&s.style.display!=="none")nkNouveautesFenetre("membres");},1800);
      }catch(e){}
      return res;
    };
  }
  // Bureau : fenêtre sur le tableau de bord + historique en tête du Guide
  if(typeof rDash==="function"){
    var _d=rDash;
    rDash=function(){
      var res=_d.apply(this,arguments);
      try{setTimeout(function(){var p=E("page-dashboard");if(p&&p.offsetParent!==null)nkNouveautesFenetre("bureau");},1800);}catch(e){}
      return res;
    };
  }
  if(typeof rGuide==="function"){
    var _g=rGuide;
    rGuide=function(){
      var res=_g.apply(this,arguments);
      try{var c=E("guide-content");if(c&&!c.querySelector(".nk-nouv-hist"))c.insertAdjacentHTML("afterbegin",nkNouveautesHTML("bureau"));}catch(e){}
      return res;
    };
  }

  // Nouvelle version en ligne alors que la page est restée ouverte
  var dernierCtl=0;
  function verifierVersion(){
    if(NK_VERSION.indexOf("__")===0||E("nk-maj")||!window.fetch)return;
    if(Date.now()-dernierCtl<5*60*1000)return;
    dernierCtl=Date.now();
    fetch("/version.json?t="+Date.now(),{cache:"no-store"}).then(function(r){return r.ok?r.json():null;}).then(function(j){
      if(!j||!j.v||j.v===NK_VERSION||E("nk-maj"))return;
      var b=document.createElement("div");b.id="nk-maj";b.setAttribute("role","status");
      b.innerHTML='<span>Une nouvelle version de Nkap. est disponible.</span>'+
        '<button type="button" onclick="location.reload()">Recharger</button>'+
        '<button type="button" class="nk-maj-x" aria-label="Plus tard" title="Plus tard" onclick="this.parentNode.remove()">×</button>';
      document.body.appendChild(b);
    }).catch(function(){});
  }
  document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible")verifierVersion();});
  setInterval(verifierVersion,15*60*1000);
})();
