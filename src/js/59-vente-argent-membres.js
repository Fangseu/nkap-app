// ================================================================
// Vente Argent : demandes depuis l'espace membre, caisse visible des membres,
// frais de garantie (depuis le 19/12/2026, sql/2026-12-19_vente_argent_membres.sql)
// Règle de l'association : CA.regle_va = {type,taux,duree_max,frais_pct,demandes_membres}
// Accorder une vente (demande ou saisie du trésorier) = RPC va_octroyer_pret (une transaction :
// contrôle du disponible, prêt, intérêts au fonds, frais dans la caisse « Frais Vente Argent »).
// Les membres ne voient que des totaux de la caisse, jamais qui a emprunté combien.
// ================================================================
var VA_FORMULES={precompte:"Intérêt précompté",annuel:"Taux annuel",mensuel:"Taux mensuel",fixe:"Montant fixe"};

// Même calcul que la base (va_calcul) et que calcInt
function vaCalcul(cap,type,taux,dur){
  cap=+cap||0;taux=+taux||0;dur=Math.max(1,+dur||1);
  var i=type==="annuel"||type==="precompte"?cap*taux/100*dur/12:type==="mensuel"?cap*taux/100*dur:taux;
  i=Math.round(i*100)/100;
  var pre=type==="precompte";
  return {interets:i,net:pre?Math.round((cap-i)*100)/100:cap,aRendre:pre?cap:Math.round((cap+i)*100)/100,
    mensualite:pre?Math.round(cap/dur*100)/100:Math.round((cap+i)/dur*100)/100};
}
function vaFrais(interets,regle){
  var p=Math.min(100,Math.max(0,+((regle||{}).frais_pct)||0));
  var f=Math.round(interets*p)/100;
  return {pct:p,frais:f,fonds:Math.round((interets-f)*100)/100};
}
function vaRegleOk(r){return !!(r&&VA_FORMULES[r.type]&&r.taux!==null&&r.taux!==undefined&&r.taux!==""&&+r.taux>=0);}
function _vaLibTaux(r,sym){return r.type==="fixe"?fmt(+r.taux)+" "+sym+" d'intérêts":(+r.taux)+" % "+(r.type==="mensuel"?"par mois":"par an");}

// ── Configuration (onglet Règles d'argent)
function chargerConfVA(r){
  if(!E("conf-va-type"))return;
  r=r||{};
  E("conf-va-type").value=VA_FORMULES[r.type]?r.type:"";
  E("conf-va-taux").value=r.taux!=null?r.taux:"";
  E("conf-va-duree-max").value=r.duree_max||12;
  E("conf-va-frais").value=r.frais_pct!=null?r.frais_pct:0;
  E("conf-va-demandes").checked=!!r.demandes_membres;
  var vd=E("conf-va-vis-detail"),vs=E("conf-va-vis-soldes");
  if(vd&&vs){vd.checked=!!r.detail_nominatif;vs.checked=!r.detail_nominatif;}
  majConfVA();
}
// undefined = pas de formulaire ; false = invalide ; null = pas de règle ; sinon l'objet
function lireConfVA(){
  if(!E("conf-va-type"))return undefined;
  var type=E("conf-va-type").value;
  var dem=E("conf-va-demandes").checked;
  var det=!!(E("conf-va-vis-detail")&&E("conf-va-vis-detail").checked);
  if(!type){if(dem)return false;return det?{detail_nominatif:true}:null;}
  var taux=E("conf-va-taux").value,dmax=+E("conf-va-duree-max").value,frais=+(E("conf-va-frais").value||0);
  if(taux===""||+taux<0||!(dmax>=1&&dmax<=120)||frais<0||frais>100)return false;
  return {type:type,taux:+taux,duree_max:Math.round(dmax),frais_pct:frais,demandes_membres:dem,detail_nominatif:det};
}
function majConfVA(){
  if(!E("conf-va-type"))return;
  var type=E("conf-va-type").value,sym=getSym();
  var lb=E("conf-va-taux-label");
  if(lb)lb.textContent=type==="fixe"?"Montant des intérêts ("+sym+")":type==="mensuel"?"Taux mensuel (%)":"Taux annuel (%)";
  ["conf-va-taux","conf-va-duree-max","conf-va-frais"].forEach(function(id){var x=E(id);if(x)x.disabled=!type;});
  var ex=E("conf-va-exemple");if(!ex)return;
  var r=lireConfVA();
  if(r&&!r.type){ex.innerHTML="Sans conditions fixées, le trésorier choisit la formule à chaque vente et les membres ne peuvent pas faire de demande. Les membres verront le détail nominatif de la caisse.";return;}
  if(r===null){ex.innerHTML="Sans conditions fixées, le trésorier choisit la formule à chaque vente et les membres ne peuvent pas faire de demande.";return;}
  if(r===false){ex.innerHTML='<span style="color:var(--red)">'+(E("conf-va-demandes").checked&&!type?"Choisissez une formule pour ouvrir les demandes aux membres.":"Vérifiez le taux, la durée (1 à 120 mois) et les frais (0 à 100 %).")+'</span>';return;}
  var d=Math.min(6,r.duree_max),c=vaCalcul(1000,r.type,r.taux,d),f=vaFrais(c.interets,r);
  ex.innerHTML="Exemple : 1 000 "+sym+" sur "+d+" mois → intérêts <b>"+fmt(c.interets)+" "+sym+"</b>"+
    (f.frais>0?" (dont <b>"+fmt(f.frais)+" "+sym+"</b> de frais de garantie pour l'association, "+fmt(f.fonds)+" "+sym+" pour les déposants)":"")+
    ". Le membre reçoit <b>"+fmt(c.net)+" "+sym+"</b> et rend <b>"+fmt(c.aRendre)+" "+sym+"</b>.";
}

// ── Espace membre : onglet Vente Argent (réorganisé le 19/12/2026) ─────────────────
// 1. En-tête : mon épargne + ce que je dois · 2. À faire (sommes à confirmer)
// 3. Quatre actions (Déposer · Retirer · Emprunter · Rembourser) : un seul formulaire ouvert à la fois
// 4. Mes ventes en cours · 5. Mon activité (toutes les demandes et opérations, par date)
// 6. Caisse de l'association : totaux (RPC va_caisse_totaux) ; détail nominatif seulement si
//    l'association l'a choisi (regle_va.detail_nominatif). Sans ce choix, la base ne renvoie
//    au membre que SES lignes de va_depots / va_retraits / va_prets (sql/2026-12-21_va_transparence.sql).
var VA_VIOLET="#9b72e8";
function _vaBadge(lib,coul){return '<span style="display:inline-block;font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:20px;background:var(--bg3);background:color-mix(in srgb,'+coul+' 14%,transparent);color:'+coul+';white-space:nowrap">'+lib+'</span>';}
function _vaTitre(t,extra){return '<div style="display:flex;justify-content:space-between;align-items:center;margin:22px 0 10px"><div style="font-size:12px;font-weight:800;color:var(--text2);text-transform:uppercase;letter-spacing:.6px">'+t+'</div>'+(extra||'')+'</div>';}
var _VA_ST='width:100%;padding:9px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);font-size:13.5px;margin-top:3px;box-sizing:border-box';
function _vaChamp(lib,html,large){return '<div'+(large?' style="grid-column:1/-1"':'')+'><label style="font-size:11px;color:var(--text3);font-weight:600">'+lib+'</label>'+html+'</div>';}

