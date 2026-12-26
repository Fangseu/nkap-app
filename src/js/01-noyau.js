


// Global function aliases - must be defined before HTML renders
window.toggleSidebar = function(){ togSB(); };
window.toggleFaq = function(el) {
  var item = el.closest('.faq-item');
  if (!item) return;
  var isOpen = item.classList.contains('active');
  document.querySelectorAll('.faq-item').forEach(function(i){ i.classList.remove('active'); });
  if (!isOpen) item.classList.add('active');
};
// Clé Anthropic — configurée dans Configuration > IA
window.OPENAI_KEY = lsGet('nkap-openai-key', '') || '';
// Fonction qui lit toujours la clé la plus récente
function getOpenAIKey(){
  return (E('s-anthropic-key')||{}).value || window.OPENAI_KEY || lsGet('nkap-openai-key','') || '';
}
var SB_URL="https://nkfzmzbteqrdbyjtgwsh.supabase.co";

// Aliases pour compatibilite HTML
window.goto = G;
window.G = G;
var toggleSidebar = togSB;
window.toggleSidebar = togSB;
var closeSidebar = closeSB;
var swTab = swT;
var openModalMembre = openMM;
var switchAuthTab = function(t){ aTab(t==='login'?0:1); };
var authTab = switchAuthTab;
var addCotisation = addCot;
var addAdhesion = addAdh;
var addRetard = addRet;
var addAmende = addAm;
var addSortieCaisse = addFC;
var addVirement = addVir;
var previewDon = prvDon;
var saveReunion = saveReun;
var loadConfPage = loadConf;
var forgotPwd = dofPwd;
var doForgotPassword = dofPwd;
var resetSetup = resetSU;
var saveSetup = doSetup;
function closeModal(id){ closeMO(id); }
function openModal(id){ openMO(id); }

var SUPERADMIN_EMAIL="superadmin@mboa.app";
var IS_SUPERADMIN=false;
var SB_KEY="__SUPABASE_ANON_KEY__";
var sb=null,CU=null,CA=null,MC=[],FC={};
var DEVISE_MAP={"EUR":"€","USD":"$","GBP":"£","XAF":"FCFA","XOF":"CFA","MAD":"DH","TND":"DT","DZD":"DA","CAD":"$CA","CHF":"CHF"};
// Safe localStorage helpers (crash en navigation privée iOS sinon)
// ── Système de toast (remplace alert() informatifs) ─────────────
function toast(msg, type, duration){
  type = type||'info';
  duration = duration||3500;
  var icons = {success:'✅',error:'❌',warning:'⚠️',info:'ℹ️'};
  var container = document.getElementById('toast-container');
  if(!container){ // fallback si pas encore dans DOM
    try{alert(msg);}catch(e){}
    return;
  }
  var t = document.createElement('div');
  t.className = 'nkap-toast ' + type;
  t.innerHTML = '<span class="nkap-toast-icon">'+icons[type]+'</span>'+
    '<span class="nkap-toast-msg">'+String(msg).replace(/</g,'&lt;')+'</span>'+
    '<span class="nkap-toast-close">✕</span>';
  t.querySelector('.nkap-toast-close').onclick = function(){ removeToast(t); };
  t.onclick = function(e){ if(e.target!==t.querySelector('.nkap-toast-close')) removeToast(t); };
  container.appendChild(t);
  // Auto-remove
  var timer = setTimeout(function(){ removeToast(t); }, duration);
  t._timer = timer;
}
function removeToast(el){
  if(!el||!el.parentNode)return;
  clearTimeout(el._timer);
  el.style.animation='toastOut .3s ease forwards';
  setTimeout(function(){if(el.parentNode)el.parentNode.removeChild(el);},300);
}
// Raccourcis
function toastOk(msg){toast(msg,'success');}
function toastErr(msg){toast(msg,'error',5000);}
function toastWarn(msg){toast(msg,'warning',4000);}
function toastInfo(msg){toast(msg,'info');}

// Catch global pour les erreurs Supabase non gérées
function sbErr(context){
  return function(err){
    toastErr('Erreur réseau'+(context?' ('+context+')':'')+': '+(err&&err.message?err.message:String(err)));
    console.error('[Supabase]', context, err);
  };
}
// Filet de sécurité : beaucoup d'écrans enchaînent Promise.all(...).then(...) sans .catch.
// Une erreur (réseau ou bug d'affichage) laissait alors l'écran vide sans aucun message.
// On prévient l'utilisateur (au plus une fois toutes les 10 s) au lieu d'échouer en silence.
var _lastUnhandledToast=0;
window.addEventListener('unhandledrejection',function(ev){
  var r=ev&&ev.reason;
  if(r&&r.name==='AbortError')return;
  console.error('[Non géré]',r);
  if(Date.now()-_lastUnhandledToast<10000)return;
  _lastUnhandledToast=Date.now();
  try{toastErr("Un problème est survenu pendant le chargement. Vérifiez votre connexion puis réessayez.");}catch(e){}
});

// ================================================================
// HELPERS FINANCIERS — Production-grade
// Application financière : zéro NaN, zéro Infinity, zéro négatif
// ================================================================

// parseMontant(v, opts) — conversion montant robuste
// opts.max     : montant maximum autorisé (défaut: 999999)
// opts.min     : montant minimum autorisé (défaut: 0)
// opts.decimals: nb décimales (défaut: 2, pour arrondi financier)
// opts.allowZero: autoriser 0 (défaut: true)
// Retourne toujours un Number valide ≥ 0, jamais NaN ni Infinity
function parseMontant(v, opts) {
  opts = opts || {};
  var max = opts.max !== undefined ? opts.max : 999999;
  var min = opts.min !== undefined ? opts.min : 0;
  var dec = opts.decimals !== undefined ? opts.decimals : 2;

  // 1. Convertir en string propre
  var s = String(v == null ? '' : v)
    .trim()
    .replace(/\s/g, '')          // supprimer espaces (1 000 → 1000)
    .replace(/€|XAF|CFA|FCFA|\$|£/g, '') // supprimer symboles monétaires
    .replace(/,/g, '.')          // virgule → point (fr-FR)
    .replace(/[^\d.\-]/g, '');   // supprimer tout sauf chiffres, point, tiret

  // 2. Gérer les formats avec plusieurs points (1.000.50 → invalide)
  var dotCount = (s.match(/\./g) || []).length;
  if (dotCount > 1) {
    // Essayer de détecter séparateur milliers (1.000,50 déjà converti en 1.000.50)
    s = s.replace(/\.(?=\d{3})/g, ''); // enlever points de milliers
  }

  // 3. Parser
  var n = parseFloat(s);

  // 4. Validations strictes
  if (isNaN(n))          return 0; // chaîne invalide → 0
  if (!isFinite(n))      return 0; // Infinity/-Infinity → 0
  if (n < min)           return 0; // négatif ou sous le min → 0
  if (n > max)           return max; // trop grand → plafonner

  // 5. Arrondi financier (évite 0.1+0.2=0.30000000000000004)
  return Math.round(n * Math.pow(10, dec)) / Math.pow(10, dec);
}

