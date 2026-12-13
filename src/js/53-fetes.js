// ══════════════════════════════════════════════════════════════
// TOUCHE DE FÊTE (15 décembre → 6 janvier, automatique)
// Flocons à l'ouverture, bonnet sur l'avatar, bandeau de vœux,
// confettis + récap de l'année à la 1re connexion de janvier.
// Rien n'est écrit en base. Coupé si l'utilisateur réduit les
// animations, ou via le lien « Effets » du bandeau.
// Pour tester une date : window._nkFetesDate = new Date(2027,0,2)
// ══════════════════════════════════════════════════════════════
function nkFetesPeriode(d){
  d=d||window._nkFetesDate||new Date();
  var m=d.getMonth(),j=d.getDate();
  if(m===11&&j>=15)return "noel";
  if(m===0&&j<=6)return "nouvelan";
  return null;
}
function _nkFetesStock(k,v){try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}catch(e){return null;}}
function nkFetesEffetsOn(){
  if(_nkFetesStock("nk_fetes_off")==="1")return false;
  try{if(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches)return false;}catch(e){}
  return true;
}
// Saison des fêtes = année de décembre (le 3 janvier 2027 appartient à la saison 2026)
function _nkFetesSaison(d){d=d||window._nkFetesDate||new Date();return d.getMonth()===0?d.getFullYear()-1:d.getFullYear();}
function _nkFetesSym(){var c=(typeof CA!=="undefined"&&CA&&CA.devise)||"EUR";return {EUR:"€",USD:"$",GBP:"£",XAF:"FCFA",XOF:"CFA"}[c]||c;}

function nkFetesStyle(){
  if(document.getElementById("nk-fetes-css"))return;
  var s=document.createElement("style");s.id="nk-fetes-css";
  s.textContent=
    "#nk-neige{position:fixed;inset:0;pointer-events:none;z-index:9998;overflow:hidden;transition:opacity 1.2s}"+
    "#nk-neige i{position:absolute;top:-24px;color:#fff;text-shadow:0 0 3px rgba(80,110,140,.55);font-style:normal;animation:nkTombe linear forwards}"+
    "@keyframes nkTombe{to{transform:translate3d(var(--dx),105vh,0) rotate(220deg)}}"+
    "#nk-confettis{position:fixed;inset:0;pointer-events:none;z-index:10001;overflow:hidden}"+
    "#nk-confettis b{position:absolute;top:-16px;width:8px;height:13px;border-radius:2px;animation:nkTombe cubic-bezier(.25,.6,.5,1) forwards}"+
    ".nk-bonnet{position:relative;overflow:visible!important}"+
    ".nk-bonnet::after{content:'';position:absolute;top:-13px;right:-9px;width:28px;height:24px;transform:rotate(18deg);pointer-events:none;"+
      "background:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 34'%3E%3Cpath d='M4 26 C8 10 20 2 33 7 L27 26 Z' fill='%23d62f3a'/%3E%3Crect x='1' y='24' width='30' height='8' rx='4' fill='%23fff' stroke='%23e3e3e3'/%3E%3Ccircle cx='34' cy='8' r='5' fill='%23fff' stroke='%23e3e3e3'/%3E%3C/svg%3E\") no-repeat center/contain}"+
    ".nk-fetes-banner{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 14px;padding:11px 14px;border-radius:12px;"+
      "background:linear-gradient(100deg,#fff4f1,#f0faf5);border:1px solid #f1d6cf;color:var(--text);font-size:14px}"+
    ".nk-fetes-banner .nk-fb-txt{flex:1;min-width:180px}"+
    ".nk-fetes-banner button{background:none;border:none;cursor:pointer;color:var(--text3);font-size:12px;padding:2px 6px;font-family:inherit}"+
    ".nk-fetes-banner button:hover{color:var(--text)}"+
    "#nk-recap{position:fixed;inset:0;z-index:10000;background:rgba(10,20,30,.45);display:flex;align-items:center;justify-content:center;padding:16px}"+
    "#nk-recap .nk-rc{background:var(--bg2,#fff);color:var(--text);border-radius:18px;max-width:380px;width:100%;padding:26px 22px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.25)}"+
    "#nk-recap .nk-rc h3{margin:6px 0 4px;font-family:'Sora',sans-serif;font-size:20px}"+
    "#nk-recap .nk-rc .nk-rc-l{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid var(--border);font-size:14px;text-align:left}"+
    "#nk-recap .nk-rc .nk-rc-l b{white-space:nowrap}";
  document.head.appendChild(s);
}