function chargeVAZoneMembre(mid,aid,sym){
  var zone=E("mb-va-zone");if(!zone)return;
  window._vaZoneCtx={mid:mid,aid:aid,sym:sym};
  if(!zone.innerHTML)zone.innerHTML='<div style="text-align:center;padding:16px;color:var(--text3);font-size:13px">Chargement Vente Argent…</div>';
  var regleP=(typeof CA!=="undefined"&&CA&&CA.id===aid&&("regle_va" in CA))?Promise.resolve(CA.regle_va):
    sb.from("associations").select("regle_va").eq("id",aid).maybeSingle().then(function(r){return r&&r.data?r.data.regle_va:null;});
  var L=function(r){return r&&!r.error&&r.data?r.data:[];};
  Promise.all([
    sb.from("va_depots").select("membre_id,montant,date_depot,mois").eq("association_id",aid),                       //0
    sb.from("va_retraits").select("id,membre_id,montant,date_retrait,confirme_par_beneficiaire").eq("association_id",aid), //1
    sb.from("va_prets").select("id,capital,statut,emprunteur_id,interets,net_recu,mensualite,duree_mois,date_octroi,date_echeance,date_remboursement,type_taux,precompte,confirme_par_beneficiaire,date_confirmation").eq("association_id",aid), //2
    sb.rpc("va_caisse_totaux",{p_aid:aid}),                                                                            //3 totaux, sans nom
    sb.from("va_demandes_depot").select("*").eq("association_id",aid).eq("membre_id",mid),                             //4
    sb.from("va_demandes_retrait").select("*").eq("association_id",aid).eq("membre_id",mid),                           //5
    sb.from("va_interets_membres").select("*").eq("association_id",aid).eq("membre_id",mid),                           //6
    sb.from("va_demandes_pret").select("*").eq("association_id",aid).eq("membre_id",mid),                              //7
    sb.from("declarations_paiement").select("id,va_pret_id,statut,date_paiement,montant,created_at").eq("association_id",aid).eq("membre_id",mid).eq("type","va_remboursement"), //8
    regleP,                                                                                                            //9
    sb.from("membres").select("id,nom,prenom").eq("association_id",aid)                                                //10 (détail nominatif)
  ]).then(function(rs){
    var som=function(l,k){return Math.round((l||[]).reduce(function(s,x){return s+(+x[k]||0);},0)*100)/100;};
    var deps=L(rs[0]),rets=L(rs[1]),prets=L(rs[2]),tot=(rs[3]&&!rs[3].error&&rs[3].data)||null;
    var dDep=L(rs[4]),dRet=L(rs[5]),intMb=L(rs[6]),dVente=L(rs[7]),dRemb=L(rs[8]),regle=rs[9]||null;
    var mien=function(l,k){return l.filter(function(x){return x[k]===mid;});};
    // Ma situation
    var monDep=som(mien(deps,"membre_id"),"montant"),monRet=som(mien(rets,"membre_id"),"montant");
    var monSolde=Math.round((monDep-monRet)*100)/100,mesInt=som(intMb,"montant_interets");
    var mesPrets=mien(prets,"emprunteur_id"),mesEnCours=mesPrets.filter(function(p){return p.statut==="en cours";});
    var jeDois=Math.round(mesEnCours.reduce(function(s,p){return s+vaMontantDu(p);},0)*100)/100;
    var prochaine=mesEnCours.map(function(p){return p.date_echeance;}).filter(Boolean).sort()[0];
    // Caisse : totaux calculés par le serveur (le membre ne lit pas forcément toutes les lignes)
    var enCoursAll=prets.filter(function(p){return p.statut==="en cours";});
    var epargne,encours,dispo,intCycle;
    if(tot){epargne=+tot.epargne||0;encours=+tot.encours||0;dispo=+tot.dispo||0;intCycle=+tot.interets_cycle||0;}
    else{epargne=Math.round((som(deps,"montant")-som(rets,"montant"))*100)/100;encours=som(enCoursAll,"capital");dispo=Math.round((epargne-encours)*100)/100;intCycle=0;}
    var detail=!!(regle&&regle.detail_nominatif)&&(!tot||tot.detail!==false);
    var noms={};L(rs[10]).forEach(function(m){noms[m.id]=((m.prenom||"")+" "+(m.nom||"")).trim();});
    // Remboursements déclarés en attente, par vente
    var rembAtt={};dRemb.forEach(function(d){if(d.statut==="en_attente"&&d.va_pret_id)rembAtt[d.va_pret_id]=d;});
    var aRembourser=mesEnCours.filter(function(p){return !rembAtt[p.id];});
    var venteAtt=dVente.some(function(d){return d.statut==="en_attente";});
    var ouvert=!!(regle&&regle.demandes_membres&&vaRegleOk(regle));
    // Sommes à confirmer
    var aConf=mesPrets.filter(function(p){return p.confirme_par_beneficiaire===false;}).map(function(p){return {t:"va_prets",id:p.id,m:(p.net_recu!=null?p.net_recu:p.capital),d:p.date_octroi,lib:"Vente d'argent remise"};})
      .concat(mien(rets,"membre_id").filter(function(r){return r.confirme_par_beneficiaire===false;}).map(function(r){return {t:"va_retraits",id:r.id,m:r.montant,d:r.date_retrait,lib:"Retrait de votre épargne"};}));
    window._vaEtat={mid:mid,aid:aid,sym:sym,solde:monSolde,dispo:dispo,regle:regle,ouvert:ouvert,venteAtt:venteAtt,aRembourser:aRembourser};

    var h='';
    // 1. En-tête
    h+='<div style="background:linear-gradient(135deg,'+VA_VIOLET+',#6d4bc4);color:#fff;border-radius:16px;padding:18px 18px 16px;box-shadow:0 6px 18px rgba(109,75,196,.25)">'+
      '<div style="display:flex;justify-content:space-between;align-items:center"><div style="font-size:13px;font-weight:700;opacity:.92">💰 Vente Argent</div>'+
      '<div style="font-size:10.5px;opacity:.8">Mise reconduite chaque cycle</div></div>'+
      '<div style="font-size:11.5px;opacity:.85;margin-top:12px">Mon épargne</div>'+
      '<div style="font-size:30px;font-weight:800;line-height:1.15;letter-spacing:-.5px">'+fmt(monSolde)+' '+sym+'</div>'+
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px">'+
        '<div style="background:rgba(255,255,255,.15);border-radius:10px;padding:8px 10px"><div style="font-size:10.5px;opacity:.85">Intérêts gagnés</div><div style="font-size:15px;font-weight:800">+ '+fmt(mesInt)+' '+sym+'</div></div>'+
        '<div style="background:rgba(255,255,255,.15);border-radius:10px;padding:8px 10px"><div style="font-size:10.5px;opacity:.85">Je dois</div><div style="font-size:15px;font-weight:800">'+fmt(jeDois)+' '+sym+'</div>'+
          (prochaine?'<div style="font-size:10px;opacity:.85">échéance '+fdD(prochaine)+'</div>':'')+'</div>'+
      '</div></div>';

    // 2. À faire
    if(aConf.length){
      h+='<div style="border:2px solid rgba(244,100,95,.45);border-radius:14px;padding:12px 14px;margin-top:14px;background:rgba(244,100,95,.04)">'+
        '<div style="font-size:13px;font-weight:800;color:var(--red);margin-bottom:3px">✍️ À confirmer ('+aConf.length+')</div>'+
        '<div style="font-size:11.5px;color:var(--text2);margin-bottom:10px">Le trésorier a enregistré vous avoir remis ces montants. Confirmez seulement si vous les avez bien reçus ; sinon, signalez-le au bureau.</div>'+
        aConf.map(function(x){
          return '<div style="display:flex;align-items:center;gap:10px;padding:9px 10px;background:var(--bg3);border-radius:10px;margin-bottom:6px">'+
            '<div style="flex:1"><div style="font-size:15px;font-weight:800">'+fmt(x.m)+' '+sym+'</div><div style="font-size:11px;color:var(--text3)">'+x.lib+' · '+fdD(x.d)+'</div></div>'+
            '<button type="button" onclick="vaConfirmerReception(\''+x.t+'\',\''+escJs(x.id)+'\',\''+escJs(fmt(x.m)+' '+sym)+'\')" style="background:var(--green);color:#fff;border:none;border-radius:9px;padding:9px 12px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap">✅ J\'ai reçu</button></div>';
        }).join("")+'</div>';
    }

    // 3. Actions
    var ACT=function(id,ico,lib,sous,coul,actif){
      return '<button type="button" class="va-act" data-va-act="'+id+'" onclick="vaOuvrirAction(\''+id+'\')" style="text-align:left;border:1.5px solid var(--border);background:var(--bg2);border-radius:14px;padding:12px;cursor:pointer;'+(actif?'':'opacity:.55;')+'display:flex;flex-direction:column;gap:2px;min-height:74px">'+
        '<span style="font-size:20px;line-height:1">'+ico+'</span><span style="font-size:13.5px;font-weight:800;color:'+coul+';margin-top:4px">'+lib+'</span><span style="font-size:10.5px;color:var(--text3)">'+sous+'</span></button>';
    };
    h+=_vaTitre("Que voulez-vous faire ?")+
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'+
      ACT("depot","➕","Déposer","Ajouter à mon épargne",VA_VIOLET,true)+
      ACT("retrait","➖","Retirer","Récupérer mon épargne","var(--red)",monSolde>0)+
      ACT("vente","💸","Emprunter",ouvert?(venteAtt?"Demande en attente":"Demander une vente d'argent"):"Non ouvert aux membres","var(--orange)",ouvert&&!venteAtt&&dispo>0)+
      ACT("rembourser","💳","Rembourser",aRembourser.length?"Déclarer mon remboursement":mesEnCours.length?"Déjà déclaré":"Aucune vente à rembourser","var(--green)",aRembourser.length>0)+
      '</div><div id="mb-va-panel"></div>';

    // 4. Mes ventes en cours
    if(mesEnCours.length){
      h+=_vaTitre("💸 Mes ventes en cours");
      var auj=td();
      mesEnCours.sort(function(a,b){return (a.date_echeance||"").localeCompare(b.date_echeance||"");}).forEach(function(p){
        var du=vaMontantDu(p),t0=Date.parse(p.date_octroi),t1=Date.parse(p.date_echeance),tn=Date.parse(auj);
        var pct=(t1>t0)?Math.max(0,Math.min(100,Math.round((tn-t0)/(t1-t0)*100))):0;
        var retard=p.date_echeance&&p.date_echeance<auj;
        var jours=p.date_echeance?Math.round((t1-tn)/86400000):null;
        var etat=rembAtt[p.id]?_vaBadge("⏳ Remboursement déclaré","var(--orange)"):retard?_vaBadge("⚠️ Échéance dépassée","var(--red)"):_vaBadge(jours!=null?(jours<=30?"Échéance dans "+jours+" j":"En cours"):"En cours",jours!=null&&jours<=30?"var(--orange)":VA_VIOLET);
        var recu=p.confirme_par_beneficiaire===true?_vaBadge("✍️ Reçu confirmé","var(--green)"):p.confirme_par_beneficiaire===false?_vaBadge("✍️ À confirmer","var(--red)"):"";
        h+='<div style="border:1.5px solid var(--border);border-radius:14px;padding:13px 14px;margin-bottom:8px;background:var(--bg2)">'+
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">'+
            '<div><div style="font-size:11px;color:var(--text3)">À rendre</div><div style="font-size:20px;font-weight:800">'+fmt(du)+' '+sym+'</div></div>'+
            '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">'+etat+recu+'</div></div>'+
          '<div style="height:6px;background:var(--bg3);border-radius:4px;margin:10px 0 4px;overflow:hidden"><div style="height:100%;width:'+pct+'%;background:'+(retard?'var(--red)':VA_VIOLET)+';border-radius:4px"></div></div>'+
          '<div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--text3)"><span>Reçue le '+fdD(p.date_octroi)+'</span><span>Échéance '+fdD(p.date_echeance)+'</span></div>'+
          '<div style="font-size:12px;color:var(--text2);margin-top:8px">Reçu '+fmt(p.net_recu!=null?p.net_recu:p.capital)+' '+sym+' · intérêts '+fmt(p.interets)+' '+sym+(p.mensualite?' · '+fmt(p.mensualite)+' '+sym+'/mois conseillé':'')+'</div>'+
          (rembAtt[p.id]?'<div style="font-size:11.5px;color:var(--orange);margin-top:6px">Déclaré le '+fdD(rembAtt[p.id].date_paiement)+' : le trésorier doit le valider.</div>':
            '<button type="button" onclick="vaOuvrirAction(\'rembourser\',\''+escJs(p.id)+'\')" style="margin-top:10px;width:100%;background:var(--green);color:#fff;border:none;border-radius:9px;padding:9px;font-size:12.5px;font-weight:700;cursor:pointer">💳 Déclarer mon remboursement</button>')+
          '</div>';
      });
    }

    // 5. Mon activité
    var act=[];
    var STD={en_attente:["⏳ En attente","var(--orange)"],confirme:["✅ Fait","var(--green)"],rejete:["❌ Refusé","var(--red)"],accepte:["✅ Accordée","var(--green)"],refuse:["❌ Refusée","var(--red)"],annule:["Annulée","var(--text3)"],validee:["✅ Validé","var(--green)"],refusee:["❌ Refusé","var(--red)"]};
    var dat=function(x){return String(x||"").slice(0,10);};
    dDep.forEach(function(d){act.push({d:dat(d.created_at)||d.date_depot,ico:"➕",lib:"Dépôt"+(d.mois?" · "+esc(d.mois):""),m:"+ "+fmt(d.montant),coul:VA_VIOLET,st:STD[d.statut],sub:d.note?esc(d.note):""});});
    dRet.forEach(function(d){act.push({d:dat(d.created_at)||d.date_retrait,ico:"➖",lib:"Retrait",m:"− "+fmt(d.montant),coul:"var(--red)",st:STD[d.statut],sub:d.note?esc(d.note):""});});
    dVente.forEach(function(d){act.push({d:dat(d.created_at),ico:"📨",lib:"Demande de vente · "+d.duree_mois+" mois",m:fmt(d.montant),coul:"var(--orange)",st:STD[d.statut],
      sub:(d.motif?esc(d.motif):"")+(d.statut==="refuse"&&d.reponse?(d.motif?" · ":"")+'<span style="color:var(--red)">'+esc(d.reponse)+'</span>':""),
      btn:d.statut==="en_attente"?'<button type="button" onclick="vaAnnulerDemande(\''+escJs(d.id)+'\')" style="background:none;border:1px solid var(--border);border-radius:6px;padding:2px 8px;font-size:10.5px;cursor:pointer;margin-top:4px">Annuler</button>':""});});
    dRemb.forEach(function(d){act.push({d:d.date_paiement||dat(d.created_at),ico:"💳",lib:"Remboursement déclaré",m:fmt(d.montant),coul:"var(--green)",st:STD[d.statut]||["",""],sub:""});});
    mesPrets.filter(function(p){return p.statut==="rembourse";}).forEach(function(p){act.push({d:p.date_remboursement||p.date_echeance,ico:"✔️",lib:"Vente soldée",m:fmt(vaMontantDu(p)),coul:"var(--green)",st:["Remboursée","var(--green)"],sub:"Reçue le "+fdD(p.date_octroi)});});
    intMb.forEach(function(f){act.push({d:f.date_distribution,ico:"📈",lib:"Intérêts du cycle "+esc(String(f.annee||"")),m:"+ "+fmt(f.montant_interets),coul:"var(--green)",st:null,sub:f.pct_points!=null?f.pct_points+" % des points":""});});
    act.sort(function(a,b){return String(b.d||"").localeCompare(String(a.d||""));});
    if(act.length){
      h+=_vaTitre("🕘 Mon activité",act.length>6?'<button type="button" id="mb-va-act-tout" onclick="vaToutActivite()" style="background:none;border:none;color:var(--accent-ink);font-size:12px;font-weight:700;cursor:pointer">Tout afficher ('+act.length+')</button>':"");
      h+='<div style="border:1.5px solid var(--border);border-radius:14px;overflow:hidden;background:var(--bg2)">'+act.map(function(a,i){
        return '<div class="va-act-ligne" style="display:'+(i<6?"flex":"none")+';gap:10px;align-items:center;padding:10px 12px;'+(i?'border-top:1px solid var(--border)':'')+'">'+
          '<div style="width:32px;height:32px;border-radius:50%;background:var(--bg3);display:flex;align-items:center;justify-content:center;font-size:15px;flex-shrink:0">'+a.ico+'</div>'+
          '<div style="flex:1;min-width:0"><div style="font-size:12.5px;font-weight:700">'+a.lib+'</div><div style="font-size:10.5px;color:var(--text3)">'+fdD(a.d)+(a.sub?' · '+a.sub:'')+'</div>'+(a.btn||'')+'</div>'+
          '<div style="text-align:right;flex-shrink:0"><div style="font-size:13px;font-weight:800;color:'+a.coul+'">'+a.m+' '+sym+'</div>'+(a.st&&a.st[0]?'<div style="margin-top:3px">'+_vaBadge(a.st[0],a.st[1])+'</div>':'')+'</div></div>';
      }).join("")+'</div>';
    }

    // 6. Caisse de l'association
    var BOX=function(lib,val,coul){return '<div style="background:var(--bg3);border-radius:10px;padding:9px 10px"><div style="font-size:10px;color:var(--text3);text-transform:uppercase;letter-spacing:.3px">'+lib+'</div><div style="font-size:14px;font-weight:800;color:'+coul+';margin-top:2px">'+val+'</div></div>';};
    h+=_vaTitre("🏦 Caisse de l'association")+
      '<div style="border:1.5px solid var(--border);border-radius:14px;padding:12px;background:var(--bg2)">'+
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'+
      BOX("Épargne des membres",fmt(epargne)+" "+sym,VA_VIOLET)+BOX("Ventes en cours",fmt(encours)+" "+sym,"var(--orange)")+
      BOX("Disponible",fmt(dispo)+" "+sym,dispo>=0?"var(--green)":"var(--red)")+BOX("Intérêts du cycle",fmt(intCycle)+" "+sym,"var(--blue)")+
      '</div><div style="font-size:11px;color:var(--text3);margin-top:8px">Totaux de l\'association. Les intérêts du cycle sont partagés entre les déposants à la clôture.</div>'+
      (ouvert?'<div style="font-size:11px;color:var(--text2);margin-top:6px">Conditions des ventes : <strong>'+esc(VA_FORMULES[regle.type])+'</strong>, '+esc(_vaLibTaux(regle,sym))+', jusqu\'à '+(+regle.duree_max||12)+' mois.</div>':'')+
      '</div>';
    if(detail)h+=vaDetailCaisseHTML(deps,rets,enCoursAll,noms,sym);

    // Après un envoi ou une confirmation, on recharge : le formulaire se referme et la demande apparaît dans « Mon activité »
    window._vaActionOuverte=null;
    zone.innerHTML=h;
  }).catch(function(e){
    console.warn("[VA membre]",e);
    zone.innerHTML='<div class="alert alert-warning" style="font-size:12px">Module Vente Argent non disponible.</div>';
  });
}

