// ================================================================
// Apparence sobre — partie « comportement » (27/12/2026), avec src/css/sobre.css
//  1. Bloc « À faire » en tête du tableau de bord (réutilise chargerTaches / allerTache de 20)
//  2. Salutation selon l'heure dans le bandeau du tableau de bord
//  3. Menu de l'en-tête de l'espace membre (Actualiser / Créer une association / Se déconnecter)
//  4. Téléphone : barre d'onglets en bas de l'espace membre (4 onglets + « Plus »)
//  5. Pas d'émojis dans les titres, boutons, onglets et menus de travail (ils restent dans les
//     messages, la bannière des fêtes et les boutons qui ne contiennent qu'une icône)
// ================================================================

// ── 1. « À faire » ───────────────────────────────────────────────
function _nkAFairePhrase(x){
  var t=String(x.txt||"");
  if(/^Aucune?\b/.test(t)||x.nb<=0)return esc(t)+".";
  var debut=/^[A-ZÀ-Ý][a-zà-ÿ]/.test(t)?t.charAt(0).toLowerCase()+t.slice(1):t; // « PV » reste en majuscules
  return '<strong>'+x.nb+'</strong> '+esc(debut)+".";
}
function nkAFaireRendre(){
  var dash=E("page-dashboard");if(!dash||window._DEMO_MODE)return;
  var box=E("dash-afaire");
  if(!box){
    box=document.createElement("section");box.id="dash-afaire";box.className="nk-afaire";
    var stats=E("dash-stats");
    if(stats&&stats.parentNode===dash)dash.insertBefore(box,stats);else dash.insertBefore(box,dash.firstChild);
  }
  var role=typeof _tachesRole==="function"?_tachesRole():"";
  if(typeof chargerTaches!=="function"||!isAdmin()||role==="commissaire"){box.style.display="none";return;}
  box.style.display="";
  chargerTaches(false).then(function(L){
    L=L||[];
    var h='<h2 class="nk-titre">À faire</h2>';
    if(!L.length)h+='<div class="nk-afaire-l nk-afaire-vide">Rien en attente : tout est à jour.</div>';
    else h+=L.map(function(x,i){
      return '<div class="nk-afaire-l"><span>'+_nkAFairePhrase(x)+'</span><button type="button" class="nk-lien" onclick="allerTache('+i+')">Traiter</button></div>';
    }).join("");
    box.innerHTML=h;
  },function(){box.style.display="none";});
}
(function(){
  if(typeof rDash!=="function")return;
  var _rDash=rDash;
  rDash=function(){
    var r=_rDash.apply(this,arguments);
    try{nkAFaireRendre();}catch(e){console.warn("[apparence] à faire",e);}
    return r;
  };
})();
// Démo : même bloc, avec des lignes d'exemple
(function(){
  if(typeof rDashDemo!=="function")return;
  var _d=rDashDemo;
  rDashDemo=function(){
    var r=_d.apply(this,arguments);
    var dash=E("page-dashboard");
    if(dash&&!E("dash-afaire")){
      var box=document.createElement("section");box.id="dash-afaire";box.className="nk-afaire";
      box.innerHTML='<h2 class="nk-titre">À faire</h2>'+
        '<div class="nk-afaire-l"><span><strong>3</strong> paiements déclarés par des membres à valider.</span><button type="button" class="nk-lien">Traiter</button></div>'+
        '<div class="nk-afaire-l"><span>Réunion du <strong>samedi 16 janvier</strong> : 8 réponses sur 11.</span><button type="button" class="nk-lien">Voir</button></div>'+
        '<div class="nk-afaire-l"><span><strong>1</strong> PV de réunion à valider.</span><button type="button" class="nk-lien">Traiter</button></div>';
      dash.insertBefore(box,dash.firstChild);
    }
    return r;
  };
})();

// ── 2. Salutation ────────────────────────────────────────────────
(function(){
  if(typeof updateDashBanner!=="function")return;
  var _u=updateDashBanner;
  updateDashBanner=function(){
    var r=_u.apply(this,arguments);
    var g=document.querySelector("#dash-welcome-banner .dash-greeting-text");
    if(g){
      var h=new Date().getHours(),p=(typeof ud!=="undefined"&&ud&&ud.prenom)?String(ud.prenom).trim():"";
      g.textContent=(h>=18||h<5?"Bonsoir":"Bonjour")+(p?" "+p:"");
    }
    return r;
  };
})();

