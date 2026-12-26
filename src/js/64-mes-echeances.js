// ================================================================
// MES ÉCHÉANCES — vue d'ensemble pour un membre de plusieurs associations (22/12/2026)
// Onglet « 🗓️ Mes échéances » de l'espace membre, affiché seulement si le compte
// a une fiche membre (même e-mail) dans au moins 2 associations qu'il peut ouvrir.
// Lecture seule : rassemble ce que le membre voit déjà association par association
// (la base ne lui laisse lire que les associations auxquelles son compte appartient).
// Total « Vous devez actuellement » : même règle que le bandeau de l'Accueil (_mbBandeauDu).
// ================================================================
var _ech={cle:null,quand:0,D:null,enCours:null,horizon:false};

function _echSym(a){return (a&&a.devise&&DEVISE_MAP[a.devise])||"€";}
function _echM(n,a){return fmt(n)+" "+_echSym(a);}
function _echYM(d){return d.getFullYear()+"-"+(d.getMonth()<9?"0":"")+(d.getMonth()+1);}
function _echMoisLbl(ym){
  var M=["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
  var p=String(ym||"").split("-");return p.length>1?M[(+p[1])-1]+" "+p[0]:"";
}
function _echLogo(a,taille){
  taille=taille||26;
  var nomA=(a&&a.nom)||"?";
  var ini=nomA.split(/\s+/).filter(Boolean).slice(0,2).map(function(w){return w.charAt(0);}).join("").toUpperCase()||"?";
  var url=String((a&&a.logo_url)||"");
  var ok=/^data:image\//i.test(url)||/^https:\/\//i.test(url);
  var coul=typeof nkCouleurValide==="function"?nkCouleurValide(a&&a.couleur_accent):"#1a7a5a";
  var hx=coul.replace("#","");if(hx.length===3)hx=hx.replace(/(.)/g,"$1$1");
  var lum=(parseInt(hx.slice(0,2),16)*299+parseInt(hx.slice(2,4),16)*587+parseInt(hx.slice(4,6),16)*114)/1000;
  var texte=lum>160?"#1d2b24":"#fff";
  var st='width:'+taille+'px;height:'+taille+'px;border-radius:50%;flex-shrink:0;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;font-size:'+Math.round(taille*0.38)+'px;font-weight:700;';
  if(ok)return '<span style="'+st+'background:#fff;border:1px solid var(--border)"><img src="'+esc(url)+'" alt="" style="width:100%;height:100%;object-fit:cover"></span>';
  return '<span style="'+st+'background:'+esc(coul)+';color:'+texte+'">'+esc(ini)+'</span>';
}

// Charge les fiches membre du compte dans toutes ses associations, puis ses échéances.
function _echCharger(force){
  if(!CU||!sb||window._DEMO_MODE)return Promise.resolve(null);
  var cle=CU.id;
  if(!force&&_ech.D&&_ech.cle===cle&&Date.now()-_ech.quand<120000)return Promise.resolve(_ech.D);
  if(_ech.enCours&&_ech.cle===cle)return _ech.enCours;
  _ech.cle=cle;
  var email=String(CU.email||"").toLowerCase().trim();
  var motif=email.replace(/[\\%_]/g,function(c){return "\\"+c;});
  _ech.enCours=Promise.all([
    sb.from("utilisateurs").select("*,associations(*)").eq("auth_user_id",CU.id),
    sb.from("membres").select("id,association_id,prenom,nom,email,statut").ilike("email",motif)
  ]).then(function(rs){
    var lignes=((rs[0]&&rs[0].data)||[]).filter(function(u){return u.associations;});
    var parAsso={};
    lignes.forEach(function(u){if(!parAsso[u.association_id])parAsso[u.association_id]={ud:u,a:u.associations,fiche:null};});
    ((rs[1]&&rs[1].data)||[]).forEach(function(f){
      var x=parAsso[f.association_id];if(!x)return;
      if(!x.fiche||(x.fiche.statut!=="actif"&&f.statut==="actif"))x.fiche=f;
    });
    var assos=Object.keys(parAsso).map(function(k){return parAsso[k];}).filter(function(x){return x.fiche;});
    if(assos.length<2){_ech.D={assos:assos,items:[]};_ech.quand=Date.now();return _ech.D;}
    var mids=assos.map(function(x){return x.fiche.id;}),aids=assos.map(function(x){return x.a.id;});
    var t=td();
    return Promise.all([
      sb.from("cotisations").select("id,association_id,membre_id,mois,montant,statut").in("membre_id",mids).eq("statut","impaye"), //0
      sb.from("retards").select("id,association_id,membre_id,montant,date_infraction,statut").in("membre_id",mids).eq("statut","impaye"), //1
      sb.from("amendes").select("*").in("membre_id",mids).eq("statut","impaye"), //2
      sb.from("remboursements").select("id,association_id,membre_id,type,montant,echeance,statut").in("membre_id",mids).eq("statut","en attente"), //3
      sb.from("tontine_cotisations").select("id,association_id,membre_id,tontine_id,mois_calendrier,montant_du,montant_paye,statut,tontines(nom,statut)").in("membre_id",mids).neq("statut","valide"), //4
      sb.from("tontine_tirage").select("id,association_id,membre_id,tontine_id,mois_calendrier,montant_gain,tontines(nom,statut)").in("membre_id",mids), //5
      sb.from("tontine_distributions").select("tirage_id,statut").in("membre_id",mids), //6
      sb.from("projets_participants").select("id,association_id,membre_id,solde_restant,date_echeance,projets(nom,statut,date_limite)").in("membre_id",mids), //7
      sb.from("adhesions").select("id,association_id,membre_id,annee,montant,statut,note").in("membre_id",mids).in("statut",["impaye","impayé"]), //8
      sb.from("va_prets").select("id,association_id,emprunteur_id,capital,interets,type_taux,precompte,date_echeance,statut").in("emprunteur_id",mids).neq("statut","rembourse"), //9
      sb.from("tontine_prets_primes").select("id,association_id,membre_id,montant,interets,date_echeance,statut").in("membre_id",mids).eq("statut","en_cours"), //10
      sb.from("reunions").select("id,association_id,titre,date_reunion,date_a_confirmer,lieu,heure_debut,hote_membre_id").in("association_id",aids).gte("date_reunion",t).order("date_reunion",{ascending:true}), //11
      sb.from("reunion_reponses").select("reunion_id,membre_id,reponse").in("membre_id",mids), //12
      sb.from("fonds_adhesion").select("association_id,membre_id,solde").in("membre_id",mids).lt("solde",-0.005) //13 fonds négatif = dette
    ]).then(function(r){
      var L=function(i){return (r[i]&&!r[i].error&&r[i].data)||[];};
      _ech.D={assos:assos,items:_echConstruire(assos,{
        cots:L(0),rets:L(1),ams:L(2),rembs:L(3),tCots:L(4),tTir:L(5),tDist:L(6),proj:L(7),adh:L(8),va:L(9),tpp:L(10),reus:L(11),reps:L(12),fneg:L(13)
      })};
      _ech.D.erreurs=r.filter(function(x){return x&&x.error;}).length;
      _ech.quand=Date.now();
      return _ech.D;
    });
  }).then(function(D){_ech.enCours=null;return D;},function(e){_ech.enCours=null;console.warn("[échéances]",e);return null;});
  return _ech.enCours;
}

// Transforme les lignes en échéances : {aid,date,etat:'retard'|'du'|'avenir'|'info',sens:'payer'|'recevoir'|'info',ico,lbl,det,montant,dette,onglet}
function _echConstruire(assos,d){
  var t=td(),curYM=_echYM(new Date());
  var midAsso={};assos.forEach(function(x){midAsso[x.fiche.id]=x.a.id;});
  var tontOk=function(tt){return tt&&(tt.statut==="en_negociation"||tt.statut==="verrouille"||tt.statut==="en_cours");};
  var it=[];
  function add(o){if(o.aid)it.push(o);}
  d.cots.forEach(function(c){
    var ym=String(c.mois||"").slice(0,7);
    add({aid:c.association_id,date:ym?ym+"-01":null,etat:"retard",sens:"payer",ico:"💳",lbl:"Cotisation"+(ym?" de "+_echMoisLbl(ym):""),montant:+c.montant||0,dette:true,onglet:"finances"});
  });
  d.rets.forEach(function(x){add({aid:x.association_id,date:x.date_infraction,etat:"du",sens:"payer",ico:"⏰",lbl:"Retard du "+fdD(x.date_infraction),montant:+x.montant||0,dette:true,onglet:"finances"});});
  d.ams.forEach(function(x){add({aid:x.association_id,date:x.date_infraction,etat:"du",sens:"payer",ico:"⚖️",lbl:"Amende"+(x.date_infraction?" du "+fdD(x.date_infraction):""),det:x.motif||"",montant:+x.montant||0,dette:true,onglet:"finances"});});
  d.adh.forEach(function(x){add({aid:x.association_id,date:null,etat:"du",sens:"payer",ico:"🏛️",lbl:"Fonds d'adhésion"+(x.annee?" "+x.annee:""),det:x.note||"",montant:+x.montant||0,dette:true,onglet:"finances"});});
  (d.fneg||[]).forEach(function(x){add({aid:x.association_id,date:null,etat:"du",sens:"payer",ico:"🏛️",lbl:"Fonds d'adhésion négatif",det:"À régulariser",montant:+(-x.solde).toFixed(2),dette:true,onglet:"finances"});});
  d.rembs.forEach(function(x){
    add({aid:x.association_id,date:x.echeance,etat:x.echeance&&x.echeance<t?"retard":"avenir",sens:"payer",ico:"✉️",lbl:"Remboursement d'enveloppe",montant:+x.montant||0,dette:true,onglet:"finances"});
  });
  d.proj.forEach(function(pp){
    var p=pp.projets;if(!p||p.statut==="cloture")return;
    var reste=Math.max(0,+pp.solde_restant||0);if(!reste)return;
    var e=pp.date_echeance||p.date_limite||null;
    add({aid:pp.association_id,date:e,etat:e&&e<t?"retard":(e?"avenir":"du"),sens:"payer",ico:"🏗️",lbl:"Projet « "+(p.nom||"")+" »",montant:reste,dette:true,onglet:"finances"});
  });
  d.tCots.forEach(function(c){
    if(!tontOk(c.tontines)||!c.mois_calendrier)return;
    var reste=Math.max(0,(+c.montant_du||0)-(+c.montant_paye||0));if(!reste)return;
    var ym=c.mois_calendrier;
    add({aid:c.association_id,date:ym+"-01",etat:ym<curYM?"retard":(ym===curYM?"du":"avenir"),sens:"payer",ico:"🎰",
      lbl:"Tontine"+(c.tontines.nom?" « "+c.tontines.nom+" »":"")+" — "+_echMoisLbl(ym),montant:reste,dette:ym<=curYM,onglet:"finances"});
  });
  var verse={};d.tDist.forEach(function(x){if(x.statut==="verse")verse[x.tirage_id]=1;});
  d.tTir.forEach(function(x){
    if(!tontOk(x.tontines)||!x.mois_calendrier||x.mois_calendrier<curYM||verse[x.id])return;
    add({aid:x.association_id,date:x.mois_calendrier+"-01",etat:"avenir",sens:"recevoir",ico:"🎉",
      lbl:"Mon tour de tontine"+(x.tontines.nom?" « "+x.tontines.nom+" »":"")+" — "+_echMoisLbl(x.mois_calendrier),montant:+x.montant_gain||0,onglet:"tontine"});
  });
  d.va.forEach(function(p){
    var du=typeof vaMontantDu==="function"?vaMontantDu(p):(+p.capital||0)+(+p.interets||0);
    add({aid:p.association_id,date:p.date_echeance,etat:p.date_echeance&&p.date_echeance<t?"retard":"avenir",sens:"payer",ico:"💰",lbl:"Remboursement Vente Argent",montant:du,onglet:"va"});
  });
  d.tpp.forEach(function(p){
    add({aid:p.association_id,date:p.date_echeance,etat:p.date_echeance&&p.date_echeance<t?"retard":"avenir",sens:"payer",ico:"🏦",lbl:"Prêt de la caisse des primes",montant:(+p.montant||0)+(+p.interets||0),onglet:"tontine"});
  });
  var rep={};d.reps.forEach(function(x){rep[x.reunion_id+"|"+x.membre_id]=x.reponse;});
  var vu={};
  d.reus.forEach(function(r){
    var x=assos.find(function(y){return y.a.id===r.association_id;});if(!x)return;
    // la prochaine réunion de chaque association, plus celles des 30 prochains jours
    var dans=(new Date(r.date_reunion)-new Date(t))/86400000;
    if(vu[r.association_id]&&dans>30)return;vu[r.association_id]=1;
    var mid=x.fiche.id,hote=r.hote_membre_id===mid,re=rep[r.id+"|"+mid]||"";
    if(r.date_a_confirmer){add({aid:r.association_id,date:r.date_reunion,sansJour:true,etat:"info",sens:"info",ico:"🤝",lbl:"Réunion · "+nkDateReu(r).replace("📌 ",""),det:r.lieu||"",onglet:"reunions"});return;}
    add({aid:r.association_id,date:r.date_reunion,etat:"info",sens:"info",ico:"🤝",
      lbl:(hote?"Réunion chez moi":"Réunion")+(r.heure_debut?" à "+String(r.heure_debut).slice(0,5):""),det:r.lieu||r.titre||"",
      presence:hote?"hote":re,onglet:"reunions"});
  });
  return it;
}

function _echCss(){
  if(E("ech-css"))return;
  var st=document.createElement("style");st.id="ech-css";
  st.textContent=".ech-mt-m{display:none}"+
    "@media(max-width:600px){.ech-mt-d{display:none}.ech-mt-m{display:block;margin-top:3px}"+
    ".ech-resume{grid-template-columns:repeat(2,minmax(0,1fr))!important}.ech-resume .ech-tot{font-size:16px!important}}";
  document.head.appendChild(st);
}
function _echHTML(D){
  _echCss();
  var t=td();
  var A={};D.assos.forEach(function(x){A[x.a.id]=x;});
  var items=D.items.filter(function(i){return A[i.aid];});
  var lim=new Date();lim.setDate(lim.getDate()+90);var limS=lim.toISOString().slice(0,10);
  var maintenant=items.filter(function(i){return i.etat==="retard"||i.etat==="du";})
    .sort(function(a,b){return (a.etat===b.etat?0:(a.etat==="retard"?-1:1))||String(a.date||"").localeCompare(String(b.date||""));});
  var avenirTous=items.filter(function(i){return i.etat==="avenir"||i.etat==="info";})
    .sort(function(a,b){return String(a.date||"").localeCompare(String(b.date||""));});
  var avenir=_ech.horizon?avenirTous:avenirTous.filter(function(i){return !i.date||i.date<=limS;});
  var caches=avenirTous.length-avenir.length;

  // Résumé par association : même total que « Vous devez actuellement » de l'Accueil
  var h='<div style="font-size:13px;color:var(--text2);margin-bottom:12px">Toutes vos échéances dans vos '+D.assos.length+' associations. Touchez une ligne pour ouvrir l\'association concernée.</div>';
  h+='<div class="ech-resume" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:16px">';
  D.assos.forEach(function(x){
    var tot=items.filter(function(i){return i.aid===x.a.id&&i.dette;}).reduce(function(s,i){return s+i.montant;},0);
    // Prêts (Vente Argent, caisse des primes) : pas dans le total de l'Accueil, montrés à part
    var prets=items.filter(function(i){return i.aid===x.a.id&&(i.onglet==="va"||i.ico==="🏦");}).reduce(function(s,i){return s+i.montant;},0);
    var ici=CA&&CA.id===x.a.id;
    h+='<button class="ech-asso" data-aid="'+esc(x.a.id)+'" style="text-align:left;cursor:pointer;padding:12px 14px;border-radius:var(--radius);background:var(--card);box-shadow:var(--shadow);border:1.5px solid '+(tot>0?'rgba(229,83,75,.35)':'rgba(26,158,122,.3)')+'">'+
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">'+_echLogo(x.a,26)+
      '<div style="font-weight:700;font-size:13px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0">'+esc(x.a.nom||"")+'</div></div>'+
      (tot>0?'<div style="font-size:11px;color:var(--text2)">Vous devez actuellement</div><div class="ech-tot" style="font-size:20px;font-weight:800;color:#e5534b">'+_echM(tot,x.a)+'</div>'
            :'<div style="font-size:15px;font-weight:800;color:#1a9e7a;margin-top:4px">✅ En ordre</div>')+
      (prets>0?'<div style="font-size:11px;color:var(--text2);margin-top:4px">+ prêt à rembourser : <strong>'+_echM(prets,x.a)+'</strong></div>':'')+
      (ici?'<div style="font-size:11px;color:var(--text3);margin-top:4px">📍 Vous êtes ici</div>':'')+
    '</button>';
  });
  h+='</div>';

  function ligne(i){
    var x=A[i.aid],a=x.a;
    var badge="";
    if(i.etat==="retard")badge='<span class="badge badge-red">⚠️ En retard</span>';
    else if(i.etat==="du")badge='<span class="badge badge-yellow">À régler</span>';
    else if(i.sens==="recevoir")badge='<span class="badge badge-green">À recevoir</span>';
    else if(i.presence==="hote")badge='<span class="badge badge-green">🏠 Vous recevez</span>';
    else if(i.presence==="oui")badge='<span class="badge badge-green">✅ Je viens</span>';
    else if(i.presence==="non")badge='<span class="badge badge-gray">❌ Excusé(e)</span>';
    else if(i.sens==="info")badge='<span class="badge badge-yellow">Répondre</span>';
    var mtTxt=i.sens==="info"?"":(i.sens==="recevoir"?"+ ":"")+_echM(i.montant,a);
    var mtSt='font-weight:800;font-size:14px;white-space:nowrap;color:'+(i.sens==="recevoir"?"#1a9e7a":"var(--text)");
    var mt=mtTxt?'<div class="ech-mt-d" style="'+mtSt+'">'+mtTxt+'</div>':'';
    return '<button class="ech-ligne" data-aid="'+esc(i.aid)+'" data-onglet="'+esc(i.onglet||"accueil")+'" style="width:100%;display:flex;align-items:center;gap:10px;padding:10px 4px;background:none;border:none;border-bottom:1px solid var(--border);cursor:pointer;text-align:left">'+
      '<div style="width:52px;flex-shrink:0;font-size:12px;line-height:1.3;font-weight:700;color:'+(i.etat==="retard"?"#e5534b":"var(--text2)")+'">'+(i.date&&i.sansJour?new Date(i.date+"T12:00:00").toLocaleDateString("fr-FR",{month:"short"})+`<div style="font-size:10px;font-weight:400;color:var(--text3)">`+i.date.slice(0,4)+"</div>":i.date?fdD(i.date).slice(0,5)+'<div style="font-size:10px;font-weight:400;color:var(--text3)">'+i.date.slice(0,4)+'</div>':'—')+'</div>'+
      _echLogo(a,24)+
      '<div style="flex:1;min-width:0">'+
        '<div style="font-size:13px;font-weight:600;color:var(--text);line-height:1.35">'+i.ico+' '+esc(i.lbl)+'</div>'+
        (mtTxt?'<div class="ech-mt-m" style="'+mtSt+'">'+mtTxt+'</div>':'')+
        '<div style="font-size:11px;color:var(--text3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(a.nom||"")+(i.det?' · '+esc(i.det):'')+'</div>'+
        (badge?'<div style="margin-top:4px;line-height:1.2">'+badge+'</div>':'')+
      '</div>'+mt+'</button>';
  }
  h+='<div class="card" style="margin-bottom:14px"><div class="card-title">🔴 À régler maintenant</div>'+
    (maintenant.length?maintenant.map(ligne).join(""):'<div style="font-size:13px;color:var(--text3);padding:6px 0">✅ Rien à régler pour le moment, dans aucune de vos associations.</div>')+'</div>';
  h+='<div class="card" style="margin-bottom:14px"><div class="card-title">📆 À venir'+(_ech.horizon?'':' <span style="font-size:11px;font-weight:400;color:var(--text3)">(3 prochains mois)</span>')+'</div>'+
    (avenir.length?avenir.map(ligne).join(""):'<div style="font-size:13px;color:var(--text3);padding:6px 0">Aucune échéance prévue.</div>')+
    (caches>0?'<button id="ech-plus" class="btn btn-secondary btn-sm" style="width:auto;margin-top:10px">Voir aussi les '+caches+' échéance(s) plus lointaine(s)</button>':'')+
    (_ech.horizon&&avenirTous.length?'<button id="ech-moins" class="btn btn-secondary btn-sm" style="width:auto;margin-top:10px">Revenir aux 3 prochains mois</button>':'')+
    '</div>';
  if(D.erreurs)h+='<div style="font-size:11px;color:var(--text3)">⚠️ Une partie des informations n\'a pas pu être chargée : actualisez la page pour réessayer.</div>';
  h+='<div style="font-size:11px;color:var(--text3);margin-top:6px">Une association n\'apparaît pas ? Elle vous a peut-être enregistré(e) avec une autre adresse e-mail : demandez à son bureau de la corriger sur votre fiche.</div>';
  return h;
}

// Ouvre l'association de la ligne (même parcours que « Changer »), puis l'onglet demandé
function _echOuvrir(aid,onglet){
  var D=_ech.D;if(!D)return;
  var x=D.assos.find(function(y){return y.a.id===aid;});if(!x)return;
  if(CA&&CA.id===aid&&E("mb-tabs-nav")){switchMbTab(E("mbt-"+onglet)?onglet:"accueil");window.scrollTo(0,0);return;}
  var ud=x.ud;
  if(String(ud.role||"").toLowerCase()==="membre"&&onglet&&/^[a-z]+$/.test(onglet)){
    try{var p=new URLSearchParams(location.search);p.set("onglet",onglet);history.replaceState(null,"",location.pathname+"?"+p.toString()+location.hash);}catch(e){}
  }
  window._mbActiveTab=null;
  toast("Ouverture de « "+(x.a.nom||"")+" »…");
  window.scrollTo(0,0);
  routerUtilisateur(ud);
}

function _echRendre(){
  var pan=E("mbt-echeances");if(!pan||!_ech.D)return;
  pan.innerHTML=_echHTML(_ech.D);
  pan.querySelectorAll(".ech-ligne").forEach(function(b){b.onclick=function(){_echOuvrir(b.getAttribute("data-aid"),b.getAttribute("data-onglet"));};});
  pan.querySelectorAll(".ech-asso").forEach(function(b){b.onclick=function(){_echOuvrir(b.getAttribute("data-aid"),"accueil");};});
  var plus=E("ech-plus");if(plus)plus.onclick=function(){_ech.horizon=true;_echRendre();};
  var moins=E("ech-moins");if(moins)moins.onclick=function(){_ech.horizon=false;_echRendre();};
}

// Ajoute l'onglet (après « Accueil ») si le compte est membre d'au moins 2 associations
function _mbEcheancesInit(){
  _echCharger(false).then(function(D){
    var nav=E("mb-tabs-nav"),acc=E("mbtb-accueil"),panelAcc=E("mbt-accueil");
    var ancien=E("mbtb-echeances");
    if(!D||D.assos.length<2||!nav||!acc||!panelAcc){if(ancien)ancien.remove();return;}
    var nRetard=D.items.filter(function(i){return i.etat==="retard";}).length;
    if(ancien)ancien.remove();
    var tmp=document.createElement("div");tmp.innerHTML=_mbTabBtn("echeances","🗓️","Mes échéances",nRetard);
    nav.insertBefore(tmp.firstChild,acc.nextSibling);
    if(!E("mbt-echeances")){
      var panel=document.createElement("div");panel.id="mbt-echeances";panel.className="mb-tab-panel";panel.style.display="none";
      panelAcc.parentNode.appendChild(panel);
    }
    _echRendre();
    if(window._mbActiveTab==="echeances")switchMbTab("echeances",true);
    // Une notification a pu demander cet onglet avant qu'il n'existe
    try{if(new URLSearchParams(location.search).get("onglet")==="echeances"&&typeof nkOngletDemande==="function")nkOngletDemande();}catch(e){}
  });
}

if(typeof renderMembrePortal==="function"){
  var _echRenderOrig=renderMembrePortal;
  renderMembrePortal=function(m,mid,aid){
    var r=_echRenderOrig.apply(this,arguments);
    try{_mbEcheancesInit();}catch(e){console.warn("[échéances]",e);}
    return r;
  };
}
// « Actualiser » recharge aussi les échéances
if(typeof rafraichirEspaceMembre==="function"){
  var _echRafOrig=rafraichirEspaceMembre;
  rafraichirEspaceMembre=function(){_ech.quand=0;return _echRafOrig.apply(this,arguments);};
}