// Détail nominatif de la caisse (seulement si l'association l'a choisi)
function vaDetailCaisseHTML(deps,rets,enCours,noms,sym){
  var r2=function(x){return Math.round(x*100)/100;},nm=function(id){return esc(noms[id]||"Membre");};
  var parM={};
  deps.forEach(function(d){var o=parM[d.membre_id]=parM[d.membre_id]||{dep:0,ret:0};o.dep+=+d.montant||0;});
  rets.forEach(function(d){var o=parM[d.membre_id]=parM[d.membre_id]||{dep:0,ret:0};o.ret+=+d.montant||0;});
  var lignes=Object.keys(parM).map(function(id){var o=parM[id];return {id:id,dep:r2(o.dep),ret:r2(o.ret),sol:r2(o.dep-o.ret)};})
    .sort(function(a,b){return b.sol-a.sol||String(noms[a.id]||"").localeCompare(String(noms[b.id]||""));});
  var auj=td(),TH='style="text-align:right;padding:6px 8px;font-size:10.5px;color:var(--text3);font-weight:700;white-space:nowrap"';
  var TD='style="text-align:right;padding:7px 8px;font-size:12px;white-space:nowrap"';
  var h=_vaTitre("👥 Détail de la caisse")+
    '<div style="font-size:11.5px;color:var(--text2);margin:-4px 0 10px">Votre association a choisi la transparence : l\'association se porte garante des ventes, chaque membre peut donc voir qui a déposé et qui a emprunté.</div>';
  h+='<div style="border:1.5px solid var(--border);border-radius:14px;background:var(--bg2);overflow:hidden;margin-bottom:10px">'+
    '<div style="padding:10px 12px 4px;font-size:12.5px;font-weight:800;color:'+VA_VIOLET+'">💰 Épargne par membre</div>';
  if(!lignes.length)h+='<div style="padding:8px 12px 12px;font-size:12px;color:var(--text3)">Aucun dépôt pour le moment.</div>';
  else h+='<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th style="text-align:left;padding:6px 8px 6px 12px;font-size:10.5px;color:var(--text3);font-weight:700">Membre</th><th '+TH+'>Déposé</th><th '+TH+'>Retiré</th><th '+TH+'>Épargne</th></tr></thead><tbody>'+
    lignes.map(function(l){return '<tr style="border-top:1px solid var(--border)"><td style="padding:7px 8px 7px 12px;font-size:12px;font-weight:600">'+nm(l.id)+'</td><td '+TD+'>'+fmt(l.dep)+'</td><td '+TD+'>'+(l.ret?fmt(l.ret):'—')+'</td><td '+TD.replace('font-size:12px','font-size:12px;font-weight:800')+'>'+fmt(l.sol)+' '+sym+'</td></tr>';}).join("")+
    '</tbody></table></div>';
  h+='</div>';
  var ps=enCours.slice().sort(function(a,b){return String(a.date_echeance||"").localeCompare(String(b.date_echeance||""));});
  h+='<div style="border:1.5px solid var(--border);border-radius:14px;background:var(--bg2);overflow:hidden">'+
    '<div style="padding:10px 12px 4px;font-size:12.5px;font-weight:800;color:var(--orange)">💸 Ventes en cours</div>';
  if(!ps.length)h+='<div style="padding:8px 12px 12px;font-size:12px;color:var(--text3)">Aucune vente en cours.</div>';
  else h+=ps.map(function(p){
    var retard=p.date_echeance&&p.date_echeance<auj;
    return '<div style="display:flex;gap:10px;align-items:center;padding:9px 12px;border-top:1px solid var(--border)">'+
      '<div style="flex:1;min-width:0"><div style="font-size:12.5px;font-weight:700">'+nm(p.emprunteur_id)+'</div>'+
      '<div style="font-size:10.5px;color:var(--text3)">Reçue le '+fdD(p.date_octroi)+' · échéance '+fdD(p.date_echeance)+'</div></div>'+
      '<div style="text-align:right;flex-shrink:0"><div style="font-size:13px;font-weight:800">'+fmt(vaMontantDu(p))+' '+sym+'</div>'+
      '<div style="font-size:10.5px;color:var(--text3)">vendu '+fmt(p.capital)+' '+sym+'</div>'+
      '<div style="margin-top:3px">'+(retard?_vaBadge("⚠️ En retard","var(--red)"):_vaBadge("En cours",VA_VIOLET))+'</div></div></div>';
  }).join("");
  return h+'</div>';
}