// ── 3. Menu de l'en-tête membre ──────────────────────────────────
function nkMbMenu(ev){
  var m=E("mb-menu");if(!m)return;
  if(ev&&ev.stopPropagation)ev.stopPropagation();
  var ouvrir=m.style.display==="none"&&!!ev;
  m.style.display=ouvrir?"block":"none";
}
document.addEventListener("click",function(e){
  var m=E("mb-menu");
  if(m&&m.style.display!=="none"&&!m.contains(e.target))m.style.display="none";
});

// ── 4. Barre d'onglets du bas (téléphone) ────────────────────────
var NK_ONGLET_ICO={
  accueil:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  finances:'<path d="M4 7h16v12H4zM4 7l2-3h12l2 3M15 13h2"/>',
  reunions:'<rect x="3.5" y="5" width="17" height="15" rx="1.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  tontine:'<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4"/>',
  messages:'<path d="M4 5h16v11H9l-5 4z"/>',
  plus:'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>'
};
var NK_ONGLET_NOM={accueil:"Accueil",finances:"Finances",reunions:"Réunions",tontine:"Tontine",messages:"Discussion",votes:"Votes",va:"Vente Argent",bilans:"Bilans",aide:"Aide",echeances:"Échéances"};
function _nkOngletsMembre(){
  return Array.prototype.map.call(document.querySelectorAll('#mb-tabs-nav [id^="mbtb-"]'),function(b){return b.id.slice(5);});
}
function _nkBadge(id){
  var b=E("mbtb-"+id);if(!b)return 0;
  var n=0;b.querySelectorAll("span").forEach(function(s){var v=parseInt(s.textContent,10);if(v>0&&/var\(--red\)|#e5534b|red/.test(s.getAttribute("style")||""))n+=v;});
  return n;
}
function _nkNomOnglet(id){
  if(NK_ONGLET_NOM[id])return NK_ONGLET_NOM[id];
  var b=E("mbtb-"+id);return b?b.textContent.replace(/\d+$/,"").trim():id;
}
function nkBarreMembre(){
  var nav=E("mb-tabs-nav"),ecran=E("screen-membre");
  var barre=E("nk-mb-barre");
  if(!nav||!ecran||ecran.style.display==="none"){if(barre)barre.style.display="none";return;}
  var ids=_nkOngletsMembre();if(!ids.length)return;
  var prim=["accueil","finances","reunions",ids.indexOf("tontine")>=0?"tontine":"messages"].filter(function(i){return ids.indexOf(i)>=0;});
  var autres=ids.filter(function(i){return prim.indexOf(i)<0;});
  var actif=window._mbActiveTab||"accueil";
  if(!barre){barre=document.createElement("nav");barre.id="nk-mb-barre";document.body.appendChild(barre);}
  barre.style.display="";
  var item=function(id,nom,ico,onclick,on,badge){
    return '<button type="button" class="nk-mb-it'+(on?' on':'')+'" onclick="'+onclick+'">'+
      (badge?'<span class="nk-mb-pt"></span>':'')+
      '<svg viewBox="0 0 24 24">'+ico+'</svg><span>'+nom+'</span></button>';
  };
  var autresBadge=autres.reduce(function(s,i){return s+_nkBadge(i);},0);
  barre.innerHTML=prim.map(function(id){return item(id,_nkNomOnglet(id),NK_ONGLET_ICO[id]||NK_ONGLET_ICO.plus,"nkOngletBas(\x27"+id+"\x27)",actif===id,_nkBadge(id)>0);}).join("")+
    (autres.length?item("plus","Plus",NK_ONGLET_ICO.plus,"nkOngletsPlus()",autres.indexOf(actif)>=0,autresBadge>0):"");
}
function nkOngletBas(id){
  var p=E("nk-mb-plus");if(p)p.style.display="none";
  switchMbTab(id);window.scrollTo(0,0);
}
function nkOngletsPlus(){
  var p=E("nk-mb-plus");
  if(p&&p.style.display!=="none"){p.style.display="none";return;}
  var ids=_nkOngletsMembre();
  var prim=["accueil","finances","reunions",ids.indexOf("tontine")>=0?"tontine":"messages"];
  var autres=ids.filter(function(i){return prim.indexOf(i)<0;});
  if(!p){p=document.createElement("div");p.id="nk-mb-plus";document.body.appendChild(p);}
  p.innerHTML=autres.map(function(id){
    var n=_nkBadge(id);
    return '<button type="button" onclick="nkOngletBas(\x27'+id+'\x27)"><span>'+esc(_nkNomOnglet(id))+'</span>'+(n?'<span class="nk-mb-nb">'+n+'</span>':'')+'</button>';
  }).join("");
  p.style.display="block";
}
document.addEventListener("click",function(e){
  var p=E("nk-mb-plus");
  if(p&&p.style.display!=="none"&&!p.contains(e.target)&&!(e.target.closest&&e.target.closest("#nk-mb-barre")))p.style.display="none";
});
(function(){
  if(typeof switchMbTab==="function"){
    var _s=switchMbTab;
    switchMbTab=function(){var r=_s.apply(this,arguments);try{nkBarreMembre();}catch(e){}return r;};
  }
  if(typeof renderMembrePortal==="function"){
    var _r=renderMembrePortal;
    renderMembrePortal=function(){
      var r=_r.apply(this,arguments);
      try{nkBarreMembre();setTimeout(nkBarreMembre,1500);}catch(e){}
      return r;
    };
  }
  if(typeof showSS==="function"){
    var _ss=showSS;
    showSS=function(n){var r=_ss.apply(this,arguments);if(n!=="membre"){var b=E("nk-mb-barre");if(b)b.style.display="none";var p=E("nk-mb-plus");if(p)p.style.display="none";}return r;};
  }
})();

// ── 5. Pas d'émojis dans l'interface de travail ──────────────────
var NK_EMO=/(?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u200D|\u20E3|\p{Extended_Pictographic}|\p{Emoji_Modifier})*[ \u00A0]?/gu;
var NK_EMO_TEST=/\p{Extended_Pictographic}/u;
var NK_EMO_SEL='button,.btn,.card-title,.tab,.nav-label,.nav-item,.ni,.topbar-title,.stat-label,th,h1,h2,h3,h4,label,option,optgroup,.alert,.badge,summary,[id^="mbtb-"]';
var NK_EMO_GARDER='#landing-page,.nk-fetes-banner,#nk-recap,#nk-neige,#nk-confettis,#mb-chat-zone,#page-messagerie,.nk-garder-emoji,textarea';
function _nkSansEmoji(el){
  if(!el||el.nodeType!==1||(el.closest&&el.closest(NK_EMO_GARDER)))return;
  var t=el.textContent||"";
  if(!NK_EMO_TEST.test(t))return;
  if(!t.replace(NK_EMO,"").replace(/\s+/g,""))return; // bouton fait seulement d'une icône : on le garde
  var w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,null),n;
  while((n=w.nextNode())){
    if(NK_EMO_TEST.test(n.nodeValue)){
      var v=n.nodeValue.replace(NK_EMO,"");
      if(v!==n.nodeValue)n.nodeValue=v;
    }
  }
  if(el.tagName==="OPTION"||el.tagName==="OPTGROUP"){if(el.label&&NK_EMO_TEST.test(el.label))el.label=el.label.replace(NK_EMO,"");}
}
function _nkSansEmojiDans(racine){
  if(!racine||racine.nodeType!==1)return;
  if(racine.matches&&racine.matches(NK_EMO_SEL))_nkSansEmoji(racine);
  var L=racine.querySelectorAll?racine.querySelectorAll(NK_EMO_SEL):[];
  for(var i=0;i<L.length;i++)_nkSansEmoji(L[i]);
}
(function(){
  if(typeof MutationObserver==="undefined")return;
  var aTraiter=new Set(),prevu=false;
  function vider(){
    prevu=false;
    aTraiter.forEach(function(el){
      if(!el.isConnected)return;
      _nkSansEmojiDans(el);
      var p=el.closest&&el.closest(NK_EMO_SEL);if(p&&p!==el)_nkSansEmoji(p);
    });
    aTraiter.clear();
  }
  var obs=new MutationObserver(function(muts){
    for(var i=0;i<muts.length;i++){
      var m=muts[i];
      if(m.type==="childList"){
        if(m.target&&m.target.nodeType===1)aTraiter.add(m.target);
      }else if(m.type==="characterData"&&m.target.parentElement){
        aTraiter.add(m.target.parentElement);
      }
    }
    if(!prevu){prevu=true;(window.requestAnimationFrame||setTimeout)(vider);}
  });
  function demarrer(){
    _nkSansEmojiDans(document.body);
    obs.observe(document.body,{childList:true,subtree:true,characterData:true});
  }
  if(document.body)demarrer();else document.addEventListener("DOMContentLoaded",demarrer);
})();
