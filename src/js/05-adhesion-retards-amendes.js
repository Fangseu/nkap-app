function rAdh(){
  if(!CA)return;
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"EUR";
  refreshCache().then(function(){
    var totFonds=Object.values(FC).reduce(function(a,b){return a+b;},0);
    // Charger prets et dons en cours pour calculer le solde reel
    Promise.all([
      sb.from("remboursements").select("membre_id,montant,type").eq("association_id",CA.id).eq("statut","en attente"),
      sb.from("adhesions").select("*").eq("association_id",CA.id).order("annee",{ascending:false})
    ]).then(function(rs){
      var rembs=rs[0].data||[],adhs=rs[1].data||[];
      // Montants engages par membre (remboursements en attente)
      var engages={};
      rembs.forEach(function(r){
        if(!engages[r.membre_id])engages[r.membre_id]={pret:0,don:0};
        if(r.type==="pret")engages[r.membre_id].pret+=(+r.montant);
        else if(r.type==="don")engages[r.membre_id].don+=(+r.montant);
      });
      // Stats globales
      var totEngagePret=Object.values(engages).reduce(function(s,e){return s+e.pret;},0);
      var totEngageDon=Object.values(engages).reduce(function(s,e){return s+e.don;},0);
      var soldeReel=totFonds-totEngagePret-totEngageDon;
      // Fonds négatifs = dettes de membres envers le groupe, à régulariser (23/12/2026)
      var negs=MC.filter(function(m){return (FC[m.id]||0)<-0.005;});
      var totNeg=negs.reduce(function(s,m){return s-(FC[m.id]||0);},0);
      sH("adh-stats",
        '<div class="stat-card green"><div class="stat-label">Fond adhesion total</div><div class="stat-val">'+fmt(totFonds)+' '+sym+'</div></div>'+
        '<div class="stat-card yellow"><div class="stat-label">Prets en cours</div><div class="stat-val">'+fmt(totEngagePret)+' '+sym+'</div></div>'+
        '<div class="stat-card yellow"><div class="stat-label">Enveloppes en cours</div><div class="stat-val">'+fmt(totEngageDon)+' '+sym+'</div></div>'+
        '<div class="stat-card '+(soldeReel>=0?"blue":"red")+'"><div class="stat-label">Solde disponible</div><div class="stat-val" style="color:'+(soldeReel>=0?"var(--blue)":"var(--red)")+'">'+fmt(soldeReel)+' '+sym+'</div></div>'+
        (negs.length?'<div class="stat-card red" title="Le membre voit cette somme dans « Vous devez » et peut la déclarer en une ou plusieurs fois"><div class="stat-label">À régulariser ('+negs.length+' membre'+(negs.length>1?'s':'')+')</div><div class="stat-val" style="color:var(--red)">'+fmt(totNeg)+' '+sym+'</div></div>':'')
      );
      // Tableau par membre avec solde reel
      sH("adh-fonds-tb", MC.length ? MC.map(function(m){
        var fond=FC[m.id]||0;
        var eng=engages[m.id]||{pret:0,don:0};
        var solde=+(fond-eng.pret-eng.don).toFixed(2);
        var col=solde>=0?"var(--green)":"var(--red)";
        return "<tr>"
          +"<td>"+mChip(m.id)+"</td>"
          +"<td style='font-weight:600"+(fond<-0.005?";color:var(--red)":"")+"'>"+fmt(fond)+" "+sym+(fond<-0.005?" <span class='badge badge-red' title='Dette du membre envers le groupe : il la voit dans son espace et peut la déclarer'>À régulariser</span>":"")+"</td>"
          +(eng.pret>0?"<td style='color:var(--yellow)'>-"+fmt(eng.pret)+" "+sym+"</td>":"<td style='color:var(--text3)'>--</td>")
          +(eng.don>0?"<td style='color:var(--yellow)'>-"+fmt(eng.don)+" "+sym+"</td>":"<td style='color:var(--text3)'>--</td>")
          +"<td style='font-weight:700;color:"+col+"'>"+fmt(solde)+" "+sym+"</td>"
          +"</tr>";
      }).join("") : '<tr><td colspan="5"><div class="empty">Aucun membre</div></td></tr>');
      // Historique paiements
      var peutSuppr=peutSupprimerAdhesion();
      sH("adh-tb", adhs.length ? adhs.map(function(a){
        var estPaye=_adhEstPaye(a.statut);
        return "<tr><td>"+mChip(a.membre_id)+"</td><td>"+a.annee+"</td><td>"+fmt(a.montant)+" "+sym+"</td><td>"+fdD(a.date_paiement)+"</td>"+
          "<td><span class='badge "+(estPaye?"badge-green":"badge-red")+"'>"+(estPaye?"Payé":"Impayé")+"</span></td>"+
          "<td style='white-space:nowrap'>"+
          (!estPaye&&peutSuppr?'<button class="btn btn-sm" style="background:var(--green);color:#fff;border:none;margin-right:4px" onclick="marquerAdhesionPayee(\''+a.id+'\')" title="Le membre a payé : passer en « Payé » et créditer son fonds d\'adhésion">✓ Marquer payé</button>':'')+
          (peutSuppr?'<button class="btn btn-d btn-sm" onclick="supprimerPaiementAdhesion(\''+a.id+'\')" title="Supprimer ce paiement (doublon, erreur de saisie)">Suppr.</button>':'')+"</td></tr>";
      }).join("") : '<tr><td colspan="6"><div class="empty">Aucun paiement</div></td></tr>');
    });
  });
}
// Suppression d'un paiement d'adhésion (doublon, erreur) : président, trésorier, superadmin.
// Un paiement « payé » avait été ajouté au fonds d'adhésion du membre (solde cumulé) : on le retire aussi.
// D'anciens imports ont enregistré « payé » / « impayé » avec accent : on accepte les deux écritures.
function _adhEstPaye(st){return st==="paye"||st==="payé";}
// Passer un paiement d'adhésion « Impayé » → « Payé » (président, trésorier, superadmin) :
// statut + date de paiement, puis crédit du fonds d'adhésion du membre (comme une saisie « Payé »).
function marquerAdhesionPayee(id){
  if(!CA||!peutSupprimerAdhesion()){toastErr("Seuls le président et le trésorier peuvent valider un paiement d'adhésion.");return;}
  var sym=getSym();
  sb.from("adhesions").select("*").eq("id",id).eq("association_id",CA.id).maybeSingle().then(function(r){
    var a=r&&r.data;
    if(!a){toastErr("Paiement introuvable (supprimé ?).");rAdh();return;}
    if(_adhEstPaye(a.statut)){toastWarn("Ce paiement est déjà marqué payé.");rAdh();return;}
    var mb=MC.find(function(x){return x.id===a.membre_id;});
    var nom=mb?mb.prenom+" "+mb.nom:"ce membre";
    var dt=prompt("Marquer comme PAYÉ l'adhésion "+a.annee+" de "+nom+" ("+fmt(a.montant)+" "+sym+").\n\n"+
      "Son fonds d'adhésion sera crédité de "+fmt(a.montant)+" "+sym+".\n\nDate du paiement (AAAA-MM-JJ) :",td());
    if(dt===null)return;
    dt=(dt||"").trim()||td();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(dt)||isNaN(new Date(dt).getTime())){toastErr("Date invalide : utilisez le format AAAA-MM-JJ (ex. "+td()+").");return;}
    // Condition sur l'ancien statut : un double clic ou un 2e onglet ne peut pas créditer deux fois
    sb.from("adhesions").update({statut:"paye",date_paiement:dt}).eq("id",id).eq("association_id",CA.id).eq("statut",a.statut).select("id").then(function(ru){
      if(ru.error){toastErr("Erreur : "+ru.error.message);return;}
      if(!(ru.data||[]).length){toastWarn("Ce paiement a déjà été traité entre-temps.");rAdh();return;}
      // Solde relu en base (pas le cache) juste avant le crédit
      sb.from("fonds_adhesion").select("solde").eq("association_id",CA.id).eq("membre_id",a.membre_id).maybeSingle().then(function(rf){
        var avant=+((rf&&rf.data&&rf.data.solde)||0),nv=+(avant+(+a.montant||0)).toFixed(2);
        sb.from("fonds_adhesion").upsert({association_id:CA.id,membre_id:a.membre_id,solde:nv},{onConflict:"association_id,membre_id"}).then(function(rup){
          if(rup.error){toastErr("Paiement marqué payé, mais le fonds de "+nom+" n'a pas pu être crédité : "+rup.error.message+". Corrigez le solde manuellement.");rAdh();return;}
          FC[a.membre_id]=nv;
          notifierEmailPaiement(a.membre_id,"Adhésion "+a.annee,fmt(a.montant),sym);
          toastOk("Adhésion "+a.annee+" de "+nom+" marquée payée — fonds d'adhésion : "+fmt(nv)+" "+sym);
          rAdh();
        });
      });
    });
  });
}
function peutSupprimerAdhesion(){
  if(window._isSuperAdmin||(CU&&CU.email===SUPERADMIN_EMAIL))return true;
  if(!isAdmin())return false;
  return !window._roleInBureau||window._roleInBureau==="president"||window._roleInBureau==="tresorier";
}
function supprimerPaiementAdhesion(id){
  if(!CA||!peutSupprimerAdhesion()){toastErr("Seuls le président et le trésorier peuvent supprimer un paiement d'adhésion.");return;}
  var sym=getSym();
  sb.from("adhesions").select("*").eq("id",id).eq("association_id",CA.id).maybeSingle().then(function(r){
    var a=r.data;
    if(!a){toastErr("Paiement introuvable (déjà supprimé ?).");rAdh();return;}
    var mb=MC.find(function(x){return x.id===a.membre_id;});
    var nom=mb?mb.prenom+" "+mb.nom:"ce membre";
    // Seul « paye » (sans accent) est sûr d'avoir crédité le fonds ; les anciens « payé » importés : inconnu → on ne débite pas.
    var paye=a.statut==="paye";
    var fondAvant=+(FC[a.membre_id]||0),fondApres=+(fondAvant-(+a.montant||0)).toFixed(2);
    var msg="Supprimer ce paiement d'adhésion ?\n\n"+nom+" · année "+a.annee+" · "+fmt(a.montant)+" "+sym+(a.date_paiement?" · payé le "+fdD(a.date_paiement):"")+
      (paye?"\n\nLe fonds d'adhésion de "+nom+" passera de "+fmt(fondAvant)+" à "+fmt(Math.max(0,fondApres))+" "+sym+".":"")+"\n\nCette action est irréversible.";
    if(!confirm(msg))return;
    if(paye&&fondApres<0&&!confirm("⚠️ Le fonds d'adhésion de "+nom+" ("+fmt(fondAvant)+" "+sym+") est inférieur au montant supprimé : il a peut-être déjà servi (prêt, enveloppe).\nIl sera ramené à 0. Continuer ?"))return;
    sb.from("adhesions").delete().eq("id",id).eq("association_id",CA.id).select("id").then(function(rd){
      if(rd.error||!(rd.data||[]).length){toastErr("Suppression refusée"+(rd.error?" : "+rd.error.message:" (droits insuffisants)")+".");return;}
      alerterCommissaire("Suppression d'un paiement d'adhésion",a.montant,a.membre_id,"Année "+a.annee+(paye?" — fonds d'adhésion diminué d'autant":""));
      if(!paye){toastOk("Paiement supprimé.");rAdh();return;}
      var nv=Math.max(0,fondApres);
      sb.from("fonds_adhesion").upsert({association_id:CA.id,membre_id:a.membre_id,solde:nv},{onConflict:"association_id,membre_id"}).then(function(ru){
        if(ru.error){toastErr("Paiement supprimé, mais le fonds de "+nom+" n'a pas pu être corrigé : "+ru.error.message);rAdh();return;}
        FC[a.membre_id]=nv;
        toastOk("Paiement supprimé — fonds d'adhésion de "+nom+" : "+fmt(nv)+" "+sym);
        rAdh();
      });
    });
  });
}
function addAdh(){
  var mid=gV("adh-m"),mt=+E("adh-mt").value,st=E("adh-st").value;
  if(!mid||!mt){alert("Membre et montant requis.");return;}
  sb.from("adhesions").insert({association_id:CA.id,membre_id:mid,annee:+E("adh-an").value,montant:mt,date_paiement:E("adh-dt").value||null,statut:st}).then(function(){
    if(st==="paye"){var nv=(FC[mid]||0)+mt;sb.from("fonds_adhesion").upsert({association_id:CA.id,membre_id:mid,solde:nv},{onConflict:"association_id,membre_id"}).then(function(){FC[mid]=nv;rAdh();});}
    else rAdh();
    (function(){var _p=E("page-adhesion");if(_p){var _t=_p.querySelectorAll(".tab");if(_t.length)_t[0].click();}})();
  });
}
function rRets(){
  if(!CA)return;
  sb.from("retards").select("*").eq("association_id",CA.id).limit(500).order("date_infraction",{ascending:false}).then(function(r){
    var data=r.data||[];
    var f=gV("ret-filter");if(f)data=data.filter(function(r2){return r2.statut===f;});
    sH("ret-tbody",data.length?data.map(function(r2){
      return "<tr><td>"+mChip(r2.membre_id)+"</td><td>"+(r2.motif||"--")+"</td><td>"+fmt(r2.montant)+' '+getSym()+'</td><td>'+fdD(r2.date_infraction)+"</td>"+
        '<td><span class="badge '+(r2.statut==="paye"?"badge-green":"badge-red")+'">'+(r2.statut==="paye"?"Paye":"Impaye")+"</span></td>"+
        '<td style="display:flex;gap:5px">'+(r2.statut==="impaye"?'<button class="btn btn-s btn-sm" style="color:var(--green)" onclick="payI(\'retards\',\''+r2.id+'\')">Paye</button>':"")+
        '<button class="btn btn-d btn-sm" onclick="delI(\'retards\',\''+r2.id+'\',rRets)">Suppr.</button></td></tr>';
    }).join(''):'<tr><td colspan="6"><div class="empty">Aucun retard</div></td></tr>');
  });
}
function addRet(){
  if(!CA||!isAdmin()){toastErr('Permission refusée');return;}
  var d={association_id:CA.id,membre_id:gV("ret-m"),motif:gV("ret-mo")||null,montant:parseMontant(E("ret-mt").value),date_infraction:E("ret-dt").value||null,statut:"impaye"};
  if(!d.membre_id||!d.montant){toastErr("Membre et montant requis.");return;}
  var btn=document.querySelector('[onclick="addRet()"]');
  if(btn){if(btn.disabled)return;btn.disabled=true;btn.textContent='Enregistrement...';}
  sb.from("retards").insert(d).then(function(r){
    if(btn){btn.disabled=false;btn.textContent='Enregistrer';}
    if(r.error){toastErr("Erreur: "+r.error.message);return;}
    rRets();(function(){var _p=E("page-retards");if(_p){var _t=_p.querySelectorAll(".tab");if(_t.length)_t[0].click();}})();
  }).catch(sbErr('addRet'));
}
function rAms(){
  if(!CA)return;
  sb.from("amendes").select("*").eq("association_id",CA.id).limit(500).order("date_infraction",{ascending:false}).then(function(r){
    var data=r.data||[];
    var f=gV("am-filter");if(f)data=data.filter(function(a){return a.statut===f;});
    sH("am-tbody",data.length?data.map(function(a){
      return "<tr><td>"+mChip(a.membre_id)+"</td><td>"+(a.motif||"--")+"</td><td>"+fmt(a.montant)+' '+getSym()+'</td><td>'+fdD(a.date_infraction)+"</td>"+
        '<td><span class="badge '+(a.statut==="paye"?"badge-green":"badge-red")+'">'+(a.statut==="paye"?"Paye":"Impaye")+"</span></td>"+
        '<td style="display:flex;gap:5px">'+(a.statut==="impaye"?'<button class="btn btn-s btn-sm" style="color:var(--green)" onclick="payI(\'amendes\',\''+a.id+'\')">Paye</button>':"")+
        '<button class="btn btn-d btn-sm" onclick="delI(\'amendes\',\''+a.id+'\',rAms)">Suppr.</button></td></tr>';
    }).join(''):'<tr><td colspan="6"><div class="empty">Aucune amende</div></td></tr>');
  });
}
function addAm(){
  if(!CA||!isAdmin()){toastErr('Permission refusée');return;}
  var d={association_id:CA.id,membre_id:gV("am-membre"),motif:gV("am-mo")||null,montant:parseMontant(E("am-mt").value),date_infraction:E("am-dt").value||null,statut:"impaye"};
  if(!d.membre_id||!d.montant){toastErr("Membre et montant requis.");return;}
  var btn=document.querySelector('[onclick="addAm()"]');
  if(btn){if(btn.disabled)return;btn.disabled=true;btn.textContent='Enregistrement...';}
  sb.from("amendes").insert(d).then(function(r){
    if(btn){btn.disabled=false;btn.textContent='Enregistrer';}
    if(r.error){toastErr("Erreur: "+r.error.message);return;}
    rAms();(function(){var _p=E("page-amendes");if(_p){var _t=_p.querySelectorAll(".tab");if(_t.length)_t[0].click();}})();
  }).catch(sbErr('addAm'));
}
function payI(table,id){E("pay-tb").value=table;E("pay-id").value=id;E("pay-dt").value=td();openMO("modal-pay");}
function confirmPay(){
  var tb=E("pay-tb").value,id=E("pay-id").value,dt=E("pay-dt").value;
  sb.from(tb).update({statut:"paye",date_paiement:dt}).eq("id",id).then(function(){closeMO("modal-pay");if(tb==="retards")rRets();else rAms();});
}
function delI(table,id,fn){
  if(!confirm("Supprimer?"))return;
  sb.from(table).select("*").eq("id",id).maybeSingle().then(function(r0){
    var o=r0.data||{};
    sb.from(table).delete().eq("id",id).select("id").then(function(r){
      if(!r.error&&(r.data||[]).length)alerterCommissaire("Suppression ("+table.replace(/_/g," ")+")",o.montant!=null?o.montant:o.capital,o.membre_id||o.beneficiaire_id||o.emprunteur_id,o.motif||o.description||"");
      if(fn)fn(r);
    });
  });
}
function prvDon(){
  var mt=+(E("don-mt")||{}).value||0,benef=(E("don-benef")||{}).value;
  var contrib=MC.filter(function(m){return m.statut==="actif"&&m.id!==benef;});
  if(!mt||!contrib.length){sH("don-preview","");return;}
  var part=+(mt/contrib.length).toFixed(2);
  sH("don-preview",'<div class="alert alert-info">'+contrib.length+" membre(s) contribuent chacun <strong>"+fmt(part)+' '+getSym()+'</strong> -- delai: '+dRemb()+" mois.</div>");
}