function vaToutActivite(){
  document.querySelectorAll(".va-act-ligne").forEach(function(x){x.style.display="flex";});
  var b=E("mb-va-act-tout");if(b)b.remove();
}

// Ouvre le formulaire d'une action sous les boutons (un seul à la fois ; recliquer referme)
function vaOuvrirAction(id,pretId){
  var p=E("mb-va-panel"),s=window._vaEtat;if(!p||!s)return;
  var deja=window._vaActionOuverte&&window._vaActionOuverte.id===id&&(window._vaActionOuverte.pret||null)===(pretId||null);
  document.querySelectorAll(".va-act").forEach(function(b){b.style.borderColor="var(--border)";b.style.boxShadow="none";});
  if(deja){window._vaActionOuverte=null;p.innerHTML="";return;}
  window._vaActionOuverte={id:id,pret:pretId||null};
  var btn=document.querySelector('.va-act[data-va-act="'+id+'"]');
  if(btn){btn.style.borderColor=VA_VIOLET;btn.style.boxShadow="0 0 0 3px rgba(155,114,232,.15)";}
  var sym=s.sym,h="",INFO=function(t){return '<div style="font-size:12.5px;color:var(--text2);padding:12px;background:var(--bg3);border-radius:10px">'+t+'</div>';};
  var BTN=function(idb,lib,coul){return '<button type="button" id="'+idb+'" style="margin-top:10px;width:100%;background:'+coul+';color:#fff;border:none;border-radius:10px;padding:11px;font-size:13.5px;font-weight:800;cursor:pointer">'+lib+'</button>';};
  if(id==="depot"){
    h='<div style="font-size:12px;color:var(--text2);margin-bottom:8px">Faites votre versement (virement, Mobile Money…), puis déclarez-le : le trésorier le confirmera.</div>'+
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'+
      _vaChamp("Montant *",'<input type="number" id="mb-va-mt" min="1" step="0.01" placeholder="500" style="'+_VA_ST+'">')+
      _vaChamp("Mois *",'<input type="month" id="mb-va-mois" value="'+new Date().toISOString().slice(0,7)+'" style="'+_VA_ST+'">')+
      _vaChamp("Date du versement *",'<input type="date" id="mb-va-date" value="'+td()+'" style="'+_VA_ST+'">')+
      _vaChamp("Note",'<input type="text" id="mb-va-note" placeholder="Mobile Money, virement…" style="'+_VA_ST+'">')+
      '</div><div id="mb-va-msg" style="margin-top:8px"></div>'+BTN("mb-va-btn","➕ Envoyer ma demande de dépôt",VA_VIOLET);
  }else if(id==="retrait"){
    if(s.solde<=0)h=INFO("Vous n'avez pas d'épargne à retirer pour le moment. Votre mise est reconduite automatiquement au prochain cycle tant que vous ne retirez pas.");
    else h='<div style="font-size:12px;color:var(--text2);margin-bottom:8px">Vous pouvez retirer jusqu\'à <strong style="color:'+VA_VIOLET+'">'+fmt(s.solde)+' '+sym+'</strong>. Sans retrait, votre mise est reconduite au prochain cycle.</div>'+
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'+
      _vaChamp("Montant à retirer *",'<input type="number" id="mb-va-ret-mt" min="1" max="'+s.solde+'" step="0.01" placeholder="'+s.solde+'" style="'+_VA_ST+'">')+
      _vaChamp("Date souhaitée *",'<input type="date" id="mb-va-ret-date" value="'+td()+'" style="'+_VA_ST+'">')+
      _vaChamp("Motif",'<input type="text" id="mb-va-ret-note" placeholder="Ex : besoin urgent, fin de cycle…" style="'+_VA_ST+'">',true)+
      '</div><div id="mb-va-ret-msg" style="margin-top:8px"></div>'+BTN("mb-va-ret-btn","➖ Envoyer ma demande de retrait","var(--red)");
  }else if(id==="vente"){
    var r=s.regle;
    if(!s.ouvert)h=INFO("Les demandes de vente d'argent depuis l'espace membre ne sont pas ouvertes dans votre association. Adressez-vous au trésorier.");
    else if(s.venteAtt)h=INFO("Vous avez déjà une demande en attente (voir « Mon activité »). Le trésorier va y répondre ; vous pouvez l'annuler pour en faire une autre.");
    else if(s.dispo<=0)h=INFO("La caisse n'a pas de disponible pour le moment.");
    else{
      var dmax=+r.duree_max||12,opts="";
      for(var m=1;m<=dmax;m++)opts+='<option value="'+m+'"'+(m===Math.min(6,dmax)?' selected':'')+'>'+m+' mois</option>';
      h='<div style="font-size:12px;color:var(--text2);margin-bottom:8px">Conditions : <strong>'+esc(VA_FORMULES[r.type])+'</strong>, '+esc(_vaLibTaux(r,sym))+', jusqu\'à '+dmax+' mois. Disponible : <strong style="color:var(--green)">'+fmt(s.dispo)+' '+sym+'</strong>.</div>'+
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'+
        _vaChamp("Montant *",'<input type="number" id="mb-vap-mt" min="1" max="'+s.dispo+'" step="0.01" placeholder="1000" style="'+_VA_ST+'">')+
        _vaChamp("Durée *",'<select id="mb-vap-dur" style="'+_VA_ST+'">'+opts+'</select>')+
        _vaChamp("Motif",'<input type="text" id="mb-vap-motif" maxlength="300" placeholder="Ex : scolarité, commerce, santé…" style="'+_VA_ST+'">',true)+
        '</div><div id="mb-vap-simu" style="margin-top:8px"></div><div id="mb-vap-msg" style="margin-top:6px"></div>'+BTN("mb-vap-btn","📨 Envoyer la demande au trésorier","var(--orange)");
    }
  }else if(id==="rembourser"){
    var l=s.aRembourser;
    if(pretId)l=l.filter(function(p){return p.id===pretId;});
    if(!l.length)h=INFO(s.aRembourser.length?"Ce remboursement est déjà déclaré.":"Vous n'avez aucune vente d'argent à rembourser, ou votre remboursement est déjà déclaré et attend la validation du trésorier.");
    else h=l.map(function(p){
      var du=vaMontantDu(p);
      return '<div style="padding:10px;border-radius:10px;background:var(--bg3);margin-bottom:8px"><div style="font-size:13px"><strong>'+fmt(du)+' '+sym+'</strong> à rendre · échéance '+fdD(p.date_echeance)+'</div>'+
        '<div id="va-remb-'+esc(p.id)+'"></div></div>';
    }).join("");
  }
  p.innerHTML='<div style="margin-top:10px;border:1.5px solid '+VA_VIOLET+';border-radius:14px;padding:14px;background:var(--bg2)">'+
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><div style="font-size:14px;font-weight:800">'+
    ({depot:"➕ Déposer",retrait:"➖ Retirer",vente:"💸 Emprunter (vente d'argent)",rembourser:"💳 Rembourser ma vente"})[id]+'</div>'+
    '<button type="button" onclick="vaOuvrirAction(\''+id+'\''+(pretId?',\''+escJs(pretId)+'\'':'')+')" aria-label="Fermer" style="background:none;border:none;font-size:18px;color:var(--text3);cursor:pointer;line-height:1">✕</button></div>'+h+'</div>';
  // Branchements
  var mid=s.mid,aid=s.aid;
  var b1=E("mb-va-btn");if(b1)b1.onclick=function(){soumettreVADepot(mid,aid);};
  var b2=E("mb-va-ret-btn");if(b2)b2.onclick=function(){soumettreVARetrait(mid,aid,s.solde);};
  if(id==="vente"&&E("mb-vap-btn")){
    var r2=s.regle;
    var maj=function(){
      var x=E("mb-vap-simu");if(!x)return;
      var mt=+(E("mb-vap-mt")||{}).value||0,du=+(E("mb-vap-dur")||{}).value||1;
      if(!mt){x.innerHTML="";return;}
      var c=vaCalcul(mt,r2.type,r2.taux,du),f=vaFrais(c.interets,r2);
      x.innerHTML='<div style="background:rgba(155,114,232,.08);border:1px solid rgba(155,114,232,.25);border-radius:10px;padding:10px 12px;font-size:12.5px;line-height:1.6">'+
        'Vous recevez <strong>'+fmt(c.net)+' '+sym+'</strong> · vous rendez <strong>'+fmt(c.aRendre)+' '+sym+'</strong> ('+fmt(c.mensualite)+' '+sym+'/mois sur '+du+' mois)<br>'+
        'Intérêts : '+fmt(c.interets)+' '+sym+(f.frais>0?' — dont '+fmt(f.frais)+' '+sym+' de frais de garantie pour l\'association ('+f.pct+' %), le reste pour les déposants':' — pour les déposants')+
        (mt>s.dispo?'<br><span style="color:var(--red)">Montant supérieur au disponible ('+fmt(s.dispo)+' '+sym+').</span>':'')+'</div>';
    };
    ["mb-vap-mt","mb-vap-dur"].forEach(function(i){var x=E(i);if(x){x.oninput=maj;x.onchange=maj;}});
    E("mb-vap-btn").onclick=function(){vaEnvoyerDemande(mid,aid,s.dispo,r2);};
  }
  if(id==="rembourser")(pretId?s.aRembourser.filter(function(p){return p.id===pretId;}):s.aRembourser).forEach(function(p){vaFormRemboursement(p.id,vaMontantDu(p));});
  setTimeout(function(){try{p.scrollIntoView({behavior:"smooth",block:"nearest"});}catch(e){}},30);
}

