// ================================================================
// MODE DÉMO — Association fictive complète
// ================================================================
function lancerDemo(){
  window._DEMO_MODE=true;
  CA={
    id:"demo-asso-001",nom:"Diaspora Cameroun Paris",
    devise:"EUR",plan:"pro",couleur_accent:"#1a9e7a",
    heure_reunion:"17:30",tranche1_max:"18:00",tranche1_montant:2.5,
    tranche2_max:"19:00",tranche2_montant:5,
    montant_amende_absence:15,nb_absences_avant_amende:2,
    mois_reset:10,cycle_debut:1,cycle_duree:12,
    taux_retard:2,base_retard:"restant",grace_retard:7,
    duree_remboursement:3
  };
  MC=[
    {id:"m1",prenom:"Amara",nom:"Diallo",email:"amara@demo.app",tel:"+33 6 12 34 56 78",statut:"actif",date_adhesion:"2022-10-01"},
    {id:"m2",prenom:"Fatou",nom:"Mbaye",email:"fatou@demo.app",tel:"+33 7 23 45 67 89",statut:"actif",date_adhesion:"2022-10-01"},
    {id:"m3",prenom:"Kofi",nom:"Asante",email:"kofi@demo.app",tel:"+33 6 34 56 78 90",statut:"actif",date_adhesion:"2023-01-15"},
    {id:"m4",prenom:"Aissatou",nom:"Ba",email:"aissatou@demo.app",tel:"+33 7 45 67 89 01",statut:"actif",date_adhesion:"2023-01-15"},
    {id:"m5",prenom:"Moussa",nom:"Traoré",email:"moussa@demo.app",tel:"+33 6 56 78 90 12",statut:"actif",date_adhesion:"2023-03-10"},
    {id:"m6",prenom:"Ndeye",nom:"Sarr",email:"ndeye@demo.app",tel:"+33 7 67 89 01 23",statut:"actif",date_adhesion:"2023-03-10"},
    {id:"m7",prenom:"Ibrahim",nom:"Coulibaly",email:"ibrahim@demo.app",tel:"+33 6 78 90 12 34",statut:"actif",date_adhesion:"2023-06-01"},
    {id:"m8",prenom:"Mariama",nom:"Baldé",email:"mariama@demo.app",tel:"+33 7 89 01 23 45",statut:"actif",date_adhesion:"2023-06-01"},
    {id:"m9",prenom:"Seydou",nom:"Keita",email:"seydou@demo.app",tel:"+33 6 90 12 34 56",statut:"actif",date_adhesion:"2023-09-01"},
    {id:"m10",prenom:"Rokia",nom:"Touré",email:"rokia@demo.app",tel:"+33 7 01 23 45 67",statut:"actif",date_adhesion:"2023-09-01"},
    {id:"m11",prenom:"Ousmane",nom:"Diop",email:"ousmane@demo.app",tel:"+33 6 11 22 33 44",statut:"actif",date_adhesion:"2024-01-01"},
    {id:"m12",prenom:"Kadiatou",nom:"Sylla",email:"kadiatou@demo.app",tel:"+33 7 22 33 44 55",statut:"inactif",date_adhesion:"2022-10-01"},
  ];
  FC={caisse:14750,retards_total:680,amendes_total:240};
  CU={id:"demo-user",email:"demo@mboa.app"};
  window._DEMO_DATA={
    cotisations:_genDemoCots(),reunions:_genDemoReuns(),
    retards:_genDemoRets(),amendes:_genDemoAms(),
    dons:_genDemoDons(),prets:_genDemoPrets()
  };
  E("sb-nom").textContent=CA.nom;
  E("sb-plan").textContent="Plan pro";
  if(E("sb-user"))E("sb-user").textContent="Mode Démo";
  if(E("sb-role"))E("sb-role").textContent="Admin";
  if(E("sb-av"))E("sb-av").textContent="DM";
  if(E("sb-count"))E("sb-count").textContent=MC.filter(function(m){return m.statut==="actif";}).length;
  applyConf();
  showSS("app");
  // Bannière démo
  setTimeout(function(){
    if(!E("demo-banner")){
      var banner=document.createElement("div");
      banner.id="demo-banner";
      banner.style.cssText="background:var(--accent-light);border-bottom:1px solid rgba(26,158,122,.25);padding:8px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:13px;color:var(--accent-ink)";
      banner.innerHTML='<span>🎮 <strong>Mode Démo</strong> — Données fictives · Aucune modification enregistrée</span>'+
        '<button onclick="quitterDemo()" style="background:var(--accent);color:var(--on-accent);border:none;border-radius:6px;padding:5px 14px;font-size:12px;font-weight:700;cursor:pointer">Créer mon compte →</button>';
      var main=document.querySelector(".main-content")||document.querySelector("#main");
      if(main)main.insertBefore(banner,main.firstChild);
    }
  },200);
  rDashDemo();
}