// ── Flocons : une fois par session, ~8 s, puis disparaissent
function nkNeige(){
  if(!nkFetesEffetsOn()||document.getElementById("nk-neige"))return;
  try{if(sessionStorage.getItem("nk_neige_vue"))return;sessionStorage.setItem("nk_neige_vue","1");}catch(e){}
  nkFetesStyle();
  var box=document.createElement("div");box.id="nk-neige";box.setAttribute("aria-hidden","true");
  var n=window.innerWidth<600?18:32,h="";
  for(var i=0;i<n;i++){
    var dur=(5+Math.random()*4).toFixed(2),del=(Math.random()*3).toFixed(2),sz=(10+Math.random()*12).toFixed(0);
    h+='<i style="left:'+(Math.random()*100).toFixed(1)+'%;font-size:'+sz+'px;opacity:'+(0.55+Math.random()*0.4).toFixed(2)+
      ';animation-duration:'+dur+'s;animation-delay:'+del+'s;--dx:'+((Math.random()*80)-40).toFixed(0)+'px">'+(i%3?"❄":"❅")+'</i>';
  }
  box.innerHTML=h;document.body.appendChild(box);
  setTimeout(function(){box.style.opacity="0";},8500);
  setTimeout(function(){if(box.parentNode)box.parentNode.removeChild(box);},10000);
}

// ── Confettis (Nouvel An)
function nkConfettis(){
  if(!nkFetesEffetsOn()||document.getElementById("nk-confettis"))return;
  nkFetesStyle();
  var cols=["#f5c842","#e94f64","#1a9e7a","#3b82f6","#a855f7","#ff8a3d"];
  var box=document.createElement("div");box.id="nk-confettis";box.setAttribute("aria-hidden","true");
  var n=window.innerWidth<600?50:90,h="";
  for(var i=0;i<n;i++){
    h+='<b style="left:'+(Math.random()*100).toFixed(1)+'%;background:'+cols[i%cols.length]+
      ';animation-duration:'+(2.6+Math.random()*2.2).toFixed(2)+'s;animation-delay:'+(Math.random()*1.2).toFixed(2)+
      's;--dx:'+((Math.random()*160)-80).toFixed(0)+'px"></b>';
  }
  box.innerHTML=h;document.body.appendChild(box);
  setTimeout(function(){if(box.parentNode)box.parentNode.removeChild(box);},6500);
}

// ── Bonnet sur l'avatar
function nkBonnet(el){
  if(!el)return;
  if(nkFetesPeriode()&&nkFetesEffetsOn()){nkFetesStyle();el.classList.add("nk-bonnet");}
  else el.classList.remove("nk-bonnet");
}

// ── Bandeau de vœux en tête d'un conteneur
function nkFetesBandeau(conteneur,avant){
  var p=nkFetesPeriode();
  if(!conteneur)return;
  var ex=conteneur.querySelector(".nk-fetes-banner");
  if(ex)ex.parentNode.removeChild(ex);
  if(!p)return;
  var cle="nk_fetes_bandeau_"+_nkFetesSaison()+"_"+p;
  if(_nkFetesStock(cle)==="ferme")return;
  nkFetesStyle();
  var nom=(typeof CA!=="undefined"&&CA&&CA.nom)?esc(CA.nom):"votre association";
  var an=_nkFetesSaison()+1;
  var txt=p==="noel"
    ?"🎄 <b>Joyeuses fêtes</b> de la part de <b>"+nom+"</b> !"
    :"🎆 <b>Bonne année "+an+"</b> ! Toute l'équipe de <b>"+nom+"</b> vous souhaite le meilleur.";
  var d=document.createElement("div");d.className="nk-fetes-banner";
  d.innerHTML='<span class="nk-fb-txt">'+txt+'</span>'+
    '<button type="button" data-nk="effets" title="Activer ou couper les animations de fête">'+(nkFetesEffetsOn()?"❄️ Couper les effets":"❄️ Activer les effets")+'</button>'+
    '<button type="button" data-nk="fermer" title="Masquer ce message" aria-label="Masquer ce message">✕</button>';
  d.querySelector('[data-nk="fermer"]').onclick=function(){_nkFetesStock(cle,"ferme");if(d.parentNode)d.parentNode.removeChild(d);};
  d.querySelector('[data-nk="effets"]').onclick=function(){
    _nkFetesStock("nk_fetes_off",_nkFetesStock("nk_fetes_off")==="1"?null:"1");
    var on=nkFetesEffetsOn();
    this.textContent=on?"❄️ Couper les effets":"❄️ Activer les effets";
    ["nk-neige","nk-confettis"].forEach(function(id){var e=document.getElementById(id);if(e&&!on)e.parentNode.removeChild(e);});
    document.querySelectorAll(".nk-bonnet,#dash-av-lg,#mb-avatar").forEach(function(e){nkBonnet(e);});
  };
  if(avant&&avant.parentNode===conteneur)conteneur.insertBefore(d,avant);
  else conteneur.insertBefore(d,conteneur.firstChild);
}