function vaEnvoyerDemande(mid,aid,dispo,regle){
  var mt=+(E("mb-vap-mt")||{}).value||0,du=+(E("mb-vap-dur")||{}).value||0,motif=((E("mb-vap-motif")||{}).value||"").trim();
  var msg=E("mb-vap-msg"),show=function(t,ok){if(msg)msg.innerHTML='<div style="padding:8px 12px;border-radius:8px;font-size:13px;background:'+(ok?"rgba(26,158,122,.1)":"rgba(244,100,95,.1)")+';color:'+(ok?"var(--green)":"var(--red)")+'">'+t+'</div>';};
  if(!(mt>0)){show("Indiquez le montant.");return;}
  if(mt>dispo){show("Le montant dépasse le disponible de la caisse ("+fmt(dispo)+" "+getSym()+").");return;}
  if(!(du>=1&&du<=(+regle.duree_max||12))){show("Durée invalide.");return;}
  var b=E("mb-vap-btn");if(b){b.disabled=true;b.textContent="Envoi…";}
  sb.from("va_demandes_pret").insert({association_id:aid,membre_id:mid,montant:Math.round(mt*100)/100,duree_mois:du,motif:motif||null}).then(function(r){
    if(b){b.disabled=false;b.textContent="📨 Envoyer la demande au trésorier";}
    if(r.error){show(/row-level security/.test(r.error.message)?"Les demandes ne sont pas ouvertes dans votre association.":"Erreur : "+r.error.message);return;}
    show("✅ Demande envoyée ! Le trésorier est prévenu.",true);
    setTimeout(function(){chargeVAZoneMembre(mid,aid,getSym());},900);
  });
}
function vaAnnulerDemande(id){
  if(!confirm("Annuler cette demande de vente d'argent ?"))return;
  sb.from("va_demandes_pret").update({statut:"annule"}).eq("id",id).eq("statut","en_attente").select("id").then(function(r){
    if(r.error||!(r.data||[]).length){toastWarn("Impossible d'annuler : la demande a peut-être déjà été traitée.");}
    else toastOk("Demande annulée.");
    var c=window._vaZoneCtx;if(c)chargeVAZoneMembre(c.mid,c.aid,c.sym);
  });
}