function quitterDemo(){
  window._DEMO_MODE=false;
  CU=null;CA=null;MC=[];FC={};
  var b=E("demo-banner");if(b)b.remove();
  showSS("auth");
  setTimeout(function(){aTab(1);},100);
}

function _genDemoCots(){
  var mois=["2024-10","2024-11","2024-12","2025-01","2025-02","2025-03","2025-04","2025-05"];
  var c=[];
  MC.forEach(function(m){
    mois.forEach(function(mo){
      var p=Math.random()>0.18;
      c.push({id:"c-"+m.id+"-"+mo,membre_id:m.id,mois:mo,montant:25,statut:p?"paye":"impaye",date_paiement:p?mo+"-15":null});
    });
  });
  return c;
}
function _genDemoReuns(){
  return [
    {id:"r1",titre:"Réunion Oct 2024",date_reunion:"2024-10-19",presents:["m1","m2","m3","m4","m5","m6","m7","m9","m10","m11"],absents:["m8","m12"],retards_list:["m4"]},
    {id:"r2",titre:"Réunion Nov 2024",date_reunion:"2024-11-16",presents:["m1","m2","m3","m5","m6","m8","m9","m11"],absents:["m4","m7","m10","m12"],retards_list:["m5"]},
    {id:"r3",titre:"Réunion Déc 2024",date_reunion:"2024-12-21",presents:["m1","m2","m4","m5","m6","m7","m8","m9","m10","m11"],absents:["m3","m12"],retards_list:[]},
    {id:"r4",titre:"Réunion Jan 2025",date_reunion:"2025-01-18",presents:["m1","m2","m3","m4","m5","m6","m8","m9","m10","m11"],absents:["m7","m12"],retards_list:["m3","m8"]},
    {id:"r5",titre:"Réunion Fév 2025",date_reunion:"2025-02-15",presents:["m1","m2","m3","m5","m6","m7","m9","m10","m11"],absents:["m4","m8","m12"],retards_list:["m7"]},
    {id:"r6",titre:"Réunion Mars 2025",date_reunion:"2025-03-15",presents:["m1","m2","m3","m4","m5","m6","m7","m8","m9","m10","m11"],absents:["m12"],retards_list:[]},
    {id:"r7",titre:"Réunion Avr 2025",date_reunion:"2025-04-19",presents:["m1","m2","m4","m5","m6","m7","m9","m10","m11"],absents:["m3","m8","m12"],retards_list:["m4","m9"]},
    {id:"r8",titre:"Réunion Mai 2025",date_reunion:"2025-05-17",presents:["m1","m2","m3","m4","m5","m6","m7","m8","m9","m10","m11"],absents:["m12"],retards_list:[]},
  ];
}
function _genDemoRets(){
  return [
    {id:"rt1",membre_id:"m4",montant:2.5,statut:"paye",date_retard:"2024-10-19",motif:"Retard Oct"},
    {id:"rt2",membre_id:"m5",montant:2.5,statut:"paye",date_retard:"2024-11-16",motif:"Retard Nov"},
    {id:"rt3",membre_id:"m3",montant:5,statut:"impaye",date_retard:"2025-01-18",motif:"Retard Jan"},
    {id:"rt4",membre_id:"m8",montant:5,statut:"impaye",date_retard:"2025-01-18",motif:"Retard Jan"},
    {id:"rt5",membre_id:"m7",montant:2.5,statut:"paye",date_retard:"2025-02-15",motif:"Retard Fév"},
    {id:"rt6",membre_id:"m4",montant:5,statut:"impaye",date_retard:"2025-04-19",motif:"Retard Avr"},
    {id:"rt7",membre_id:"m9",montant:5,statut:"impaye",date_retard:"2025-04-19",motif:"Retard Avr"},
  ];
}
function _genDemoAms(){
  return [
    {id:"am1",membre_id:"m12",montant:15,statut:"impaye",date_amende:"2024-12-21",motif:"2 absences consécutives"},
    {id:"am2",membre_id:"m12",montant:15,statut:"impaye",date_amende:"2025-02-15",motif:"2 absences consécutives"},
    {id:"am3",membre_id:"m8",montant:15,statut:"paye",date_amende:"2025-03-15",motif:"Absences répétées"},
  ];
}
function _genDemoDons(){
  return [
    {id:"d1",beneficiaire_id:"m6",montant:300,date_don:"2024-11-20",motif:"Aide maladie familiale"},
    {id:"d2",beneficiaire_id:"m9",montant:500,date_don:"2025-02-10",motif:"Aide logement"},
  ];
}
function _genDemoPrets(){
  return [
    {id:"p1",beneficiaire_id:"m3",montant:1000,date_pret:"2024-10-25",motif:"Projet personnel",statut:"en cours"},
    {id:"p2",beneficiaire_id:"m7",montant:500,date_pret:"2025-01-20",motif:"Formation professionnelle",statut:"en cours"},
    {id:"p3",beneficiaire_id:"m2",montant:750,date_pret:"2024-08-10",motif:"Urgence médicale",statut:"rembourse"},
  ];
}