// parseEntier(v, opts) — pour les entiers (nb parts, durée, année...)
// opts.max, opts.min, opts.fallback
function parseEntier(v, opts) {
  opts = opts || {};
  var fallback = opts.fallback !== undefined ? opts.fallback : 0;
  var max = opts.max !== undefined ? opts.max : 9999;
  var min = opts.min !== undefined ? opts.min : 0;

  var s = String(v == null ? '' : v).trim().replace(/[^\d\-]/g, '');
  var n = parseInt(s, 10); // radix 10 TOUJOURS (évite octal sur '010')

  if (isNaN(n) || !isFinite(n)) return fallback;
  if (n < min) return fallback;
  if (n > max) return max;
  return n;
}

// validateMontant(v, opts) — retourne {valid, value, error}
// Pour les formulaires : feedback utilisateur propre
function validateMontant(v, opts) {
  opts = opts || {};
  var label = opts.label || 'Montant';
  var required = opts.required !== undefined ? opts.required : true;
  var max = opts.max !== undefined ? opts.max : 999999;
  var min = opts.min !== undefined ? opts.min : 0.01;

  var s = String(v == null ? '' : v).trim();

  if (!s || s === '0') {
    if (required) return { valid: false, value: 0, error: label + ' est requis' };
    return { valid: true, value: 0, error: null };
  }

  var n = parseMontant(s, { max: max, min: 0 });
  if (n === 0 && required) return { valid: false, value: 0, error: label + ' invalide (entrez un nombre)' };
  if (n < min) return { valid: false, value: n, error: label + ' doit être supérieur à ' + min };
  if (n > max) return { valid: false, value: n, error: label + ' ne peut pas dépasser ' + max };

  return { valid: true, value: n, error: null };
}
function lsGet(key, def){try{var v=localStorage.getItem(key);return v!==null?JSON.parse(v):def;}catch(e){return def;}}
function lsSet(key, val){try{localStorage.setItem(key,JSON.stringify(val));}catch(e){}}
function lsDel(key){try{localStorage.removeItem(key);}catch(e){}}
function getSym(){return (CA&&CA.devise&&DEVISE_MAP[CA.devise])||"€";}
// Masquer un numéro de téléphone : +33612345678 → +336••••5678
function maskTel(tel){
  if(!tel)return "--";
  var s=String(tel).replace(/\s/g,"");
  if(s.length<=6)return s;
  return s.slice(0,4)+"•".repeat(Math.max(2,s.length-8))+s.slice(-4);
}
// Toggle affichage numéro (masqué ↔ visible, re-masque après 5s)
function toggleTel(el,tel){
  if(!el||!tel)return;
  if(el.dataset.revealed==="1"){
    el.textContent=maskTel(tel);el.dataset.revealed="0";
  } else {
    el.textContent=tel;el.dataset.revealed="1";
    setTimeout(function(){if(el.dataset.revealed==="1"){el.textContent=maskTel(tel);el.dataset.revealed="0";}},5000);
  }
}
// Vérification rôle admin
function isAdmin(){
  if(window._isSuperAdmin)return true;
  if(!CA||!CU)return false;
  // Vérifier dans utilisateurs si cet user est admin de l'association courante
  return window._userRole==="admin"||window._userRole==="superadmin";
}
// Sanitisation XSS — à utiliser pour toute donnée utilisateur dans innerHTML
function esc(s){
  return String(s||"")
    .replace(/&/g,"&amp;")
    .replace(/</g,"&lt;")
    .replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;")
    .replace(/'/g,"&#x27;");
}
// Pour une valeur placée dans une chaîne JS '…' à l'intérieur d'un attribut onclick="…" :
// échappe d'abord pour JS (\ ' retours ligne), puis pour HTML.
function escJs(s){
  return esc(String(s==null?"":s).replace(/\\/g,"\\\\").replace(/'/g,"\\'").replace(/\r?\n/g,"\\n"));
}
// ── Palette (10/12/2026) : la couleur choisie par l'association est toujours rendue lisible ──
// Couleur foncée/moyenne → texte blanc dessus (fond assombri juste ce qu'il faut : contraste ≥ 4,5:1).
// Couleur claire (jaune, or, orange clair…) → on GARDE la couleur et on écrit en foncé dessus
// (classe html.accent-clair, voir app.css).
// --accent : fond (menu, boutons)   --on-accent : texte posé dessus   --accent2 : survol/dégradé
// --accent-ink : pour ÉCRIRE en couleur sur fond blanc (montants, liens, onglet actif)
// --accent-light : fond très pâle. Les couleurs de sens (--green payé, --red impayé, --orange en
// attente) ne dépendent jamais de la couleur de l'association.
var NK_COULEUR_DEFAUT="#1a9e7a";
function nkCouleurValide(hex){return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(hex||"").trim())?String(hex).trim():NK_COULEUR_DEFAUT;}
function nkPalette(hex){
  function rgb(h){h=h.replace("#","");if(h.length===3)h=h.split("").map(function(c){return c+c;}).join("");return [0,2,4].map(function(i){return parseInt(h.substr(i,2),16);});}
  function hx(c){return "#"+c.map(function(v){return ("0"+Math.round(Math.max(0,Math.min(255,v))).toString(16)).slice(-2);}).join("");}
  function lum(c){var a=c.map(function(v){v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);});return 0.2126*a[0]+0.7152*a[1]+0.0722*a[2];}
  function contraste(a,b){var x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);}
  function assombrir(c,f){return c.map(function(v){return v*(1-f);});}
  function melanger(c,b,f){return c.map(function(v,i){return v+(b[i]-v)*f;});}
  function jusqua(c,fond,cible){var f=0,x=c;while(contraste(x,fond)<cible&&f<0.95){f+=0.02;x=assombrir(c,f);}return x;}
  var blanc=[255,255,255],c=rgb(nkCouleurValide(hex)),clair=contraste(c,blanc)<3;
  var fond=clair?c:jusqua(c,blanc,4.5),r=document.documentElement;
  r.classList.toggle("accent-clair",clair);
  r.style.setProperty("--accent",hx(fond));
  r.style.setProperty("--accent2",hx(assombrir(fond,clair?0.08:0.15)));
  r.style.setProperty("--on-accent",clair?"#111827":"#ffffff");
  r.style.setProperty("--accent-ink",hx(jusqua(c,blanc,4.5)));
  r.style.setProperty("--accent-light",hx(melanger(fond,blanc,0.86)));
  return hx(fond);
}
// Configuration : choix d'une couleur (nuancier, sélecteur ou saisie #rrggbb) → aperçu immédiat
function choisirCouleurAsso(hex){
  hex=String(hex||"").trim();if(hex&&hex.charAt(0)!=="#")hex="#"+hex;
  if(!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)){toastErr("Couleur invalide — format #rrggbb");return;}
  if(hex.length===4)hex="#"+hex.slice(1).split("").map(function(c){return c+c;}).join("");
  var a=E("conf-couleur"),b=E("conf-couleur-hex");if(a)a.value=hex.toLowerCase();if(b)b.value=hex.toLowerCase();
  nkPalette(hex);
}
var COLS=["c0","c1","c2","c3","c4","c5"];
function td(){return new Date().toISOString().slice(0,10);}
function fdD(d){return d?new Date(d).toLocaleDateString("fr-FR"):"--";}
// Date d'une réunion : si le jour n'est pas encore fixé (règle « Jour à fixer plus tard »), on n'affiche que le mois
function nkDateReu(r){
  if(!r)return "--";
  if(!r.date_a_confirmer)return fdD(r.date_reunion);
  var M=["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"],p=String(r.date_reunion||"").split("-");
  return "📌 "+(p.length>1?M[(+p[1])-1]+" "+p[0]:"")+" · date à confirmer";
}
function fmt(n){return isNaN(+n)?"0,00":new Intl.NumberFormat("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:2}).format(+n);}
// Solde d'ouverture d'une caisse (table soldes_ouverture : 'principale' | 'cotisations'),
// compté seulement s'il est daté au plus tard de « jusqua » (AAAA-MM-JJ) quand on le précise (PV).
function nkOuverture(rows,caisse,jusqua){return (rows||[]).filter(function(o){return o.caisse===caisse&&(!jusqua||!o.date_solde||o.date_solde<=jusqua);}).reduce(function(s,o){return s+(+o.montant||0);},0);}
function addM(ds,n){var d=new Date(ds);d.setMonth(d.getMonth()+n);return d.toISOString().slice(0,10);}
function ds2(yr){var d=new Date(yr,9,1);while(d.getDay()!==6)d.setDate(d.getDate()+1);d.setDate(d.getDate()+7);return d.toISOString().slice(0,10);}
function saison(){var t=td(),yr=new Date().getFullYear();return t>=ds2(yr)?yr+1:yr;}
function saisonDe(dateStr){var yr=new Date(dateStr).getFullYear();return dateStr>=ds2(yr)?yr+1:yr;}
function debut(){return ds2(saison()-1);}
function dRemb(){return (CA&&CA.duree_remboursement)||3;}
function mCol(id){var i=MC.findIndex(function(x){return x.id===id;});return COLS[Math.max(0,i)%COLS.length];}
// Date d'un retard/amende : colonne réelle date_infraction (date_retard/date_amende = données démo)
function dInfr(x){return (x&&(x.date_infraction||x.date_retard||x.date_amende))||"";}
// ── « Les Sponsors Officiels de la Caisse » : top des retards + amendes PAYÉS sur une saison ──
function calcPodium(retsPayes,amsPayes,debSai,finSai){
  var parM={};
  function add(x,k){
    var d=dInfr(x)||x.date_paiement||"";
    if(!d||d<debSai||d>=finSai)return;
    var p=parM[x.membre_id]||(parM[x.membre_id]={membre_id:x.membre_id,ret:0,am:0,tot:0});
    p[k]+=(+x.montant||0);p.tot+=(+x.montant||0);
  }
  (retsPayes||[]).forEach(function(x){add(x,"ret");});
  (amsPayes||[]).forEach(function(x){add(x,"am");});
  return Object.keys(parM).map(function(k){return parM[k];}).filter(function(p){return p.tot>0;})
    .sort(function(a,b){return b.tot-a.tot;});
}
function podiumH(classement,nomFn,fmtFn,saisonLbl,moiId){
  var medailles=["🥇","🥈","🥉"];
  var top=classement.slice(0,3);
  var h='<div class="card" style="margin-bottom:16px"><div class="card-title">🏆 Les Sponsors Officiels de la Caisse</div>'+
    '<div style="font-size:12px;color:var(--text3);margin-bottom:12px">Saison '+saisonLbl+' — merci à nos plus fidèles contributeurs en retards &amp; amendes 😄</div>';
  if(!top.length)return h+'<div class="empty" style="padding:8px 0">Personne pour l\'instant… tout le monde est à l\'heure 👏</div></div>';
  h+=top.map(function(p,i){
    return '<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border)">'+
      '<span style="font-size:22px;width:28px;text-align:center">'+medailles[i]+'</span>'+
      '<div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(nomFn(p.membre_id))+(p.membre_id===moiId?' <span class="badge badge-yellow">vous</span>':'')+'</div>'+
      '<div style="font-size:11px;color:var(--text3)">⏰ '+fmtFn(p.ret)+' · ⚖️ '+fmtFn(p.am)+'</div></div>'+
      '<span style="font-weight:700;color:var(--accent-ink)">'+fmtFn(p.tot)+'</span></div>';
  }).join("");
  if(moiId){
    var rang=classement.findIndex(function(p){return p.membre_id===moiId;});
    h+='<div style="font-size:12px;color:var(--text2);margin-top:10px">'+(rang<0?'Vous : 0 cette saison — bravo, vous ne sponsorisez personne ! 🎉'
      :rang>2?'Vous : '+(rang+1)+'ᵉ sur '+classement.length+' — '+fmtFn(classement[rang].tot):'')+'</div>';
  }
  return h+'</div>';
}
function mNm(id){var m=MC.find(function(x){return x.id===id;});return m?(m.prenom+" "+m.nom):"?";}
function mIn(id){var m=MC.find(function(x){return x.id===id;});return m?esc(((m.prenom||"?")[0]+(m.nom||"?")[0]).toUpperCase()):"??";}
function avEl(id){
  var m=MC.find(function(x){return x.id===id;});
  if(m&&/^https:\/\/[^"'<>\s]+$/.test(String(m.photo_url||""))){
    return '<div class="avatar '+mCol(id)+'" style="overflow:hidden;padding:0"><img src="'+esc(m.photo_url)+'" style="width:100%;height:100%;object-fit:cover" onerror="this.parentNode.innerHTML=\''+mIn(id)+'\'"></div>';
  }
  return '<div class="avatar '+mCol(id)+'">'+mIn(id)+'</div>';
}
function mChip(id){return '<div class="member-row">'+avEl(id)+'<span>'+esc(mNm(id))+'</span></div>';}
function E(id){return document.getElementById(id);}
function sH(id,h){var e=E(id);if(e)e.innerHTML=h;}
function gV(id){var e=E(id);return e?e.value.trim():"";}
function showSS(name){
  var lp=E("landing-page");if(lp)lp.style.display="none";
  E("screen-setup").classList.add("hidden");
  E("screen-auth").classList.add("hidden");
  E("screen-app").style.display="none";
  E("screen-membre").style.display="none";
  if(name==="setup")E("screen-setup").classList.remove("hidden");
  if(name==="auth")E("screen-auth").classList.remove("hidden");
  if(name==="membre")E("screen-membre").style.display="block";
  if(name==="app")E("screen-app").style.display="block";
}
function openMO(id){E(id).classList.add("open");}
function closeMO(id){E(id).classList.remove("open");}
function swT(el,id){
  var pfx=id.split("-").slice(0,2).join("-");
  document.querySelectorAll('[id^="'+pfx+'-"]').forEach(function(t){t.classList.add("hidden");});
  E(id).classList.remove("hidden");
  el.closest(".tabs").querySelectorAll(".tab").forEach(function(t){t.classList.remove("active");});
  el.classList.add("active");
}
function togSB(){var s=E("sidebar");s.classList.toggle("open");E("overlay").style.display=s.classList.contains("open")?"block":"none";}
function closeSB(){E("sidebar").classList.remove("open");E("overlay").style.display="none";}
var TITLES={dashboard:"Tableau de bord",membres:"Membres",cotisations:"Cotisations",adhesion:"Adhesion",retards:"Retards",amendes:"Amendes",dons:"Enveloppes","fond-caisse":"Fond Caisse","fond-cotisation":"Fond Cotisation",reunions:"Reunions",comptabilite:"Comptabilite",alertes:"Alertes","mon-compte":"Mon Compte",documents:"Documents",configuration:"Configuration",superadmin:"Super Admin"};
function G(p){
  if(!hasPerm(p)){toastWarn('Accès non autorisé pour votre rôle bureau');return;}
  document.querySelectorAll(".page").forEach(function(x){x.classList.remove("active");});
  document.querySelectorAll(".nav-item,.ni").forEach(function(x){x.classList.remove("active");});
  var pg=E("page-"+p);if(pg)pg.classList.add("active");
  var TITLES={dashboard:"Tableau de bord",membres:"Membres","reunions-liste":"Reunions","reunions-suivi":"Suivi absences","reunions-nouvelle":"Nouvelle reunion","votes-liste":"Votes","votes-nouvelle":"Nouveau vote","cotisations-liste":"Cotisations","cotisations-nouvelle":"Nouvelle cotisation","adhesion-fonds":"Fonds Adhesion","adhesion-paiements":"Paiements Adhesion","adhesion-nouveau":"Nouveau paiement","retards-liste":"Retards","retards-nouveau":"Nouveau retard","amendes-liste":"Amendes","amendes-nouvelle":"Nouvelle amende","dons-liste":"Enveloppes","dons-remboursements":"Remboursements enveloppes","dons-nouveau":"Nouvelle enveloppe","projets-liste":"Projets","projets-remboursements":"Remboursements Projets","projets-nouveau":"Nouveau Projet","fond-caisse-journal":"Fond Caisse","fond-caisse-sortie":"Sortie Caisse","fond-cotisation-journal":"Fond Cotisation","fond-cotisation-virement":"Virement Cotisation",comptabilite:"Comptabilite",alertes:"Alertes","mon-compte":"Mon Compte",documents:"Documents",configuration:"Configuration",superadmin:"Super Admin","sa-dashboard":"SA Dashboard","sa-associations":"SA Associations","sa-creer":"SA Creer","sa-modifier":"SA Modifier","sa-alertes":"SA Alertes","vente-fond":"Vente Argent","vente-depot":"Nouveau depot","vente-prets":"Vente Prets","vente-pret-new":"Nouveau pret VA","vente-bilan":"Bilan annuel","vente-retrait":"Retrait fond",tontine:"Tontine","tontine-calendrier":"Calendrier tontine","tontine-cotisations":"Cotisations tontine","caisses-liste":"Caisses perso.","caisses-nouvelle":"Nouvelle caisse","caisse-detail":"Caisse","caisse-entree":"Entrée caisse","caisse-sortie":"Sortie caisse","assistant-ia":"Assistant IA",guide:"Guide vidéo",messagerie:"Messagerie"};
  var te=E("page-title");if(te)te.textContent=TITLES[p]||p;
  document.querySelectorAll(".nav-item,.ni").forEach(function(n){var oc=n.getAttribute("onclick")||"";if(oc==="G('"+p+"')"||oc==='G("'+p+'")')n.classList.add("active");});
  closeSB();
  if(p==="dashboard")rDash();
  else if(p==="membres")rMembres();
  else if(p==="reunions-liste"){pReun();rReuns();}
  else if(p==="reunions-suivi")rReuns();
  else if(p==="reunions-nouvelle")pReun();
  else if(p==="votes-liste")rVotes();
  else if(p==="votes-nouvelle")resetVoteForm();
  else if(p==="cotisations-liste"){pSels();rCots();}
  else if(p==="cotisations-nouvelle")pSels();
  else if(p==="adhesion-fonds"){pSels();rAdh();}
  else if(p==="adhesion-paiements"){pSels();rAdh();}
  else if(p==="adhesion-nouveau"){pSels();_initMultiMembres("adh-m");}
  else if(p==="retards-liste"){pSels();rRets();}
  else if(p==="retards-nouveau"){pSels();pSelsReunions();}
  else if(p==="amendes-liste"){pSels();rAms();}
  else if(p==="amendes-nouvelle"){pSels();pSelsReunions();}
  else if(p==="dons-liste"){pSels2();rDons();}
  else if(p==="dons-remboursements"){pSels2();rDons();}
  else if(p==="dons-nouveau"){pSels();pSels2();}
  else if(p==="projets-liste"){pSels2();rProjets();}
  else if(p==="projets-remboursements"){pSels2();rProjRemb();}
  else if(p==="projets-nouveau"){pSels2();initNouveauProjet();}
  else if(p==="tontine"){rTontine();}
  else if(p==="tontine-calendrier"){rTontineCalendrier();}
  else if(p==="tontine-cotisations"){rTontineCotisations();}
  else if(p==="fond-caisse-journal")rFC();
  else if(p==="fond-caisse-sortie"){var fcd=E("fc-date");if(fcd)fcd.value=td();}
  else if(p==="fond-cotisation-journal"){pSels2();rFK();}
  else if(p==="fond-cotisation-virement"){pSels2();rFK();}
  else if(p==="caisses-liste")rCaisses();
  else if(p==="caisses-nouvelle"){}
  else if(p==="caisse-detail"){rCaisseDetail();}
  else if(p==="caisse-entree"){_populateCaisseEntreeSource();_populateCaisseMembres("co-entree-membre");_initMultiMembres("co-entree-membre");var ced=E("co-entree-dt");if(ced)ced.value=td();var cen=E("caisse-entree-nom");if(cen)cen.textContent=CAISSE_NOM;}
  else if(p==="caisse-sortie"){_populateCaisseMembres("co-sortie-membre");var csd=E("co-sortie-dt");if(csd)csd.value=td();var csn=E("caisse-sortie-nom");if(csn)csn.textContent=CAISSE_NOM;}
  else if(p==="comptabilite")initCompta();
  else if(p==="alertes")rAlertes();
  else if(p==="mon-compte"){pMC();rMC();}
  else if(p==="documents"){rDocuments();}
  else if(p==="configuration"){
  // Charger la clé OpenAI dans le champ
  var _anthEl=E('s-anthropic-key');
  var _savedKey=lsGet('nkap-openai-key','');
  if(_anthEl&&_savedKey)_anthEl.value=_savedKey;loadConf();initAccesMembres();initMultiAdmin();initSignataires();chargerRappelPushAdmin();initRecurrence();checkSuperAdmin();}
  else if(p==="assistant-ia"){switchIATab('chat');}
  else if(p==="guide"){rGuide();}
  else if(p==="messagerie"){chatOuvrir('messagerie-zone',CA&&CA.id);}
  else if(p==="superadmin")rSuperAdmin();
  else if(p==="sa-dashboard")rSADashboard();
  else if(p==="sa-associations")rSAAssociations();
  else if(p==="sa-modifier")rSAModifier();
  else if(p==="sa-alertes")rSAAlertes();
  else if(p==="vente-fond"){pSels2();rVAFond();}
  else if(p==="vente-depot"){pSels2();_initMultiMembres("va-dep-membre");var vd=E("va-dep-dt");if(vd)vd.value=td();var vm=E("va-dep-mois");if(vm)vm.value=td().slice(0,7);}
  else if(p==="vente-prets"){pSels2();rVAPrets();}
  else if(p==="vente-pret-new"){pSels2();var vpd=E("va-p-dt");if(vpd)vpd.value=td();sH("va-p-preview","");}
  else if(p==="vente-bilan"){initVABilan();rVABilan();rVAHistorique();}
  else if(p==="vente-retrait"){pSels2();var vrd=E("va-ret-dt");if(vrd)vrd.value=td();sH("va-ret-solde","--");sH("va-ret-preview","");}
  // Pastille « messages non lus » (après l'aiguillage, pour ne pas le couper)
  if(p!=="messagerie"&&CA)chatNonLus(CA.id);
  // Pastille « Mes tâches » (recalculée au plus toutes les 30 s)
  if(CA&&typeof majTaches==="function")majTaches();
}
function pSels(){
  var opts=MC.filter(function(m){return m.statut==="actif";}).map(function(m){return '<option value="'+m.id+'">'+ esc(m.prenom)+' '+esc(m.nom)+'</option>';}).join('');
  ["cot-m","adh-m","ret-m","am-m","am-membre","don-benef","pret-benef","pret-int-benef","vir-membre","proj-remb-filter"].forEach(function(id){var e=E(id);if(e)e.innerHTML='<option value="">-- Membre --</option>'+opts;});
  var fe=E("cot-fm");if(fe)fe.innerHTML='<option value="">Tous les membres</option>'+opts;
}
// ── Saisie groupée : « Plusieurs membres » sous un menu de membre ───
// Ajoute sous le <select id=selId> une case « Plusieurs membres (même montant) »
// qui remplace le menu par une liste à cocher. _membresChoisis(selId) renvoie
// les membres retenus (un seul via le menu, ou tous ceux cochés).
function _initMultiMembres(selId){
  var sel=E(selId);if(!sel)return;
  var fg=sel.closest(".form-group")||sel.parentNode;
  var old=E(selId+"-multi");if(old)old.remove();
  sel.style.display="";
  var actifs=MC.filter(function(m){return m.statut==="actif";});
  var box=document.createElement("div");
  box.id=selId+"-multi";box.className="form-group";box.style.gridColumn="1/-1";
  box.innerHTML='<label style="display:flex;align-items:center;gap:8px;font-weight:400;cursor:pointer;margin:0"><input type="checkbox" id="'+selId+'-multi-on" style="width:auto"> Plusieurs membres (même montant pour chacun)</label>'+
    '<div id="'+selId+'-multi-liste" style="display:none;margin-top:8px">'+
      '<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;font-size:12px"><a href="#" id="'+selId+'-multi-tous">Tout cocher</a> · <a href="#" id="'+selId+'-multi-aucun">Tout décocher</a> <span id="'+selId+'-multi-nb" style="margin-left:auto;color:var(--text3)">0 sélectionné</span></div>'+
      '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:6px;max-height:240px;overflow-y:auto">'+
      actifs.map(function(m){return '<label style="display:flex;align-items:center;gap:8px;padding:6px 10px;background:var(--bg3);border:1px solid var(--border);border-radius:8px;cursor:pointer;font-weight:400;margin:0"><input type="checkbox" class="'+selId+'-multi-cb" value="'+m.id+'" style="width:auto"> '+esc(m.prenom)+' '+esc(m.nom)+'</label>';}).join("")+
      '</div></div>';
  fg.parentNode.insertBefore(box,fg.nextSibling);
  function maj(){
    var n=box.querySelectorAll("."+selId+"-multi-cb:checked").length;
    E(selId+"-multi-nb").textContent=n+" sélectionné"+(n>1?"s":"");
  }
  E(selId+"-multi-on").addEventListener("change",function(){
    var on=this.checked;
    E(selId+"-multi-liste").style.display=on?"":"none";
    sel.style.display=on?"none":"";
    if(on&&sel.value){var cb=box.querySelector('.'+selId+'-multi-cb[value="'+sel.value+'"]');if(cb)cb.checked=true;}
    maj();
  });
  box.addEventListener("change",function(e){if(e.target.classList.contains(selId+"-multi-cb"))maj();});
  E(selId+"-multi-tous").addEventListener("click",function(e){e.preventDefault();box.querySelectorAll("."+selId+"-multi-cb").forEach(function(c){c.checked=true;});maj();});
  E(selId+"-multi-aucun").addEventListener("click",function(e){e.preventDefault();box.querySelectorAll("."+selId+"-multi-cb").forEach(function(c){c.checked=false;});maj();});
}
function _multiActif(selId){var c=E(selId+"-multi-on");return !!(c&&c.checked);}
function _membresChoisis(selId){
  if(_multiActif(selId))return Array.from(document.querySelectorAll("."+selId+"-multi-cb:checked")).map(function(c){return c.value;});
  var v=gV(selId);return v?[v]:[];
}
// Demande confirmation pour une saisie groupée (rien si un seul membre)
function _confirmerGroupe(ids,mt,quoi){
  if(ids.length<2)return true;
  var sym=getSym();
  return confirm("Enregistrer "+ids.length+" "+quoi+" de "+fmt(mt)+" "+sym+" (total "+fmt(+(mt*ids.length).toFixed(2))+" "+sym+") ?\n\n"+ids.map(mNm).join("\n"));
}
function pSelsReunions(){
  if(!CA)return;
  sb.from("reunions").select("id,titre,date_reunion,date_a_confirmer").eq("association_id",CA.id).order("date_reunion",{ascending:false}).limit(30).then(function(r){
    var opts='<option value="">-- Non liée à une réunion --</option>'+
      (r.data||[]).map(function(ru){return '<option value="'+ru.id+'">'+nkDateReu(ru)+' — '+esc(ru.titre||'')+'</option>';}).join('');
    ["ret-reun","am-reun"].forEach(function(id){var e=E(id);if(e)e.innerHTML=opts;});
  });
}
function pSels2(){
  var opts=MC.filter(function(m){return m.statut==="actif";}).map(function(m){return '<option value="'+m.id+'">'+ esc(m.prenom)+' '+esc(m.nom)+'</option>';}).join('');
  ["va-p-m","va-ret-m","va-dep-m","va-fond-m","va-dep-membre","va-p-benef","va-ret-membre"].forEach(function(id){var e=E(id);if(e)e.innerHTML='<option value="">-- Membre --</option>'+opts;});
}
function pMC(){
  var opts='<option value="">-- Choisir --</option>'+MC.map(function(m){return '<option value="'+m.id+'">'+esc(m.prenom)+" "+esc(m.nom)+"</option>";}).join("");
  var e=E("mc-select");if(e)e.innerHTML=opts;
  chargeDeclarations();
}

function chargeDeclarations(){
  if(!CA)return;
  var el=E("mc-declarations");if(!el)return;
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"EUR";

  Promise.all([
    sb.from("declarations_paiement").select("*").eq("association_id",CA.id).eq("statut","en_attente").order("created_at",{ascending:false}),
    sb.from("va_demandes_depot").select("*").eq("association_id",CA.id).eq("statut","en_attente").order("created_at",{ascending:false}),
    sb.from("va_demandes_retrait").select("*").eq("association_id",CA.id).eq("statut","en_attente").order("created_at",{ascending:false})
  ]).then(function(rs){
    var decls=rs[0].data||[];
    var vaDepots=rs[1].error?[]:(rs[1].data||[]);
    var vaRetraits=rs[2].error?[]:(rs[2].data||[]);

    var totalPending=decls.length+vaDepots.length+vaRetraits.length;
    if(!totalPending){el.innerHTML="";return;}

    var h='<div class="card" style="border-color:rgba(245,200,66,.35);margin-bottom:16px">'+
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">'+
      '<div class="card-title" style="margin:0;color:var(--accent-ink)">⏳ Demandes en attente ('+totalPending+')</div>'+
      '</div><div style="display:flex;flex-direction:column;gap:10px">';

    // ── Déclarations de paiement classiques ──
    decls.forEach(function(d){
      var m=MC.find(function(x){return x.id===d.membre_id;});
      var nom=m?m.prenom+" "+m.nom:"Membre inconnu";
      var ini=nom.slice(0,2).toUpperCase();
      h+='<div style="background:var(--bg3);border:1px solid var(--border);border-radius:10px;padding:14px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">'+
        '<div style="width:38px;height:38px;border-radius:50%;background:rgba(245,200,66,.12);border:1px solid rgba(26,158,122,.2);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;color:var(--accent-ink);flex-shrink:0">'+ini+'</div>'+
        '<div style="flex:1;min-width:160px">'+
        '<div style="font-size:14px;font-weight:600;color:var(--text)">'+nom+'</div>'+
        '<div style="font-size:12px;color:var(--text2);margin-top:2px">'+
        '<span class="badge badge-yellow" style="margin-right:6px">'+(d.type==="tontine_cotisation"?"Tontine":d.type==="projet"?"Projet":d.type==="pret_tontine"?"Prêt tontine":d.type==="va_remboursement"?"Remboursement Vente Argent":d.type)+'</span>'+
        '<strong>'+d.montant+' '+sym+'</strong> · '+fdD(d.date_paiement)+
        (d.reference?' · <em style="color:var(--text3)">'+esc(d.reference)+'</em>':'')+
        '</div><div style="font-size:11px;color:var(--text3);margin-top:2px">Déclaré le '+fdD((d.created_at||"").slice(0,10))+'</div>'+
        '</div>'+
        '<div style="display:flex;gap:8px;flex-shrink:0">'+
        '<button class="btn-valider-decl" data-id="'+d.id+'" data-membre="'+d.membre_id+'" data-type="'+d.type+'" data-montant="'+d.montant+'" data-date="'+d.date_paiement+'" data-cotisation="'+(d.cotisation_id||'')+'" '+
        'style="background:var(--green);color:#0a0a0a;border:none;border-radius:7px;padding:7px 16px;font-size:12px;font-weight:700;cursor:pointer">✓ Valider</button>'+
        '<button class="btn-refuser-decl" data-id="'+d.id+'"'+
        ' style="background:none;border:1px solid rgba(244,100,95,.4);color:var(--red);border-radius:7px;padding:7px 12px;font-size:12px;cursor:pointer">✗ Refuser</button>'+
        '</div></div>';
    });

    // ── Demandes de dépôt Vente Argent ──
    vaDepots.forEach(function(d){
      var m=MC.find(function(x){return x.id===d.membre_id;});
      var nom=m?m.prenom+" "+m.nom:"Membre inconnu";
      var ini=nom.slice(0,2).toUpperCase();
      h+='<div style="background:var(--bg3);border:1.5px solid rgba(155,114,232,.35);border-radius:10px;padding:14px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">'+
        '<div style="width:38px;height:38px;border-radius:50%;background:rgba(155,114,232,.12);border:1px solid rgba(155,114,232,.3);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;color:#9b72e8;flex-shrink:0">'+ini+'</div>'+
        '<div style="flex:1;min-width:160px">'+
        '<div style="font-size:14px;font-weight:600;color:var(--text)">'+nom+'</div>'+
        '<div style="font-size:12px;color:var(--text2);margin-top:2px">'+
        '<span class="badge" style="background:rgba(155,114,232,.15);color:#9b72e8;margin-right:6px">💰 Dépôt VA</span>'+
        '<strong>'+fmt(d.montant)+' '+sym+'</strong> · Mois : <strong>'+d.mois+'</strong> · Date : '+fdD(d.date_depot)+
        (d.note?' · <em style="color:var(--text3)">'+esc(d.note)+'</em>':'')+
        '</div><div style="font-size:11px;color:var(--text3);margin-top:2px">Demandé le '+fdD((d.created_at||"").slice(0,10))+'</div>'+
        '</div>'+
        '<div style="display:flex;gap:8px;flex-shrink:0">'+
        '<button class="btn-valider-vadep" data-id="'+d.id+'" data-membre="'+d.membre_id+'" data-montant="'+d.montant+'" data-mois="'+d.mois+'" data-date="'+d.date_depot+'" '+
        'style="background:#9b72e8;color:#fff;border:none;border-radius:7px;padding:7px 16px;font-size:12px;font-weight:700;cursor:pointer">✓ Confirmer</button>'+
        '<button class="btn-rejeter-vadep" data-id="'+d.id+'"'+
        ' style="background:none;border:1px solid rgba(244,100,95,.4);color:var(--red);border-radius:7px;padding:7px 12px;font-size:12px;cursor:pointer">✗ Rejeter</button>'+
        '</div></div>';
    });

    h+='</div></div>';
    el.innerHTML=h;

    el.querySelectorAll(".btn-valider-decl").forEach(function(btn){
      btn.addEventListener("click",function(){
        validerDeclaration(this.dataset.id,this.dataset.membre,this.dataset.type,parseMontant(this.dataset.montant),this.dataset.date,this.dataset.cotisation||null);
      });
    });
    el.querySelectorAll(".btn-refuser-decl").forEach(function(btn){
      btn.addEventListener("click",function(){refuserDeclaration(this.dataset.id);});
    });
    // ── Demandes de retrait Vente Argent ──
    vaRetraits.forEach(function(d){
      var m=MC.find(function(x){return x.id===d.membre_id;});
      var nom=m?m.prenom+" "+m.nom:"Membre inconnu";
      var ini=nom.slice(0,2).toUpperCase();
      h+='<div style="background:var(--bg3);border:1.5px solid rgba(244,100,95,.3);border-radius:10px;padding:14px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">'+
        '<div style="width:38px;height:38px;border-radius:50%;background:rgba(244,100,95,.1);border:1px solid rgba(244,100,95,.3);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;color:var(--red);flex-shrink:0">'+ini+'</div>'+
        '<div style="flex:1;min-width:160px">'+
        '<div style="font-size:14px;font-weight:600;color:var(--text)">'+nom+'</div>'+
        '<div style="font-size:12px;color:var(--text2);margin-top:2px">'+
        '<span class="badge" style="background:rgba(244,100,95,.1);color:var(--red);margin-right:6px">📤 Retrait VA</span>'+
        '<strong>'+fmt(d.montant)+' '+sym+'</strong> · Date souhaitée : '+fdD(d.date_retrait)+
        (d.note?' · <em style="color:var(--text3)">'+esc(d.note)+'</em>':'')+
        '</div><div style="font-size:11px;color:var(--text3);margin-top:2px">Demandé le '+fdD((d.created_at||"").slice(0,10))+'</div>'+
        '</div>'+
        '<div style="display:flex;gap:8px;flex-shrink:0">'+
        '<button class="btn-valider-varet" data-id="'+d.id+'" data-membre="'+d.membre_id+'" data-montant="'+d.montant+'" data-date="'+d.date_retrait+'" '+
        'style="background:var(--green);color:#fff;border:none;border-radius:7px;padding:7px 16px;font-size:12px;font-weight:700;cursor:pointer">✓ Confirmer</button>'+
        '<button class="btn-rejeter-varet" data-id="'+d.id+'"'+
        ' style="background:none;border:1px solid rgba(244,100,95,.4);color:var(--red);border-radius:7px;padding:7px 12px;font-size:12px;cursor:pointer">✗ Rejeter</button>'+
        '</div></div>';
    });

    h+='</div></div>';
    el.innerHTML=h;

    // Valider / refuser = rôle du trésorier (et du président) : la base le refuse au secrétaire et au commissaire
    var _rb=window._isSuperAdmin?null:window._roleInBureau;
    if(_rb==="secretaire"||_rb==="commissaire"){
      el.querySelectorAll(".btn-valider-decl,.btn-refuser-decl,.btn-valider-vadep,.btn-rejeter-vadep,.btn-valider-varet,.btn-rejeter-varet").forEach(function(b){
        var box=b.parentNode;
        if(box&&!box.dataset.remplace){box.dataset.remplace="1";box.innerHTML='<span style="font-size:12px;color:var(--text3);font-style:italic">⏳ À valider par le trésorier</span>';}
      });
    }

    el.querySelectorAll(".btn-valider-decl").forEach(function(btn){
      btn.addEventListener("click",function(){
        validerDeclaration(this.dataset.id,this.dataset.membre,this.dataset.type,parseMontant(this.dataset.montant),this.dataset.date,this.dataset.cotisation||null);
      });
    });
    el.querySelectorAll(".btn-refuser-decl").forEach(function(btn){
      btn.addEventListener("click",function(){refuserDeclaration(this.dataset.id);});
    });
    el.querySelectorAll(".btn-valider-vadep").forEach(function(btn){
      btn.addEventListener("click",function(){
        validerVADepot(this.dataset.id,this.dataset.membre,parseMontant(this.dataset.montant),this.dataset.mois,this.dataset.date);
      });
    });
    el.querySelectorAll(".btn-rejeter-vadep").forEach(function(btn){
      btn.addEventListener("click",function(){rejeterVADepot(this.dataset.id);});
    });
    el.querySelectorAll(".btn-valider-varet").forEach(function(btn){
      btn.addEventListener("click",function(){
        validerVARetrait(this.dataset.id,this.dataset.membre,parseMontant(this.dataset.montant),this.dataset.date);
      });
    });
    el.querySelectorAll(".btn-rejeter-varet").forEach(function(btn){
      btn.addEventListener("click",function(){rejeterVARetrait(this.dataset.id);});
    });
  });
}

// Validation d'une déclaration : tout se fait côté base en UNE transaction verrouillée
// (fonction SQL valider_declaration) — plus de double crédit sur double clic / 2 onglets,
// plus de caisse à moitié mise à jour si la connexion coupe, rôle vérifié par la base.
var _declEnCours={};
function validerDeclaration(declId,membreId,type,montant,datePaie,cotisationId){
  if(!CA||!isAdmin()){toastErr('Permission refusée');return;}
  if(_declEnCours[declId])return;
  _declEnCours[declId]=true;
  document.querySelectorAll('.btn-valider-decl[data-id="'+declId+'"],.btn-refuser-decl[data-id="'+declId+'"]').forEach(function(b){b.disabled=true;b.style.opacity=".5";});
  sb.rpc("valider_declaration",{p_decl_id:declId}).then(function(r){
    delete _declEnCours[declId];
    if(r.error){toastErr(r.error.message||"Validation impossible.");chargeDeclarations();return;}
    var res=r.data||{};
    toastOk("Paiement validé.");
    chargeDeclarations();
    rDash();
    if(E("mc-select")&&E("mc-select").value===membreId)rMC();
    var sym2=(CA&&CA.devise)?({EUR:"€",USD:"$",GBP:"£",XAF:"FCFA",XOF:"CFA"}[CA.devise]||CA.devise):"€";
    var mt=res.montant!=null?+res.montant:montant;
    notifierWAPaiement(membreId,res.type||type,mt,sym2);
    notifierEmailPaiement(membreId,res.type||type,mt,sym2,true); // notification « paiement validé » déjà envoyée par le déclencheur
  },function(e){delete _declEnCours[declId];toastErr("Erreur réseau : validation non effectuée.");chargeDeclarations();});
}
function refuserDeclaration(declId){
  if(!confirm("Refuser cette déclaration ?"))return;
  sb.from("declarations_paiement").update({statut:"refusee"}).eq("id",declId).eq("statut","en_attente").select("id").then(function(r){
    if(r.error)toastErr("Erreur : "+r.error.message);
    else if(!(r.data||[]).length)toastWarn("Cette déclaration a déjà été traitée, ou vous n'avez pas le droit de la refuser.");
    else toastOk("Déclaration refusée.");
    chargeDeclarations();
  });
}

function validerVADepot(demandeId,membreId,montant,mois,dateTx){
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"EUR";
  var m=MC.find(function(x){return x.id===membreId;});
  var nom=m?m.prenom+" "+m.nom:"ce membre";
  if(!confirm("Confirmer le dépôt Vente Argent ?\n\nMembre : "+nom+"\nMontant : "+fmt(montant)+" "+sym+"\nMois : "+mois+"\nDate transaction : "+fdD(dateTx)+"\n\nLe dépôt sera enregistré avec la date de la transaction."))return;
  // 1) On « réserve » la demande (seulement si encore en attente) : un double clic ou un 2e onglet
  //    ne peut plus enregistrer le dépôt deux fois. 2) On enregistre le dépôt. Si ça échoue, la demande revient en attente.
  sb.from("va_demandes_depot").update({statut:"confirme",date_confirmation:td()}).eq("id",demandeId).eq("statut","en_attente").select("id").then(function(rc){
    if(rc.error){toastErr("Erreur : "+rc.error.message);return;}
    if(!(rc.data||[]).length){toastWarn("Cette demande a déjà été traitée.");chargeDeclarations();return;}
    sb.from("va_depots").insert({
      association_id:CA.id,membre_id:membreId,montant:montant,mois:mois,date_depot:dateTx
    }).then(function(r){
      if(r.error){
        sb.from("va_demandes_depot").update({statut:"en_attente",date_confirmation:null}).eq("id",demandeId).then(function(){chargeDeclarations();});
        toastErr("Erreur enregistrement dépôt : "+r.error.message);return;
      }
      toastOk("Dépôt de "+nom+" confirmé et enregistré dans Vente Argent !");
      notifierEmailVADepotConfirme(membreId,montant,mois,sym);
      notifierWAVADepot(membreId,montant,mois,sym);
      chargeDeclarations();
      rDash();
    });
  });
}

function rejeterVADepot(demandeId){
  if(!confirm("Rejeter cette demande de dépôt ?"))return;
  sb.from("va_demandes_depot").update({statut:"rejete"}).eq("id",demandeId).then(function(){
    toastOk("Demande rejetée.");
    chargeDeclarations();
  });
}
window.addEventListener("DOMContentLoaded",function(){
  // Détection PWA standalone iOS → classe css pour safe-area fallback
  if(window.navigator.standalone===true||window.matchMedia('(display-mode:standalone)').matches){
    document.documentElement.classList.add('ios-pwa');
  }
  // Icône PWA appliquée après chargement du SW (voir bas de fichier)
  E("topbar-date").textContent=new Date().toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",month:"long",year:"numeric"});
  ["cot-dt","ret-dt","am-dt","adh-dt","don-dt","pret-dt","pi-date","caisse-dt","vir-dt","reun-dt"].forEach(function(id){var e=E(id);if(e)e.value=td();});
  var ae=E("adh-an");if(ae)ae.value=new Date().getFullYear();
  var ce=E("cot-mo");if(ce)ce.value=td().slice(0,7);
  var col=E("cf-col");
  if(col)col.addEventListener("input",function(ev){var h=E("cf-col-hex");if(h)h.value=ev.target.value;nkPalette(ev.target.value);});
  // Only auto-init if coming back from app (hash set) or no landing page
  var lp0=E("landing-page");
  var invit=(typeof _nkInvitationDemande==="function")&&_nkInvitationDemande();
  if(!lp0 || invit || window.location.hash==='#app' || window.location.hash==='#reset-password' || _nkRetourAuth()){
    initSB(SB_URL,SB_KEY);
  }
});
function loadSBScript(cb){
  if(window.supabase){cb();return;}
  var s=document.createElement("script");
  // Bibliothèque hébergée sur nkap-app.be (version figée, identique au paquet npm officiel) :
  // un site externe compromis ne peut plus injecter de code dans l'application (test d'intrusion 22/12/2026)
  s.src="/vendor/supabase-js-2.121.0.js";
  s.onload=cb;s.onerror=function(){showSS("setup");};
  document.head.appendChild(s);
}
// ── Limite des 1 000 lignes (10/12/2026) ─────────────────────────────────────
// Supabase ne renvoie jamais plus de 1 000 lignes par lecture, SANS erreur : au-delà, les totaux
// (caisse, compta, bilans) seraient faux en silence. On intercepte toutes les lectures (select) :
// tant qu'une lecture renvoie moins de 1 000 lignes, rien ne change. Si elle revient pleine,
// on la relit page par page (ordre stable : tri existant + id) et on renvoie toutes les lignes.
// Non concernées : lectures avec .limit()/.range(), .single()/.maybeSingle(), comptages (head).
var NK_PAGE=1000;
function _installerLecturePaginee(){
  if(!sb||sb._lecturePaginee)return;
  var essai=sb.from("associations").select("id"),proto=essai;
  while(proto&&!Object.prototype.hasOwnProperty.call(proto,"then"))proto=Object.getPrototypeOf(proto);
  if(!proto||proto._nkPagine){sb._lecturePaginee=true;return;}
  var thenOrig=proto.then;
  function entete(h,k){if(!h)return "";if(typeof h.get==="function")return h.get(k)||"";return h[k]||h[k.toLowerCase()]||"";}
  proto.then=function(ok,ko){
    var q=this,u=q.url;
    if(q._nkPage||q.method!=="GET"||!u||!u.searchParams||u.searchParams.has("limit")||u.searchParams.has("offset")||
       /vnd\.pgrst\.object/.test(entete(q.headers,"Accept"))||q.isMaybeSingle)
      return thenOrig.call(q,ok,ko);
    q._nkPage=true;
    var p=thenOrig.call(q,function(r){return r;}).then(function(r){
      if(!r||r.error||!Array.isArray(r.data)||r.data.length<NK_PAGE)return r;
      // Lecture pleine → relecture complète par pages, dans un ordre stable
      var ordre=u.searchParams.get("order")||"";
      if(!/(^|,)id\./.test(ordre))u.searchParams.set("order",ordre?ordre+",id.asc":"id.asc");
      var tout=[];
      function page(o){
        u.searchParams.set("offset",String(o));u.searchParams.set("limit",String(NK_PAGE));
        return thenOrig.call(q,function(x){return x;}).then(function(x){
          if(x.error)throw x.error;
          tout=tout.concat(x.data||[]);
          return (x.data||[]).length<NK_PAGE?{data:tout,error:null,count:r.count,status:r.status,statusText:r.statusText}:page(o+NK_PAGE);
        });
      }
      return page(0).catch(function(e){
        console.warn("[lecture paginée] échec, résultat partiel conservé",e);
        if(typeof toastErr==="function")toastErr("Lecture incomplète (plus de "+NK_PAGE+" lignes) — rechargez la page.");
        return r;
      });
    });
    return p.then(ok,ko);
  };
  proto._nkPagine=true;
  sb._lecturePaginee=true;
}
// ── Retour d'un lien email Supabase (mot de passe oublié…) ─────────────────
// Le lien ramène sur l'app avec les jetons dans l'adresse (#access_token=…&type=recovery,
// ou ?code=…, ou #error_code=… si le lien a expiré). Sans ce test, l'app restait sur la
// page d'accueil sans se connecter : « je clique le lien, rien ne se passe » (10/12/2026).
function _nkRetourAuth(){
  var h=window.location.hash||"",s=window.location.search||"";
  return /access_token=|type=recovery|error_code=|error_description=/.test(h)||/[?&](code|error_description)=/.test(s);
}
function _nkPreparerRetourAuth(){
  var h=window.location.hash||"";
  // Anciens liens « …#reset-password#access_token=… » : supabase-js ne lit pas un double #
  // Plus généralement, tout double # (« #app#access_token=… », « #/#… ») : quand l'adresse de
  // retour configurée chez Supabase contient déjà un #, il y ajoute le sien → le formulaire
  // « nouveau mot de passe » n'apparaissait pas (page de connexion à la place, 13/12/2026).
  var k=h.lastIndexOf("#");
  if(k>0&&/access_token=|error_code=|error_description=/.test(h.slice(k))){h=h.slice(k);history.replaceState(null,"",window.location.pathname+window.location.search+h);}
  if(/type=recovery/.test(h))window._nkRecovery=true;
  var m=h.match(/error_description=([^&]*)/)||(window.location.search||"").match(/error_description=([^&]*)/);
  if(m){
    window._nkAuthErreur=/expired|invalid/i.test(decodeURIComponent(m[1].replace(/\+/g," ")))
      ?"Ce lien a expiré ou a déjà été utilisé. Cliquez sur « Mot de passe oublié » pour en recevoir un nouveau."
      :"Le lien n'a pas pu être utilisé ("+decodeURIComponent(m[1].replace(/\+/g," "))+"). Redemandez-en un nouveau.";
    history.replaceState(null,"",window.location.pathname+"#app");
  }
}
function _nkOuvrirNouveauMdp(){
  if(window._nkMdpOuvert)return;
  window._nkMdpOuvert=true;
  ouvrirFormulaireNouveauMdp();
}
function initSB(url,key){
  loadSBScript(function(){
    _nkPreparerRetourAuth();
    sb=window.supabase.createClient(url,key);
    _installerLecturePaginee();
    _installerGardeLectureSeule();
    sb.auth.getSession().then(function(res){
      if(window._nkAuthErreur){var msgErr=window._nkAuthErreur;window._nkAuthErreur=null;setTimeout(function(){alert(msgErr);},300);}
      if(res.data&&res.data.session){CU=res.data.session.user;chargeD();if(window._nkRecovery)_nkOuvrirNouveauMdp();}
      else if(window._lpLogin){
        // Connexion lancée depuis la page d'accueil : on reste sur l'accueil (pas d'ancien écran de connexion)
        var c=window._lpLogin;window._lpLogin=null;lpSignIn(c);
      }
      else{showSS("auth");if(typeof _nkInvitationEcran==="function")_nkInvitationEcran();}
    }).catch(function(){showSS("setup");});
    sb.auth.onAuthStateChange(function(event,session){
      if(event==="PASSWORD_RECOVERY"){
        // L'utilisateur a cliqué le lien de reset — afficher le formulaire de nouveau mdp
        _nkOuvrirNouveauMdp();
        return;
      }
      if(event==="SIGNED_IN"&&session&&!CU){CU=session.user;chargeD();}
      else if(event==="SIGNED_OUT"){CU=null;CA=null;MC=[];FC={};var p=E("asso-picker");if(p)p.remove();window._assoRows=null;showSS("auth");}
    });
  });
}