// ── Bureau : demandes à traiter (page Prêts Vente Argent)
function rVADemandesPret(){
  var z=E("va-demandes-pret");if(!z||!CA)return;
  sb.from("va_demandes_pret").select("*").eq("association_id",CA.id).eq("statut","en_attente").order("created_at").then(function(r){
    var l=(r&&!r.error&&r.data)||[];
    if(!l.length){z.innerHTML="";return;}
    var regle=CA.regle_va,ok=vaRegleOk(regle),sym=getSym();
    var h='<div class="card" style="border:1.5px solid rgba(155,114,232,.45);margin-bottom:18px"><div class="card-title">📨 Demandes de vente d\'argent <span class="badge badge-yellow">'+l.length+'</span></div>';
    if(!ok)h+='<div class="alert alert-warning" style="font-size:13px;margin-bottom:10px">Fixez d\'abord les conditions dans Configuration → Règles d\'argent → « Vente Argent : conditions des ventes ».</div>';
    l.forEach(function(d){
      var cond="";
      if(ok){var c=vaCalcul(d.montant,regle.type,regle.taux,d.duree_mois),f=vaFrais(c.interets,regle);
        cond='Intérêts '+fmt(c.interets)+' '+sym+(f.frais>0?' (frais '+fmt(f.frais)+' '+sym+')':'')+' · remis '+fmt(c.net)+' '+sym+' · à rendre '+fmt(c.aRendre)+' '+sym;}
      h+='<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border)">'+
        '<div style="font-size:13px">'+mChip(d.membre_id)+' <strong>'+fmt(d.montant)+' '+sym+'</strong> sur '+d.duree_mois+' mois · '+fdD((d.created_at||"").slice(0,10))+
        (d.motif?'<div style="font-size:12px;color:var(--text2);margin-top:3px">Motif : '+esc(d.motif)+'</div>':'')+
        (cond?'<div style="font-size:12px;color:#9b72e8;margin-top:3px">'+cond+'</div>':'')+'</div>'+
        '<div style="display:flex;gap:6px">'+
        '<button type="button" class="btn btn-sm" style="background:var(--green);color:#fff" '+(ok?'':'disabled ')+'onclick="vaAccorderDemande(\''+escJs(d.id)+'\',this)">✅ Accorder</button>'+
        '<button type="button" class="btn btn-sm btn-danger" onclick="vaRefuserDemande(\''+escJs(d.id)+'\')">Refuser</button></div></div>';
    });
    z.innerHTML=h+'</div>';
  });
}
function vaAccorderDemande(id,btn){
  sb.from("va_demandes_pret").select("membre_id,montant,duree_mois").eq("id",id).maybeSingle().then(function(r0){
    var d=r0&&r0.data;if(!d)return;
    var regle=CA.regle_va,c=vaCalcul(d.montant,regle.type,regle.taux,d.duree_mois),f=vaFrais(c.interets,regle),sym=getSym();
    if(!confirm("Accorder "+fmt(d.montant)+" "+sym+" à "+mNm(d.membre_id)+" sur "+d.duree_mois+" mois ?\n\n"+
      "• Remis au membre : "+fmt(c.net)+" "+sym+"\n• À rendre : "+fmt(c.aRendre)+" "+sym+" ("+fmt(c.mensualite)+" "+sym+"/mois)\n"+
      "• Intérêts : "+fmt(c.interets)+" "+sym+(f.frais>0?" dont "+fmt(f.frais)+" "+sym+" de frais de garantie":"")+"\n\nPensez à remettre l'argent au membre."))return;
    if(btn)btn.disabled=true;
    sb.rpc("va_octroyer_pret",{p_assoc:CA.id,p_demande:id}).then(function(r){
      if(r.error){if(btn)btn.disabled=false;toastErr(r.error.message);return;}
      toastOk("✅ Vente accordée à "+mNm(d.membre_id)+(r.data&&+r.data.frais>0?" · frais "+fmt(r.data.frais)+" "+sym+" dans la caisse Frais Vente Argent":"")+".");
      rVADemandesPret();rVAPrets();
    });
  });
}
function vaRefuserDemande(id){
  var motif=prompt("Refuser cette demande ? Indiquez la raison (le membre la verra) :","");
  if(motif===null)return;
  sb.from("va_demandes_pret").update({statut:"refuse",reponse:(motif||"").trim().slice(0,300)||null,traite_le:new Date().toISOString()}).eq("id",id).eq("statut","en_attente").select("id").then(function(r){
    if(r.error){toastErr(r.error.message);return;}
    if(!(r.data||[]).length){toastWarn("Demande déjà traitée ou annulée.");}
    else toastOk("Demande refusée, le membre est prévenu.");
    rVADemandesPret();
  });
}