function rDashDemo(){
  var sym="€";
  var d=window._DEMO_DATA;
  var cotsPaids=d.cotisations.filter(function(c){return c.statut==="paye";}).length;
  var cotsTotal=d.cotisations.length;
  var retImp=d.retards.filter(function(r){return r.statut==="impaye";}).reduce(function(s,r){return s+(+r.montant);},0);
  var stats=[
    {label:"Caisse totale",val:"14 750 "+sym,sub:"↑ +250 ce mois",col:"var(--accent-ink)"},
    {label:"Cotisations payées",val:cotsPaids+" / "+cotsTotal,sub:Math.round(cotsPaids/cotsTotal*100)+"% de taux",col:"var(--green)"},
    {label:"Retards impayés",val:retImp.toFixed(2)+" "+sym,sub:d.retards.filter(function(r){return r.statut==="impaye";}).length+" membres",col:"var(--red)"},
    {label:"Membres actifs",val:""+MC.filter(function(m){return m.statut==="actif";}).length,sub:"1 inactif",col:"#63B3ED"},
  ];
  var statsH='<div class="sg" style="margin-bottom:20px">'+stats.map(function(s){
    return '<div class="stat-card" style="border-color:'+s.col+'33"><div class="stat-label">'+s.label+'</div><div class="stat-val" style="color:'+s.col+'">'+s.val+'</div><div class="stat-sub">'+s.sub+'</div></div>';
  }).join("")+"</div>";

  var reunH='<div class="card" style="margin-bottom:16px"><div class="card-title">Réunions récentes</div>'+
    d.reunions.slice(-4).reverse().map(function(r){
      var tot=r.presents.length+r.absents.length;
      var pct=tot?Math.round(r.presents.length/tot*100):0;
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--border);font-size:13px">'+
        '<div><div style="font-weight:600;color:var(--text)">'+esc(r.titre)+'</div><div style="font-size:11px;color:var(--text3)">'+fdD(r.date_reunion)+'</div></div>'+
        '<div style="display:flex;align-items:center;gap:10px">'+
        '<span style="color:var(--green);font-size:12px">'+r.presents.length+' présents</span>'+
        '<span style="color:var(--red);font-size:12px">'+r.absents.length+' absents</span>'+
        '<span class="badge '+(pct>=80?"badge-green":"badge-yellow")+'" style="font-size:11px">'+pct+'%</span></div></div>';
    }).join("")+"</div>";

  var cotH='<div class="card" style="margin-bottom:16px"><div class="card-title">Cotisations récentes</div>'+
    '<div class="table-wrap"><table><thead><tr><th>Membre</th><th>Mois</th><th>Montant</th><th>Statut</th></tr></thead><tbody>'+
    d.cotisations.slice(-12).reverse().map(function(c){
      var m=MC.find(function(x){return x.id===c.membre_id;});
      return '<tr><td>'+(m?m.prenom+" "+m.nom:"—")+'</td><td>'+c.mois+'</td><td>'+c.montant+' '+sym+'</td>'+
        '<td><span class="badge '+(c.statut==="paye"?"badge-green":"badge-red")+'">'+(c.statut==="paye"?"Payé":"Impayé")+'</span></td></tr>';
    }).join("")+"</tbody></table></div></div>";

  var donH='<div class="card"><div class="card-title">Enveloppes &amp; Prêts accordés</div>'+
    [].concat(
      d.dons.map(function(x){var m=MC.find(function(z){return z.id===x.beneficiaire_id;});return {type:"Enveloppe",nom:m?m.prenom+" "+m.nom:"—",montant:x.montant,date:x.date_don,motif:x.motif,col:"badge-purple"};}),
      d.prets.map(function(x){var m=MC.find(function(z){return z.id===x.beneficiaire_id;});return {type:"Prêt",nom:m?m.prenom+" "+m.nom:"—",montant:x.montant,date:x.date_pret,motif:x.motif,col:"badge-blue"};})
    ).map(function(x){
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--border);font-size:13px">'+
        '<div><span class="badge '+x.col+'" style="margin-right:8px">'+esc(x.type)+'</span><span style="font-weight:600">'+esc(x.nom)+'</span>'+
        '<div style="font-size:11px;color:var(--text3);margin-top:2px">'+esc(x.motif)+' · '+fdD(x.date)+'</div></div>'+
        '<span style="font-weight:700;color:var(--accent-ink)">'+x.montant+' '+sym+'</span></div>';
    }).join("")+"</div>";

  sH("page-dashboard", statsH+reunH+cotH+donH);
}