// ── Récap de l'année + confettis : 1re connexion de janvier, une fois par association
function nkRecapAnnee(aid,mid){
  if(nkFetesPeriode()!=="nouvelan"||!aid||typeof sb==="undefined"||!sb)return;
  var annee=_nkFetesSaison(),cle="nk_recap_"+annee+"_"+aid+(mid?"_"+mid:"");
  if(_nkFetesStock(cle))return;
  _nkFetesStock(cle,"1");
  var deb=annee+"-01-01",fin=annee+"-12-31";
  var qR=sb.from("reunions").select("id",{count:"exact",head:true}).eq("association_id",aid).gte("date_reunion",deb).lte("date_reunion",fin);
  var qC=sb.from("cotisations").select("montant").eq("association_id",aid).eq("statut","paye").gte("date_paiement",deb).lte("date_paiement",fin);
  if(mid)qC=qC.eq("membre_id",mid);
  var qM=mid?null:sb.from("membres").select("id",{count:"exact",head:true}).eq("association_id",aid).eq("statut","actif");
  Promise.all([qR,qC,qM||Promise.resolve(null)]).then(function(rs){
    var lignes=[];
    if(rs[0]&&!rs[0].error&&rs[0].count!=null)lignes.push(["🤝 Réunions tenues",rs[0].count]);
    if(rs[1]&&!rs[1].error&&rs[1].data){
      var tot=rs[1].data.reduce(function(s,c){return s+(+c.montant||0);},0);
      if(tot>0)lignes.push([mid?"💶 Vos cotisations versées":"💶 Cotisations collectées",fmt(tot)+" "+_nkFetesSym()]);
    }
    if(rs[2]&&!rs[2].error&&rs[2].count)lignes.push(["👥 Membres actifs",rs[2].count]);
    nkConfettis();
    if(!lignes.length)return;
    nkFetesStyle();
    var nom=(typeof CA!=="undefined"&&CA&&CA.nom)?esc(CA.nom):"Votre association";
    var o=document.createElement("div");o.id="nk-recap";o.setAttribute("role","dialog");o.setAttribute("aria-label","Votre année "+annee);
    o.innerHTML='<div class="nk-rc"><div style="font-size:40px">🎆</div><h3>Bonne année '+(annee+1)+' !</h3>'+
      '<div style="color:var(--text2);font-size:13px;margin-bottom:12px">'+nom+' en '+annee+'</div>'+
      lignes.map(function(l){return '<div class="nk-rc-l"><span>'+l[0]+'</span><b>'+l[1]+'</b></div>';}).join("")+
      '<div style="font-size:13px;color:var(--text2);margin:14px 0 16px">Merci pour cette belle année ensemble !</div>'+
      '<button type="button" class="btn btn-primary" style="width:100%">Merci, c\'est parti !</button></div>';
    var fermer=function(){if(o.parentNode)o.parentNode.removeChild(o);};
    o.querySelector("button").onclick=fermer;
    o.onclick=function(e){if(e.target===o)fermer();};
    document.body.appendChild(o);
  }).catch(function(){});
}

// ── Branchements : après le tableau de bord admin et l'espace membre
(function(){
  if(typeof rDash==="function"){
    var _rDash=rDash;
    rDash=function(){
      var r=_rDash.apply(this,arguments);
      try{
        if(nkFetesPeriode()&&typeof CA!=="undefined"&&CA){
          var pg=document.getElementById("page-dashboard");
          nkFetesBandeau(pg,document.getElementById("dash-welcome-banner"));
          nkBonnet(document.getElementById("dash-av-lg"));
          nkNeige();
          nkRecapAnnee(CA.id,null);
        }
      }catch(e){console.warn("fêtes",e);}
      return r;
    };
  }
  if(typeof renderMembrePortal==="function"){
    var _rmp=renderMembrePortal;
    renderMembrePortal=function(m,mid,aid){
      var r=_rmp.apply(this,arguments);
      try{
        if(nkFetesPeriode()){
          nkFetesBandeau(document.getElementById("mb-content"));
          nkBonnet(document.getElementById("mb-avatar"));
          nkNeige();
          nkRecapAnnee(aid,mid);
        }
      }catch(e){console.warn("fêtes",e);}
      return r;
    };
  }
})();