// ── Saisie d'une vente par le trésorier : même RPC (frais appliqués), conditions proposées par défaut
function addVAPret(){
  if(!CA)return;
  var benId=gV("va-p-benef"),cap=+(E("va-p-cap")||{}).value,taux=+(E("va-p-taux")||{}).value,dur=+(E("va-p-dur")||{}).value;
  var type=(E("va-p-type")||{}).value||"annuel",dt=(E("va-p-dt")||{}).value||td(),motif=gV("va-p-mo");
  if(!benId||!cap||!dur){alert("Tous les champs sont requis.");return;}
  sb.rpc("va_octroyer_pret",{p_assoc:CA.id,p_membre:benId,p_capital:cap,p_duree:dur,p_type:type,p_taux:taux,p_date:dt,p_motif:motif||null}).then(function(r){
    if(r.error){toastErr(r.error.message);return;}
    var sym=getSym();
    toastOk("Vente accordée"+(r.data&&+r.data.frais>0?" · frais de garantie "+fmt(r.data.frais)+" "+sym:"")+".");
    sH("va-p-preview","");G("vente-prets");
  });
}
(function(){
  // Aperçu : ajoute la part des frais de garantie
  if(typeof prvVAPret==="function"){
    var _p0=prvVAPret;
    prvVAPret=function(){
      _p0.apply(this,arguments);
      var r=CA&&CA.regle_va,pct=r?+r.frais_pct||0:0,z=E("va-p-preview");
      if(!pct||!z||!z.firstChild)return;
      var cap=+(E("va-p-cap")||{}).value||0,type=(E("va-p-type")||{}).value||"annuel";
      if(!cap)return;
      var c=vaCalcul(cap,type,+(E("va-p-taux")||{}).value||0,+(E("va-p-dur")||{}).value||1),f=vaFrais(c.interets,r),sym=getSym();
      z.firstChild.insertAdjacentHTML("beforeend",'<div style="margin-top:10px;font-size:12.5px;color:var(--text2)">Dont <b>'+fmt(f.frais)+' '+sym+'</b> de frais de garantie ('+f.pct+' %) → caisse « Frais Vente Argent » ; '+fmt(f.fonds)+' '+sym+' au fonds des déposants.</div>');
    };
  }
  // Pages : demandes en haut des prêts ; formulaire pré-rempli avec les conditions
  if(typeof rVAPrets==="function"){
    var _r0=rVAPrets;
    rVAPrets=function(){var x=_r0.apply(this,arguments);rVADemandesPret();return x;};
  }
  if(typeof G==="function"){
    var _g0=G;
    G=function(p){
      var x=_g0.apply(this,arguments);
      if(p==="vente-pret-new"&&CA&&vaRegleOk(CA.regle_va)){
        var r=CA.regle_va,t=E("va-p-type"),ta=E("va-p-taux"),du=E("va-p-dur");
        if(t)t.value=r.type;if(ta&&!ta.value)ta.value=r.taux;if(du&&r.duree_max&&+du.value>r.duree_max)du.value=r.duree_max;
        if(typeof prvVAPret==="function")prvVAPret();
      }
      return x;
    };
  }
})();