function rDash(){
  if(!CA)return;
  updateDashBanner();
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"EUR";
  refreshCache().then(function(){
    var aid=CA.id;
    var actifs=MC.filter(function(m){return m.statut==="actif";}).length;
    var totalFonds=Object.values(FC).reduce(function(a,b){return a+b;},0);
    var plan=CA.plan||"gratuit";
    var dNow=new Date();
    var curYM=dNow.getFullYear()+"-"+(dNow.getMonth()<9?"0":"")+(dNow.getMonth()+1);
    var dNext=new Date(dNow.getFullYear(),dNow.getMonth()+1,1);
    var nextYM=dNext.getFullYear()+"-"+(dNext.getMonth()<9?"0":"")+(dNext.getMonth()+1);
    Promise.all([
      sb.from("cotisations").select("montant,statut,date_paiement").eq("association_id",aid),
      sb.from("retards").select("montant,membre_id").eq("association_id",aid).eq("statut","impaye"),
      sb.from("amendes").select("montant").eq("association_id",aid).eq("statut","impaye"),
      sb.from("remboursements").select("membre_id,montant,type").eq("association_id",aid).eq("statut","en attente"),
      sb.from("projets_participants").select("membre_id,solde_restant").eq("association_id",aid),
      sb.from("retards").select("montant,membre_id,date_paiement,date_infraction").eq("association_id",aid).eq("statut","paye"),
      sb.from("amendes").select("montant,membre_id,date_paiement,date_infraction").eq("association_id",aid).eq("statut","paye"),
      sb.from("sorties_caisse").select("montant,date_sortie").eq("association_id",aid),
      sb.from("reunions").select("id,titre,date_reunion,presents,absents,retards_list").eq("association_id",aid).lte("date_reunion",td()).order("date_reunion",{ascending:false}).limit(5),
      sb.from("virements_cotisation").select("montant").eq("association_id",aid),
      sb.from("tontine_cotisations").select("montant_du").eq("association_id",aid).eq("statut","valide"),
      sb.from("tontine_distributions").select("montant").eq("association_id",aid).eq("statut","verse"),
      sb.from("declarations_paiement").select("*").eq("association_id",aid).eq("statut","en_attente").order("created_at",{ascending:false}).then(function(r){return {data:(r&&r.data)||[],error:r&&r.error};}),
      sb.from("caisses_perso").select("id,nom,description,couleur,sources_json").eq("association_id",aid).order("created_at"),
      sb.from("caisse_operations").select("caisse_id,type,montant").eq("association_id",aid),
      sb.from("tontines").select("id,nom,statut").eq("association_id",aid),
      sb.from("tontine_tirage").select("membre_id,mois_calendrier,montant_gain,tontine_id").eq("association_id",aid).in("mois_calendrier",[curYM,nextYM]),
      // rs[17] Tontine aux enchères : primes d'enchère déjà reversées aux membres (sortent du fonds)
      sb.from("tontine_primes_repartition").select("montant").eq("association_id",aid).eq("statut","verse"),
      // rs[18] Prêts sur la caisse des primes : capital sorti (en cours / retenu), intérêts rentrés (remboursés)
      sb.from("tontine_prets_primes").select("montant,interets,statut").eq("association_id",aid),
      // rs[19] Soldes d'ouverture (caisse principale / fond cotisations) saisis au démarrage
      sb.from("soldes_ouverture").select("caisse,montant,date_solde").eq("association_id",aid),
    ]).then(function(rs){
      var cots=rs[0].data||[],rets=rs[1].data||[],ams=rs[2].data||[];
      var rembs=rs[3].data||[],projParts=rs[4].data||[];
      var retsPayes=rs[5].data||[],amsPayes=rs[6].data||[],sorties=rs[7].data||[];
      var reunions5=rs[8].data||[];
      var virements=rs[9].data||[];
      var tontCots=rs[10].data||[];
      var tontTirage=rs[11].data||[];
      var declarations=(rs[12]&&rs[12].data)||[];
      var caissesList=rs[13].data||[];
      var caisseOps=rs[14].data||[];
      var tontinesAll=rs[15].data||[];
      var tirageCurNext=rs[16].data||[];
      window._CAISSES_CACHE=caissesList;
      var ouvertures=(rs[19]&&rs[19].data)||[];
      var soldeCaisse=nkOuverture(ouvertures,"principale")+(retsPayes.reduce(function(s,r){return s+(+r.montant);},0)+amsPayes.reduce(function(s,a){return s+(+a.montant);},0))-sorties.reduce(function(s,so){return s+(+so.montant);},0);
      var totC=cots.filter(function(c){return c.statut==="paye";}).reduce(function(s,c){return s+(+c.montant);},0);
      var impC=cots.filter(function(c){return c.statut==="impaye";}).length;
      var totR=rets.reduce(function(s,r){return s+(+r.montant);},0);
      var totA=ams.reduce(function(s,a){return s+(+a.montant);},0);
      var projEC=projParts.filter(function(p){return p.solde_restant>0;}).reduce(function(s,p){return s+(+p.solde_restant);},0);
      var totRembAttente=rembs.reduce(function(s,r){return s+(+r.montant);},0);
      var soldeReel=totalFonds-totRembAttente;
      var totVirements=virements.reduce(function(s,v){return s+(+v.montant);},0);
      // Tontine : entrées = cotisations tontine validées collectées
      var totTontCots=tontCots.reduce(function(s,c){return s+(+c.montant_du);},0);
      // Tontine : sorties = gains effectivement versés aux gagnants (tontine_distributions)
      var totTontGains=tontTirage.reduce(function(s,t){return s+(+t.montant||0);},0);
      totTontGains+=((rs[17]&&rs[17].data)||[]).reduce(function(s,p){return s+(+p.montant||0);},0);
      ((rs[18]&&rs[18].data)||[]).forEach(function(p){if(p.statut==="en_cours"||p.statut==="retenu")totTontGains+=(+p.montant||0);else if(p.statut==="rembourse")totTontGains-=(+p.interets||0);});
      var soldeFondCot=nkOuverture(ouvertures,"cotisations")+totC-totVirements+totTontCots-totTontGains;

      var warn="";
      if((plan==="essai"||plan==="gratuit")&&actifs>=8)warn='<div class="alert alert-warning" style="margin-bottom:16px">Vous approchez la limite de 10 membres du plan gratuit.</div>';
      // Déclarations en attente
      if(declarations.length>0){
        warn+='<div class="alert" style="margin-bottom:16px;background:var(--accent-light);border:1px solid rgba(26,158,122,.3);border-radius:10px;padding:12px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px">'+
          '<div style="display:flex;align-items:center;gap:10px">'+
          '<span style="font-size:20px">💳</span>'+
          '<div><div style="font-size:13px;font-weight:700;color:var(--accent-ink)">'+declarations.length+' déclaration(s) de paiement en attente</div>'+
          '<div style="font-size:12px;color:var(--text2)">Des membres ont déclaré des paiements à valider</div></div>'+
          '</div>'+
          '<button onclick="G(\'mon-compte\')" style="background:var(--accent);color:var(--on-accent);border:none;border-radius:8px;padding:7px 16px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap">Voir →</button>'+
          '</div>';
      }
      // Bouton notifications si pas encore activé
      if(typeof Notification!=='undefined'&&Notification.permission!=='granted'){
        warn+='<div style="margin-bottom:16px;background:rgba(45,122,79,.06);border:1px solid rgba(45,122,79,.2);border-radius:10px;padding:12px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px">'+
          '<div style="display:flex;align-items:center;gap:10px">'+
          '<span style="font-size:20px">🔔</span>'+
          '<div><div style="font-size:13px;font-weight:700;color:#7fd4a0">Activez les notifications push</div>'+
          '<div style="font-size:12px;color:var(--text2)">Soyez alerté des paiements, réunions et cotisations en temps réel</div></div>'+
          '</div>'+
          '<button onclick="demanderPermissionPush()" style="background:#2D7A4F;color:#fff;border:none;border-radius:8px;padding:7px 16px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap">🔔 Activer</button>'+
          '</div>';
      }
      sH("dash-warn",warn);

      // Stats — Solde fond cotisation à la place de Cotisations perçues
      sH("dash-stats",
        '<div class="stat-card yellow"><div class="stat-label">Membres actifs</div><div class="stat-val">'+actifs+'</div><div class="stat-sub">'+MC.length+" au total</div></div>"+
        '<div class="stat-card '+(soldeFondCot>=0?"green":"red")+'"><div class="stat-label">Solde fond cotisation</div><div class="stat-val" style="color:'+(soldeFondCot>=0?"var(--green)":"var(--red)")+'">'+ fmt(soldeFondCot)+' '+sym+'</div><div class="stat-sub">Cotis. + Tontines - Virements</div></div>'+
        '<div class="stat-card blue"><div class="stat-label">Fond adhésion total</div><div class="stat-val">'+fmt(totalFonds)+' '+sym+'</div><div class="stat-sub">Brut</div></div>'+
        '<div class="stat-card '+(soldeReel>=0?"green":"red")+'"><div class="stat-label">Fond adhésion disponible</div><div class="stat-val" style="color:'+(soldeReel>=0?"var(--green)":"var(--red)")+'">'+ fmt(soldeReel)+' '+sym+'</div><div class="stat-sub">Après enveloppes en cours</div></div>'+
        '<div class="stat-card '+(projEC>0?"yellow":"green")+'"><div class="stat-label">Projets — restant dû</div><div class="stat-val">'+fmt(projEC)+' '+sym+'</div><div class="stat-sub">Versements en cours</div></div>'+
        '<div class="stat-card red"><div class="stat-label">Sanctions impayées</div><div class="stat-val">'+fmt(totR+totA)+' '+sym+'</div><div class="stat-sub">Retards + amendes</div></div>'+
        '<div class="stat-card '+(soldeCaisse>=0?"green":"red")+'"><div class="stat-label">Solde caisse</div><div class="stat-val" style="color:'+(soldeCaisse>=0?"var(--green)":"var(--red)")+'">'+ fmt(soldeCaisse)+' '+sym+'</div><div class="stat-sub">Retards+Amendes-Sorties</div></div>'
      );

      // 5 dernières réunions
      var reunH="";
      if(reunions5.length){
        reunH='<div class="card" style="margin-bottom:16px"><div class="card-title">📅 5 dernières réunions</div>'+
          '<div class="table-wrap"><table><thead><tr>'+
          '<th>Réunion</th><th>Date</th><th style="text-align:center">Présents</th><th style="text-align:center">Absents</th><th style="text-align:center">Retards</th><th style="text-align:center">Taux</th>'+
          '</tr></thead><tbody>';
        reunions5.forEach(function(r){
          var p=(r.presents||[]).length,a=(r.absents||[]).length,rt=(r.retards_list||[]).length;
          var tot=p+a,pct=tot>0?Math.round(p/tot*100):0;
          var col=pct>=80?"var(--green)":pct>=60?"var(--orange)":"var(--red)";
          reunH+='<tr><td style="font-weight:600">'+esc(r.titre)+'</td><td>'+fdD(r.date_reunion)+'</td>'+
            '<td style="text-align:center;color:var(--green);font-weight:600">'+p+'</td>'+
            '<td style="text-align:center;color:var(--red);font-weight:600">'+a+'</td>'+
            '<td style="text-align:center;color:var(--accent-ink)">'+rt+'</td>'+
            '<td style="text-align:center"><span style="font-weight:700;color:'+col+'">'+pct+'%</span></td></tr>';
        });
        reunH+='</tbody></table></div></div>';
      } else {
        reunH='<div class="card" style="margin-bottom:16px"><div class="card-title">📅 5 dernières réunions</div><div class="empty">Aucune réunion enregistrée</div></div>';
      }


      // Top 3 présences
      var presCount={};
      MC.forEach(function(m){presCount[m.id]=0;});
      reunions5.forEach(function(r){
        (r.presents||[]).forEach(function(mid){presCount[mid]=(presCount[mid]||0)+1;});
      });
      var sortedPres=MC.filter(function(m){return m.statut==="actif";})
        .map(function(m){return {m:m,count:presCount[m.id]||0,tot:reunions5.length};})
        .sort(function(a,b){return b.count-a.count;}).slice(0,3);
      var medals=["🥇","🥈","🥉"];

      // Données mensuelles caisse (nécessaires pour "Solde net ce mois")
      var now=new Date();
      var moisLabels=[],moisKeys=[];
      for(var mi=5;mi>=0;mi--){
        var d=new Date(now.getFullYear(),now.getMonth()-mi,1);
        var mk=(d.getFullYear()+"-"+(d.getMonth()+1<10?"0":"")+(d.getMonth()+1));
        moisLabels.push(["Jan","Fév","Mar","Avr","Mai","Jun","Jul","Aoû","Sep","Oct","Nov","Déc"][d.getMonth()]+" "+(d.getFullYear()+"").slice(2));
        moisKeys.push(mk);
      }
      var caisseParMois=moisKeys.map(function(mk){
        var e=cots.filter(function(x){return x.statut==="paye"&&(x.date_paiement||"").slice(0,7)===mk;}).reduce(function(s,x){return s+(+x.montant);},0);
        e+=retsPayes.filter(function(x){return (x.date_paiement||"").slice(0,7)===mk;}).reduce(function(s,x){return s+(+x.montant);},0);
        e+=amsPayes.filter(function(x){return (x.date_paiement||"").slice(0,7)===mk;}).reduce(function(s,x){return s+(+x.montant);},0);
        var s2=sorties.filter(function(x){return (x.date_sortie||"").slice(0,7)===mk;}).reduce(function(s,x){return s+(+x.montant);},0);
        return {label:mk,entrees:e,sorties:s2,net:e-s2};
      });
      var netMois=caisseParMois[caisseParMois.length-1];
      var colNet=netMois.net>=0?"var(--green)":"var(--red)";

      var medals=["🥇","🥈","🥉"];

      // Grille 2 colonnes : Top présences | Solde net ce mois
      var topH='<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">'+
        // Col 1 — Top présences
        '<div class="card"><div class="card-title">🏆 Top présences <span style="font-size:11px;color:var(--text3);font-weight:400">(5 dernières réunions)</span></div>'+
        (sortedPres.length?sortedPres.map(function(x,i){
          var pct=x.tot>0?Math.round(x.count/x.tot*100):0;
          return '<div style="display:flex;align-items:center;gap:8px;padding:8px 0;'+(i<sortedPres.length-1?"border-bottom:1px solid var(--border)":"")+'">' +
            '<span style="font-size:18px;flex-shrink:0">'+medals[i]+'</span>'+avEl(x.m.id)+
            '<div style="flex:1;min-width:0"><div style="font-size:12px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+x.m.prenom+' '+x.m.nom+'</div>'+
            '<div style="font-size:10px;color:var(--text3)">'+x.count+'/'+x.tot+' réunions</div>'+
            '<div class="progress-bar-container" style="margin-top:3px"><div class="progress-bar" style="width:'+pct+'%;background:var(--green)"></div></div></div>'+
            '<span style="font-size:12px;font-weight:700;color:var(--green);flex-shrink:0">'+pct+'%</span></div>';
        }).join(""):'<div class="empty">Pas de données</div>')+
        '</div>'+
        // Col 2 — Solde net ce mois
        '<div class="card">'+
        '<div class="card-title" style="font-size:13px">💰 Solde net ce mois</div>'+
        '<div style="text-align:center;padding:12px 0">'+
        '<div style="font-size:30px;font-weight:700;color:'+colNet+'">'+(netMois.net>=0?"+":"")+fmt(netMois.net)+' '+sym+'</div>'+
        '<div style="font-size:11px;color:var(--text3);margin-top:4px">'+moisLabels[moisLabels.length-1]+'</div>'+
        '<div style="display:flex;justify-content:center;gap:16px;margin-top:14px;font-size:12px">'+
        '<div><div style="color:var(--green);font-weight:600">+'+fmt(netMois.entrees)+' '+sym+'</div><div style="font-size:10px;color:var(--text3)">Entrées</div></div>'+
        '<div><div style="color:var(--red);font-weight:600">-'+fmt(netMois.sorties)+' '+sym+'</div><div style="font-size:10px;color:var(--text3)">Sorties</div></div>'+
        '</div>'+
        '</div>'+
        '</div>';

      // Injecter les nouvelles sections dans le dashboard
      var dashEl=E("page-dashboard");
      var existingReun=E("dash-reunions");
      if(!existingReun&&dashEl){
        var div=document.createElement("div");div.id="dash-reunions";
        var statsEl=E("dash-stats");
        if(statsEl&&statsEl.parentNode)statsEl.parentNode.insertBefore(div,statsEl.nextSibling);
        else dashEl.appendChild(div);
      }
      if(E("dash-reunions"))E("dash-reunions").innerHTML=reunH+topH;


      // Fond adhésion par membre
      var fh=MC.filter(function(m){return m.statut==="actif";}).map(function(m){
        var fond=FC[m.id]||0;
        var engM=rembs.filter(function(r){return r.membre_id===m.id;}).reduce(function(s,r){return s+(+r.montant);},0);
        var soldeM=+(fond-engM).toFixed(2);
        var pct=totalFonds>0?Math.min(100,Math.round(fond/totalFonds*100)):0;
        var col=soldeM>=0?"var(--green)":"var(--red)";
        return '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">'+avEl(m.id)+
          '<div style="flex:1"><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:3px">'+
          '<span>'+esc(m.prenom)+" "+esc(m.nom)+'</span>'+
          '<span style="font-weight:600">'+fmt(fond)+' '+sym+
          (engM>0?' <span style="color:var(--red);font-size:11px">(-'+fmt(engM)+')</span>':'')+
          ' = <span style="color:'+col+'">'+fmt(soldeM)+' '+sym+'</span></span>'+
          '</div><div class="progress-bar-container"><div class="progress-bar" style="width:'+pct+'%"></div></div></div></div>';
      }).join("");
      sH("dash-fonds",fh||'<div class="empty">Aucun membre actif</div>');

      // Bénéficiaires tontine — ce mois / mois prochain (cycles avec tirage fixé)
      var tontineValidIds={};
      tontinesAll.forEach(function(t){if(t.statut==="en_negociation"||t.statut==="verrouille"||t.statut==="en_cours")tontineValidIds[t.id]=true;});
      var gagnantsCur=[],gagnantsNext=[];
      tirageCurNext.forEach(function(s){
        if(!tontineValidIds[s.tontine_id])return;
        var mb=MC.find(function(x){return x.id===s.membre_id;});
        var item={nom:mb?mb.prenom+" "+mb.nom:"?",membre_id:s.membre_id,montant:s.montant_gain};
        if(s.mois_calendrier===curYM)gagnantsCur.push(item);
        else if(s.mois_calendrier===nextYM)gagnantsNext.push(item);
      });
      function tBenefListH(list){
        if(!list.length)return '<div class="empty" style="padding:8px 0">Aucun</div>';
        return list.map(function(g){
          return '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">'+avEl(g.membre_id)+
            '<div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(g.nom)+'</div></div>'+
            '<span style="font-size:12px;font-weight:700;color:var(--accent-ink);flex-shrink:0">'+fmt(g.montant)+' '+sym+'</span></div>';
        }).join("");
      }
      var tb='<div style="margin-bottom:14px"><div style="font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:var(--text3);margin-bottom:8px">🎯 Ce mois-ci</div>'+tBenefListH(gagnantsCur)+'</div>'+
        '<div><div style="font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:var(--text3);margin-bottom:8px">📆 Mois prochain</div>'+tBenefListH(gagnantsNext)+'</div>';
      sH("dash-tontine-benef",tontinesAll.length?tb:'<div class="empty">Aucune tontine active</div>');
      // 🏆 Les Sponsors Officiels de la Caisse — saison en cours
      var saiP=saison();
      sH("dash-podium",podiumH(calcPodium(retsPayes,amsPayes,ds2(saiP-1),ds2(saiP)),mNm,function(v){return fmt(v)+" "+sym;},(saiP-1)+"-"+saiP,null));

      // Caisses personnalisées — cartes KPI
      if(caissesList.length){
        var caissesAvecSolde=caissesList.map(function(c){
          var ops=caisseOps.filter(function(o){return o.caisse_id===c.id;});
          var totE=ops.filter(function(o){return o.type==="entree";}).reduce(function(s,o){return s+(+o.montant);},0);
          var totS=ops.filter(function(o){return o.type==="sortie";}).reduce(function(s,o){return s+(+o.montant);},0);
          return {c:c,totE:totE,totS:totS,solde:totE-totS};
        });
        var totalPerso=caissesAvecSolde.reduce(function(s,x){return s+x.solde;},0);
        var cartes=caissesAvecSolde.map(function(x){
          var col=x.c.couleur||"var(--accent)";
          var soldeCol=x.solde>=0?"var(--green)":"var(--red)";
          return '<div class="stat-card" style="border-top:3px solid '+col+';cursor:pointer" onclick="openCaisse(\''+x.c.id+'\')" title="Voir le journal">'+
            '<div class="stat-label"><span style="color:'+col+'">●</span> '+x.c.nom+'</div>'+
            '<div class="stat-val" style="color:'+soldeCol+'">'+fmt(x.solde)+' '+sym+'</div>'+
            '<div class="stat-sub">+'+fmt(x.totE)+' &nbsp;/&nbsp; -'+fmt(x.totS)+'</div>'+
            '</div>';
        }).join('');
        var carteTotal='<div class="stat-card" style="border-top:3px solid var(--text3)">'+
          '<div class="stat-label">Total caisses perso</div>'+
          '<div class="stat-val" style="color:'+(totalPerso>=0?"var(--green)":"var(--red)")+'">'+fmt(totalPerso)+' '+sym+'</div>'+
          '<div class="stat-sub">'+caissesAvecSolde.length+' caisse(s)</div>'+
          '</div>';
        sH("dash-caisses-perso",
          '<div style="font-size:11px;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;font-weight:600;margin-bottom:8px">💼 Caisses personnalisées</div>'+
          '<div class="stat-grid">'+cartes+carteTotal+'</div>'
        );
      } else {
        sH("dash-caisses-perso","");
      }

      var planEl=E("sb-plan");
      if(planEl)planEl.textContent="Plan "+(plan.charAt(0).toUpperCase()+plan.slice(1));
    }).catch(function(err){console.log("rDash error:",err);});
  });
}