// ── Confirmation de réception par le membre (comme les gains de tontine) ─────────
// Seul le membre concerné peut confirmer (fonction SQL va_confirmer_reception) ; le bureau voit l'état.
function vaConfirmerReception(table,id,libMontant){
  if(!confirm("Confirmer avoir reçu "+libMontant+" ?\n\nConfirmez seulement si l'argent vous a bien été remis. Cette confirmation est enregistrée et visible par le bureau."))return;
  sb.rpc("va_confirmer_reception",{p_table:table,p_id:id}).then(function(r){
    if(r.error){toastErr("Erreur : "+r.error.message);return;}
    toastOk(r.data&&r.data.deja?"Déjà confirmé.":"✅ Réception confirmée, merci.");
    var c=window._vaZoneCtx;
    if(c&&typeof chargeVAZoneMembre==="function")chargeVAZoneMembre(c.mid,c.aid,c.sym);
  });
}

// Bureau : remises pas encore confirmées par les membres (page des ventes)
function rVAReceptions(){
  var z=E("va-receptions");if(!z||!CA)return;
  var sym=getDevSymbol();
  Promise.all([
    sb.from("va_prets").select("id,emprunteur_id,net_recu,capital,date_octroi").eq("association_id",CA.id).eq("confirme_par_beneficiaire",false),
    sb.from("va_retraits").select("id,membre_id,montant,date_retrait").eq("association_id",CA.id).eq("confirme_par_beneficiaire",false)
  ]).then(function(rs){
    if(rs[0].error||rs[1].error){z.innerHTML="";return;}
    var l=(rs[0].data||[]).map(function(p){return {mid:p.emprunteur_id,m:(p.net_recu!=null?p.net_recu:p.capital),d:p.date_octroi,lib:"Vente accordée"};})
      .concat((rs[1].data||[]).map(function(r){return {mid:r.membre_id,m:r.montant,d:r.date_retrait,lib:"Retrait"};}))
      .sort(function(a,b){return (a.d||"").localeCompare(b.d||"");});
    if(!l.length){z.innerHTML="";return;}
    var auj=td();
    z.innerHTML='<div class="card" style="margin-bottom:16px;border-color:rgba(245,158,11,.45)"><div class="card-title">✍️ Remises en attente de confirmation du membre ('+l.length+')</div>'+
      '<div style="font-size:12px;color:var(--text3);margin-bottom:10px">Le membre reçoit une notification chaque jour jusqu\'à ce qu\'il confirme depuis son espace. Une remise non confirmée depuis longtemps mérite une vérification.</div>'+
      l.map(function(x){
        var j=x.d?Math.max(0,Math.round((Date.parse(auj)-Date.parse(x.d))/86400000)):0;
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--border);font-size:12.5px"><span>'+mChip(x.mid)+' · '+x.lib+' du '+fdD(x.d)+'</span>'+
          '<span style="white-space:nowrap"><strong>'+fmt(x.m)+' '+sym+'</strong> <span style="color:'+(j>7?'var(--red)':'var(--orange)')+';font-size:11.5px">· '+(j?'depuis '+j+' j':'aujourd\'hui')+'</span></span></div>';
      }).join("")+'</div>';
  });
}
(function(){
  var _r0=typeof rVAPrets==="function"?rVAPrets:null;
  if(!_r0)return;
  rVAPrets=function(){var x=_r0.apply(this,arguments);try{rVAReceptions();}catch(e){}return x;};
})();

// ── Remboursement d'une vente d'argent depuis l'espace membre (en une fois) ─────────
// Montant dû : capital, + intérêts s'ils n'ont pas été précomptés (même règle que valider_declaration).
function vaMontantDu(p){
  var pre=p.type_taux==="precompte"||p.precompte===true;
  return Math.round(((+p.capital||0)+(pre?0:(+p.interets||0)))*100)/100;
}
function vaFormRemboursement(pretId,du){
  var z=E("va-remb-"+pretId);if(!z)return;
  if(z.innerHTML){z.innerHTML="";return;}
  var c=window._vaZoneCtx||{},sym=c.sym||getSym();
  var ST='width:100%;padding:7px 9px;border-radius:7px;border:1px solid var(--border);background:var(--bg3);font-size:12.5px;margin-top:3px';
  z.innerHTML='<div style="margin-top:8px;padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--bg2)">'+
    '<div style="font-size:12px;margin-bottom:8px">Faites d\'abord le virement (ou remettez l\'argent au trésorier) de <strong>'+fmt(du)+' '+sym+'</strong>, puis déclarez-le ici. Le trésorier validera et votre vente sera soldée.</div>'+
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'+
    '<div><label style="font-size:11px;color:var(--text3)">Date du paiement *</label><input type="date" id="va-remb-dt-'+esc(pretId)+'" value="'+td()+'" max="'+td()+'" style="'+ST+'"></div>'+
    '<div><label style="font-size:11px;color:var(--text3)">Référence (facultatif)</label><input type="text" id="va-remb-ref-'+esc(pretId)+'" maxlength="80" placeholder="ex. virement du 19/12" style="'+ST+'"></div></div>'+
    '<div id="va-remb-msg-'+esc(pretId)+'" style="font-size:12px;margin-top:6px"></div>'+
    '<button type="button" id="va-remb-btn-'+esc(pretId)+'" onclick="vaEnvoyerRemboursement(\''+escJs(pretId)+'\','+du+')" style="margin-top:8px;background:var(--green);color:#fff;border:none;border-radius:7px;padding:7px 14px;font-size:12px;font-weight:700;cursor:pointer">✓ Envoyer la déclaration</button></div>';
}
function vaEnvoyerRemboursement(pretId,du){
  var c=window._vaZoneCtx;if(!c)return;
  var dt=(E("va-remb-dt-"+pretId)||{}).value,ref=((E("va-remb-ref-"+pretId)||{}).value||"").trim();
  var msg=E("va-remb-msg-"+pretId),btn=E("va-remb-btn-"+pretId);
  var err=function(t){if(msg){msg.style.color="var(--red)";msg.textContent=t;}};
  if(!dt){err("Indiquez la date du paiement.");return;}
  if(dt>td()){err("La date ne peut pas être dans le futur.");return;}
  if(btn){btn.disabled=true;btn.textContent="Envoi…";}
  sb.from("declarations_paiement").insert({association_id:c.aid,membre_id:c.mid,type:"va_remboursement",va_pret_id:pretId,montant:du,date_paiement:dt,reference:ref||null,statut:"en_attente"}).then(function(r){
    if(btn){btn.disabled=false;btn.textContent="✓ Envoyer la déclaration";}
    if(r.error&&r.error.code==="23505"){err("Ce remboursement est déjà déclaré et attend la validation du trésorier.");return;}
    if(r.error){err("Erreur : "+r.error.message);return;}
    toastOk("✅ Remboursement déclaré. Le trésorier va le valider.");
    if(typeof chargeVAZoneMembre==="function")chargeVAZoneMembre(c.mid,c.aid,c.sym);
  });
}
