// ================================================================
// VENTE ARGENT MODULE - Complet avec systeme de points
// ================================================================
function pSelsVA(){pSels2();}









function rVAFond(){
  if(!CA)return;
  var yr=new Date().getFullYear();
  var sym=getDevSymbol();
  Promise.all([
    sb.from('va_depots').select('*').eq('association_id',CA.id).order('mois',{ascending:false}).limit(300),
    sb.from('va_prets').select('capital,statut,emprunteur_id').eq('association_id',CA.id),
    sb.from('va_retraits').select('*').eq('association_id',CA.id).order('date_retrait',{ascending:false})
  ]).then(function(rs){
    var deps=rs[0].data||[],prets=rs[1].data||[],retraits=rs[2].data||[];
    var totG=deps.reduce(function(s,d){return s+(+d.montant);},0);
    var totAn=deps.filter(function(d){return d.mois&&d.mois.startsWith(''+yr);}).reduce(function(s,d){return s+(+d.montant);},0);
    var totRet=retraits.reduce(function(s,r){return s+(+r.montant);},0);
    var pretsEC=prets.filter(function(p){return p.statut==='en cours';});
    var totPEC=pretsEC.reduce(function(s,p){return s+(+p.capital);},0);
    var fondNet=totG-totRet;
    var soldeDisp=fondNet-totPEC;
    var sc=soldeDisp>=0?'var(--green)':'var(--red)';
    document.getElementById('va-fond-stats').innerHTML=
      '<div class="stat-card blue"><div class="stat-label">Total deposes</div><div class="stat-val">'+fmt(totG)+' '+sym+'</div></div>'+
      '<div class="stat-card red"><div class="stat-label">Retraits</div><div class="stat-val">'+fmt(totRet)+' '+sym+'</div></div>'+
      '<div class="stat-card yellow"><div class="stat-label">Prets en cours</div><div class="stat-val">'+fmt(totPEC)+' '+sym+'</div></div>'+
      '<div class="stat-card" style="border-top:3px solid '+sc+'"><div class="stat-label">Solde disponible</div><div class="stat-val" style="color:'+sc+'">'+fmt(soldeDisp)+' '+sym+'</div><div class="stat-sub" style="font-size:11px">Fond net: '+fmt(fondNet)+' '+sym+'</div></div>';
    var tbody=document.getElementById('va-depots-tbody');if(!tbody)return;tbody.innerHTML='';
    if(!deps.length){tbody.innerHTML='<tr><td colspan="5"><div class="empty">Aucun depot.</div></td></tr>';}
    else{deps.forEach(function(d){
      var tr=document.createElement('tr');
      tr.innerHTML='<td>'+mChip(d.membre_id)+'</td><td>'+(d.mois||'--')+'</td><td style="font-weight:500">'+fmt(d.montant)+' '+sym+'</td><td>'+fdD(d.date_depot)+'</td><td></td>';
      var btn=document.createElement('button');btn.className='btn btn-danger btn-sm';btn.textContent='Suppr.';
      (function(did){btn.onclick=function(){delVADepot(did);};})(d.id);
      tr.cells[4].appendChild(btn);tbody.appendChild(tr);
    });}
    var sm={};
    deps.forEach(function(d){sm[d.membre_id]=(sm[d.membre_id]||0)+(+d.montant);});
    retraits.forEach(function(r){sm[r.membre_id]=(sm[r.membre_id]||0)-(+r.montant);});
    var pm={};pretsEC.forEach(function(p){pm[p.emprunteur_id]=(pm[p.emprunteur_id]||0)+(+p.capital);});
    var ents=Object.keys(sm).filter(function(mid){return sm[mid]>0;}).map(function(mid){return{mid:mid,tot:sm[mid]};}).sort(function(a,b){return b.tot-a.tot;});
    var tbody2=document.getElementById('va-soldes-tbody');if(!tbody2)return;tbody2.innerHTML='';
    ents.forEach(function(e){
      var pct=fondNet>0?+(e.tot/fondNet*100).toFixed(1):0;
      var pretM=pm[e.mid]||0;
      var sd=e.tot-pretM;
      var tr=document.createElement('tr');
      tr.innerHTML='<td>'+mChip(e.mid)+'</td><td style="font-weight:500">'+fmt(e.tot)+' '+sym+'</td>'+
        '<td><div style="display:flex;align-items:center;gap:8px"><div class="progress-bar-container" style="width:60px"><div class="progress-bar" style="width:'+pct+'%;background:#9b72e8"></div></div><span>'+pct+'%</span></div></td>'+
        '<td style="font-weight:600;color:'+(sd>=0?'var(--green)':'var(--red)')+'">'+fmt(sd)+' '+sym+'</td>';
      tbody2.appendChild(tr);
    });
    if(!ents.length)tbody2.innerHTML='<tr><td colspan="4"><div class="empty">Aucun depot net</div></td></tr>';
  }).catch(function(){
    document.getElementById('va-fond-stats').innerHTML='<div class="alert alert-error">Tables Vente Argent manquantes. Creez-les dans Supabase.</div>';
  });
}

function addVADepot(){
  if(!CA)return;
  var ids=_membresChoisis('va-dep-membre'),mois=(document.getElementById('va-dep-mois')||{}).value||'',mt=+document.getElementById('va-dep-mt').value,dt=(document.getElementById('va-dep-dt')||{}).value||'';
  if(!ids.length||!mois||!mt||!dt){alert(_multiActif('va-dep-membre')&&!ids.length?'Cochez au moins un membre.':'Tous les champs sont requis.');return;}
  if(!_confirmerGroupe(ids,mt,'dépôts'))return;
  sb.from('va_depots').insert(ids.map(function(mid){return {association_id:CA.id,membre_id:mid,mois:mois,montant:mt,date_depot:dt};})).then(function(r){
    if(r.error){toastErr('Erreur: '+r.error.message);return;}
    if(ids.length>1)toastOk(ids.length+' dépôts enregistrés.');
    G('vente-fond');
  });
}
function delVADepot(id){
  if(!confirm('Supprimer ce depot ?'))return;
  sb.from('va_depots').select('*').eq('id',id).maybeSingle().then(function(r0){
    var o=r0.data||{};
    sb.from('va_depots').delete().eq('id',id).select('id').then(function(r){
      if(!r.error&&(r.data||[]).length)alerterCommissaire("Suppression d'un dépôt Vente Argent",o.montant,o.membre_id,o.mois?"Mois "+o.mois:"");
      rVAFond();
    });
  }).catch(sbErr("delete"));
}

function prvVAPret(){
  var cap=+(document.getElementById('va-p-cap')||{}).value||0;
  var taux=+(document.getElementById('va-p-taux')||{}).value||0;
  var dur=+(document.getElementById('va-p-dur')||{}).value||1;
  var type=(document.getElementById('va-p-type')||{}).value||'annuel';
  var sym=getDevSymbol();
  var tl=document.getElementById('va-p-taux-label');
  if(tl)tl.textContent=type==='precompte'?'Taux precompte (%)':type==='annuel'?'Taux annuel (%)':type==='mensuel'?'Taux mensuel (%)':'Montant interets ('+sym+')';
  if(!cap){sH('va-p-preview','');return;}
  var calcType=type==='precompte'?'annuel':type;
  var int2=calcInt(cap,calcType,taux,dur);
  var isPrecompte=type==='precompte';
  var net=isPrecompte?+(cap-int2).toFixed(2):cap;
  var tot=isPrecompte?cap:+(cap+int2).toFixed(2);
  var mens=isPrecompte?+(cap/dur).toFixed(2):+(tot/dur).toFixed(2);
  sH('va-p-preview','<div style="background:rgba(155,114,232,.1);border:1px solid rgba(155,114,232,.3);border-radius:10px;padding:14px">'
    +'<div style="font-weight:600;color:#9b72e8;margin-bottom:10px">Vente Argent - '+(isPrecompte?'Interet Precompte':type==='fixe'?'Montant fixe':'Taux '+type)+'</div>'
    +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:12px">'
    +'<div><div style="font-size:11px;color:var(--text3)">Capital emprunte</div><div style="font-weight:600;font-size:15px">'+fmt(cap)+' '+sym+'</div></div>'
    +'<div><div style="font-size:11px;color:#9b72e8">Interets fond</div><div style="font-weight:600;font-size:15px;color:#9b72e8">'+fmt(int2)+' '+sym+'</div></div>'
    +(isPrecompte?'<div><div style="font-size:11px;color:var(--green)">Membre recoit</div><div style="font-weight:600;font-size:18px;color:var(--green)">'+fmt(net)+' '+sym+'</div></div>':'<div><div style="font-size:11px;color:var(--text3)">Total du</div><div style="font-weight:600;font-size:15px;color:var(--red)">'+fmt(tot)+' '+sym+'</div></div>')
    +'<div><div style="font-size:11px;color:var(--text3)">Mensualite</div><div style="font-weight:600;font-size:15px">'+fmt(mens)+' '+sym+'</div></div>'
    +'</div></div>');
}

function rVAPrets(){
  if(!CA)return;
  var sym=getDevSymbol();
  sb.from('va_prets').select('*').eq('association_id',CA.id).order('date_octroi',{ascending:false}).limit(200).then(function(r){
    var prets=r.data||[];
    var totI=prets.reduce(function(s,p){return s+(+p.interets);},0);
    var totC=prets.reduce(function(s,p){return s+(+p.capital);},0);
    sH('va-interets-stats',
      '<div class="stat-card" style="border-top:3px solid #9b72e8"><div class="stat-label">Interets generes</div><div class="stat-val" style="color:#9b72e8">'+fmt(totI)+' '+sym+'</div></div>'+
      '<div class="stat-card blue"><div class="stat-label">Capital prete</div><div class="stat-val">'+fmt(totC)+' '+sym+'</div></div>'+
      '<div class="stat-card yellow"><div class="stat-label">En cours</div><div class="stat-val">'+prets.filter(function(p){return p.statut==='en cours';}).length+'</div></div>'
    );
    var tbody=document.getElementById('va-prets-tbody');if(!tbody)return;tbody.innerHTML='';
    if(!prets.length){tbody.innerHTML='<tr><td colspan="7"><div class="empty">Aucun pret Vente Argent</div></td></tr>';return;}
    prets.forEach(function(p){
      var tr=document.createElement('tr');
      var bc=p.statut==='rembourse'?'badge-green':'badge-yellow';
      var riVA=getRetardInfo(p.date_echeance,(CA&&CA.base_retard==="capital")?p.capital:p.net_recu);
      if(riVA.retard&&p.statut==="en cours")bc="badge-red";
      var retardLbl=riVA.retard&&p.statut==="en cours"?" (+"+riVA.jours+"j +"+fmt(riVA.interet)+" "+sym+")":"";
      tr.innerHTML='<td>'+mChip(p.emprunteur_id)+'</td><td>'+fmt(p.capital)+' '+sym+'</td>'
        +'<td style="color:#9b72e8">'+fmt(p.interets)+' '+sym+'</td>'
        +'<td style="color:var(--green);font-weight:600">'+fmt(p.net_recu)+' '+sym+'</td>'
        +'<td style="color:'+(riVA.retard&&p.statut==="en cours"?"var(--red)":"var(--text)")+'">'+fdD(p.date_echeance)+'</td>'
        +'<td><span class="badge '+bc+'">'+(p.statut==="rembourse"?"Rembourse":riVA.retard?"En retard":"En cours")+retardLbl+'</span>'+(p.confirme_par_beneficiaire===false?'<div style="font-size:10.5px;color:var(--orange);margin-top:3px">✍️ Réception non confirmée</div>':p.confirme_par_beneficiaire===true?'<div style="font-size:10.5px;color:var(--green);margin-top:3px">✍️ Reçu confirmé</div>':'')+'</td>'
        +'<td style="display:flex;gap:5px"></td>';
      var td=tr.cells[6];
      if(p.statut==='en cours'){var b1=document.createElement('button');b1.className='btn btn-secondary btn-sm';b1.style.color='var(--green)';b1.textContent='Rembourse';(function(pid){b1.onclick=function(){mrkVAPret(pid);};})(p.id);td.appendChild(b1);}
      var b2=document.createElement('button');b2.className='btn btn-danger btn-sm';b2.textContent='Suppr.';(function(pid){b2.onclick=function(){delVAPret(pid);};})(p.id);td.appendChild(b2);
      tbody.appendChild(tr);
    });
  }).catch(function(){sH('va-prets-tbody','<tr><td colspan="7"><div class="alert alert-error">Table va_prets manquante.</div></td></tr>');});
}

function addVAPret(){
  if(!CA)return;
  var benId=gV('va-p-benef'),cap=+document.getElementById('va-p-cap').value,taux=+document.getElementById('va-p-taux').value,dur=+document.getElementById('va-p-dur').value;
  var type=(document.getElementById('va-p-type')||{}).value||'annuel';
  var dt=(document.getElementById('va-p-dt')||{}).value||td(),motif=gV('va-p-mo');
  var sym=getDevSymbol();
  if(!benId||!cap||!dur){alert('Tous les champs sont requis.');return;}
  var isPrecompte=type==='precompte';
  var int2=calcInt(cap,isPrecompte?'annuel':type,taux,dur);
  var net=isPrecompte?+(cap-int2).toFixed(2):cap;
  var tot=isPrecompte?cap:+(cap+int2).toFixed(2);
  var ech=addM(dt,dur);
  var mens=isPrecompte?+(cap/dur).toFixed(2):+(tot/dur).toFixed(2);
  // Verifier solde disponible
  Promise.all([
    sb.from('va_depots').select('montant').eq('association_id',CA.id),
    sb.from('va_retraits').select('montant').eq('association_id',CA.id),
    sb.from('va_prets').select('capital').eq('association_id',CA.id).eq('statut','en cours')
  ]).then(function(rs){
    var totDep=(rs[0].data||[]).reduce(function(s,d){return s+(+d.montant);},0);
    var totRet=(rs[1].data||[]).reduce(function(s,r){return s+(+r.montant);},0);
    var totPEC=(rs[2].data||[]).reduce(function(s,p){return s+(+p.capital);},0);
    var dispo=+(totDep-totRet-totPEC).toFixed(2);
    if(cap>dispo){alert('Solde insuffisant.\nDisponible: '+fmt(dispo)+' '+sym+'\nDemande: '+fmt(cap)+' '+sym);return;}
    sb.from('va_prets').insert({association_id:CA.id,emprunteur_id:benId,capital:cap,interets:int2,net_recu:net,taux_annuel:taux,duree_mois:dur,mensualite:mens,date_octroi:dt,date_echeance:ech,motif:motif||null,statut:'en cours',type_taux:type,precompte:isPrecompte}).select().single().then(function(r){
      if(r.error){toastErr('Erreur: '+r.error.message);return;}
      var pretId=r.data&&r.data.id?r.data.id:null;
      sb.from('va_fond_interets').insert({association_id:CA.id,montant:int2,date_entree:dt,source:'pret',pret_id:pretId,description:'Interets '+type+' - pret '+mNm(benId)+' ('+fmt(cap)+' '+sym+')'}).then(function(r2){
        if(r2.error)toastErr('Pret créé mais erreur intérêts: '+r2.error.message);
        sH('va-p-preview','');G('vente-prets');
      });
    });
  }).catch(function(){
    sb.from('va_prets').insert({association_id:CA.id,emprunteur_id:benId,capital:cap,interets:int2,net_recu:net,taux_annuel:taux,duree_mois:dur,mensualite:mens,date_octroi:dt,date_echeance:ech,motif:motif||null,statut:'en cours'}).then(function(r){
      if(r.error){toastErr('Erreur: '+r.error.message);return;}
      sH('va-p-preview','');G('vente-prets');
    });
  });
}
function mrkVAPret(id){if(!confirm('Marquer rembourse ?'))return;sb.from('va_prets').update({statut:'rembourse',date_remboursement:td()}).eq('id',id).then(function(){rVAPrets();});}
function delVAPret(id){
  if(!confirm('Supprimer ce pret ? Les interets associes seront aussi supprimes.'))return;
  sb.from('va_fond_interets').delete().eq('pret_id',id).then(function(){
    sb.from('va_prets').delete().eq('id',id).then(function(){rVAPrets();}).catch(sbErr("delete"));
  });
}

// ── BILAN ANNUEL PAR POINTS ────────────────────────────────────
function initVABilan(){
  var sel=document.getElementById('va-bilan-annee');if(sel)sel.dataset.loaded='';
}
function rVABilan(){
  if(!CA)return;
  var cycle=getCycleActuel();
  var sel=document.getElementById('va-bilan-annee');
  if(sel&&!sel.dataset.loaded){
    sel.innerHTML='';
    for(var i=0;i<3;i++){
      var yr2=cycle.startAn-i;
      var o=document.createElement('option');o.value=yr2;o.text='Cycle '+yr2;
      if(i===0)o.selected=true;sel.appendChild(o);
    }
    sel.dataset.loaded='1';
  }
  var cycleAn=sel?+sel.value:cycle.startAn;
  var debut=+((CA&&CA.cycle_debut)||1);
  var duree=+((CA&&CA.cycle_duree)||12);
  var pad=function(n){return n<10?'0'+n:''+n;};
  var moisCycle=[];
  for(var m=0;m<duree;m++){
    var mDate=new Date(cycleAn,debut-1+m,1);
    moisCycle.push(mDate.getFullYear()+'-'+pad(mDate.getMonth()+1));
  }
  var moisStart=moisCycle[0],moisEnd=moisCycle[moisCycle.length-1];
  var sym=getDevSymbol();
  Promise.all([
    sb.from('va_depots').select('*').eq('association_id',CA.id),
    sb.from('va_fond_interets').select('*').eq('association_id',CA.id),
    sb.from('va_prets').select('interets,date_octroi').eq('association_id',CA.id)
  ]).then(function(rs){
    var deps=rs[0].data||[],fondInts=rs[1].data||[],prets=rs[2].data||[];
    var depsCycle=deps.filter(function(d){return d.mois&&d.mois>=moisStart&&d.mois<=moisEnd;});
    // SYSTEME DE POINTS: montant x mois restants dans le cycle
    // Ex: depot mois 1 sur 12 -> pts = montant x 12
    //     depot mois 6 sur 12 -> pts = montant x 7
    //     depot mois 12 sur 12 -> pts = montant x 1
    var pointsMap={};var totalPoints=0;
    depsCycle.forEach(function(d){
      var idx=moisCycle.indexOf(d.mois);
      if(idx<0)return;
      var moisRestants=duree-idx; // mois 1 = duree pts, dernier = 1 pt
      var pts=(+d.montant)*moisRestants;
      pointsMap[d.membre_id]=(pointsMap[d.membre_id]||0)+pts;
      totalPoints+=pts;
    });
    // Interets du cycle non clotures
    var iCycle=fondInts.filter(function(i){
      if(!i.date_entree)return false;
      var m=i.date_entree.slice(0,7);
      return m>=moisStart&&m<=moisEnd&&!i.cloture;
    });
    var totI=iCycle.reduce(function(s,i){return s+(+i.montant);},0);
    // Fallback: si va_fond_interets vide pour ce cycle, calculer depuis va_prets
    if(iCycle.length===0){
      var pretsC=prets.filter(function(p){
        if(!p.date_octroi)return false;
        var m=p.date_octroi.slice(0,7);
        return m>=moisStart&&m<=moisEnd;
      });
      totI=pretsC.reduce(function(s,p){return s+(+p.interets);},0);
    }
    var totD=depsCycle.reduce(function(s,d){return s+(+d.montant);},0);
    sH('va-bilan-info',
      '<div class="stat-grid" style="margin-bottom:16px">'
      +'<div class="stat-card blue"><div class="stat-label">Periode</div><div class="stat-val" style="font-size:14px">'+moisStart+' -> '+moisEnd+'</div></div>'
      +'<div class="stat-card green"><div class="stat-label">Total depose</div><div class="stat-val">'+fmt(totD)+' '+sym+'</div></div>'
      +'<div class="stat-card yellow"><div class="stat-label">Total points</div><div class="stat-val">'+Math.round(totalPoints)+'</div></div>'
      +'<div class="stat-card" style="border-top:3px solid #9b72e8"><div class="stat-label">Interets a distribuer</div><div class="stat-val" style="color:#9b72e8">'+fmt(totI)+' '+sym+'</div></div>'
      +'</div>'
    );
    if(!totalPoints){sH('va-bilan-tbody','<tr><td colspan="5"><div class="empty">Aucun depot dans ce cycle ('+moisStart+' -> '+moisEnd+').</div></td></tr>');sH('va-bilan-actions','');return;}
    if(totI===0){sH('va-bilan-tbody','<tr><td colspan="5"><div class="empty">Aucun interet genere dans ce cycle. Creez des prets VA.</div></td></tr>');sH('va-bilan-actions','');return;}
    var rows=Object.keys(pointsMap).map(function(mid){
      var pts=pointsMap[mid],pct=+(pts/totalPoints*100).toFixed(2),intG=+(pts/totalPoints*totI).toFixed(2);
      var depM=depsCycle.filter(function(d){return d.membre_id===mid;}).reduce(function(s,d){return s+(+d.montant);},0);
      return{mid:mid,pts:Math.round(pts),depM:depM,pct:pct,intG:intG};
    }).sort(function(a,b){return b.pts-a.pts;});
    // Update thead
    var thead=document.querySelector('#va-bilan-tbody');
    if(thead&&thead.previousElementSibling){
      thead.previousElementSibling.innerHTML='<tr><th>Membre</th><th>Depots cycle</th><th>Points</th><th>% des points</th><th>Interets gagnes</th></tr>';
    }
    sH('va-bilan-tbody',rows.map(function(row){
      return '<tr><td>'+mChip(row.mid)+'</td>'
        +'<td>'+fmt(row.depM)+' '+sym+'</td>'
        +'<td style="font-weight:600">'+row.pts+'</td>'
        +'<td><div style="display:flex;align-items:center;gap:8px"><div class="progress-bar-container" style="width:80px"><div class="progress-bar" style="width:'+row.pct+'%;background:#9b72e8"></div></div><span>'+row.pct+'%</span></div></td>'
        +'<td style="font-weight:600;font-size:15px;color:var(--green)">'+fmt(row.intG)+' '+sym+'</td></tr>';
    }).join(''));
    var actDiv=document.getElementById('va-bilan-actions');
    if(actDiv){
      actDiv.innerHTML=
        '<div class="alert alert-info" style="margin-bottom:12px;font-size:13px">'
        +'<strong>Methode par points</strong> — montant x mois restants dans le cycle. '
        +'Exemple : 800 '+sym+' en mois 1/12 = 9600 pts | 100 '+sym+' x 8 mois consecutifs = 6800 pts. '
        +'Plus on depose tot, plus on gagne.'
        +'</div>'
        +'<div class="alert alert-warning" style="margin-bottom:12px">'
        +'Total a redistribuer : <strong>'+fmt(totI)+' '+sym+'</strong> entre '+rows.length+' membre(s). '
        +'Admin confirme manuellement les virements.'
        +'</div>';
      var btnRow=document.createElement('div');btnRow.style.cssText='display:flex;gap:10px;flex-wrap:wrap';
      var btnExp=document.createElement('button');btnExp.className='btn btn-secondary';btnExp.style.padding='10px 20px';btnExp.textContent='Exporter CSV';
      (function(ms,me){btnExp.onclick=function(){exportVABilan(ms,me);};})(moisStart,moisEnd);
      var btnClo=document.createElement('button');btnClo.className='btn';
      btnClo.style.cssText='padding:10px 20px;background:#9b72e8;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer';
      btnClo.textContent='Cloturer ce cycle';
      (function(ms,me,ti){btnClo.onclick=function(){cloturerCycle(ms,me,ti);};})(moisStart,moisEnd,totI);
      btnRow.appendChild(btnExp);btnRow.appendChild(btnClo);actDiv.appendChild(btnRow);
    }
  }).catch(function(){sH('va-bilan-info','<div class="alert alert-error">Tables Vente Argent manquantes.</div>');});
}
function cloturerCycle(start,end,totI){
  var sym=getDevSymbol();
  // ── Vérification : tous les prêts du cycle doivent être remboursés ──
  sb.from('va_prets').select('id,emprunteur_id,capital,date_octroi,date_echeance,statut')
    .eq('association_id',CA.id)
    .eq('statut','en cours')
    .gte('date_octroi',start+'-01')
    .lte('date_octroi',end+'-31')
    .then(function(r){
      var pretsEnCours=r.data||[];
      if(pretsEnCours.length){
        var details=pretsEnCours.map(function(p){
          return '  • '+mNm(p.emprunteur_id)+' — '+fmt(p.capital)+' '+sym+' (octroi: '+fdD(p.date_octroi)+', échéance: '+fdD(p.date_echeance)+')';
        }).join('\n');
        alert('❌ Clôture impossible\n\n'+pretsEnCours.length+' prêt(s) non remboursé(s) dans ce cycle :\n\n'+details+'\n\nMarquez tous les prêts comme remboursés avant de clôturer.');
        return;
      }
      // Tous remboursés → procéder à la clôture
      _executerCloture(start,end,totI);
    });
}

function _executerCloture(start,end,totI){
  var sym=getDevSymbol();
  if(!confirm('Clôturer le cycle '+start+' → '+end+' ?\n\n'+
    '• Intérêts à distribuer : '+fmt(totI)+' '+sym+'\n'+
    '• Une fiche d\'intérêts sera créée pour chaque membre\n'+
    '• Ces intérêts seront visibles dans l\'espace de chaque membre\n'+
    '• Le journal sera marqué comme clôturé\n'+
    '• Les mises sont reconduite au prochain cycle\n\nConfirmer ?'))return;

  var dateClot=td();
  var annee=+start.slice(0,4);
  var debut=+((CA&&CA.cycle_debut)||1);
  var duree=+((CA&&CA.cycle_duree)||12);
  var pad=function(n){return n<10?'0'+n:''+n;};
  var moisCycle=[];
  for(var m=0;m<duree;m++){
    var mDate=new Date(annee,debut-1+m,1);
    moisCycle.push(mDate.getFullYear()+'-'+pad(mDate.getMonth()+1));
  }

  Promise.all([
    sb.from('va_depots').select('membre_id,montant,mois').eq('association_id',CA.id),
    sb.from('va_fond_interets').select('montant,cloture,date_entree').eq('association_id',CA.id)
  ]).then(function(rs){
    var deps=rs[0].data||[],fondInts=rs[1].data||[];
    var depsCycle=deps.filter(function(d){return d.mois&&d.mois>=start&&d.mois<=end;});

    // Calcul des points par membre
    var pointsMap={},deposMap={},totalPoints=0;
    depsCycle.forEach(function(d){
      var idx=moisCycle.indexOf(d.mois);if(idx<0)return;
      var pts=(+d.montant)*(duree-idx);
      pointsMap[d.membre_id]=(pointsMap[d.membre_id]||0)+pts;
      deposMap[d.membre_id]=(deposMap[d.membre_id]||0)+(+d.montant);
      totalPoints+=pts;
    });

    // Intérêts non clôturés du cycle
    var iCycle=fondInts.filter(function(i){
      if(!i.date_entree)return false;
      var m=i.date_entree.slice(0,7);
      return m>=start&&m<=end&&!i.cloture;
    });
    var totIReel=iCycle.reduce(function(s,i){return s+(+i.montant);},0)||totI;

    // Clôturer le journal va_fond_interets
    sb.from('va_fond_interets').update({cloture:true,date_cloture:dateClot})
      .eq('association_id',CA.id)
      .gte('date_entree',start+'-01')
      .lte('date_entree',end+'-31')
      .then(function(r2){
        if(r2.error){toastErr('Erreur clôture journal: '+r2.error.message);return;}

        if(!totalPoints||totIReel===0){
          toastOk('Cycle clôturé. Aucun intérêt à distribuer.');
          var sel=document.getElementById('va-bilan-annee');if(sel)sel.dataset.loaded='';
          rVABilan();return;
        }

        // Créer les fiches d'intérêts par membre
        var fiches=Object.keys(pointsMap).map(function(mid){
          var pts=pointsMap[mid];
          var pct=+(pts/totalPoints*100).toFixed(4);
          var intG=+(pts/totalPoints*totIReel).toFixed(2);
          return{association_id:CA.id,membre_id:mid,annee:annee,
            cycle_start:start,cycle_end:end,
            montant_depose:+(deposMap[mid]||0).toFixed(2),
            points:Math.round(pts),pct_points:pct,
            montant_interets:intG,date_distribution:dateClot};
        }).filter(function(f){return f.montant_interets>0;});

        sb.from('va_interets_membres').insert(fiches).then(function(r3){
          if(r3&&r3.error){
            if(r3.error.code==='42P01'){
              toastErr('Table va_interets_membres manquante. Exécutez le SQL dans Supabase.');
            } else {
              toastErr('Fiches non créées: '+r3.error.message);
            }
            return;
          }
          // Notifier chaque membre de ses intérêts
          var sym2=getDevSymbol();
          fiches.forEach(function(f){
            notifierEmailVAInterets(f.membre_id,f.montant_interets,sym2,start,end);
            notifierWAVAInterets(f.membre_id,f.montant_interets,sym2,start,end);
          });

          // ── RECONDUCTION AUTOMATIQUE ─────────────────────────────
          // Calcul du premier mois du prochain cycle
          var prochainAnnee=annee+(debut+duree-1>12?1:0);
          var prochainMoisNum=(debut+duree-1)%12+1;
          if(debut+duree-1>=12){prochainAnnee=annee+1;prochainMoisNum=((debut+duree-1)%12)+1;}
          var padN=function(n){return n<10?'0'+n:''+n;};
          var prochainPremierMois=prochainAnnee+'-'+padN(prochainMoisNum);

          // Récupérer retraits déjà effectués pour calculer le solde net de chaque membre
          sb.from('va_retraits').select('membre_id,montant').eq('association_id',CA.id).then(function(rRet){
            var allRetraits=rRet.data||[];
            // Récupérer tous les dépôts pour calculer le solde total de chaque membre
            sb.from('va_depots').select('membre_id,montant').eq('association_id',CA.id).then(function(rDep){
              var allDepots=rDep.data||[];
              // Calculer le solde net par membre
              var soldesMap={};
              allDepots.forEach(function(d){soldesMap[d.membre_id]=(soldesMap[d.membre_id]||0)+(+d.montant);});
              allRetraits.forEach(function(r){soldesMap[r.membre_id]=(soldesMap[r.membre_id]||0)-(+r.montant);});

              // Créer les dépôts de reconduction pour les membres avec solde positif
              var reconduites=Object.keys(soldesMap).filter(function(mid){return soldesMap[mid]>0;}).map(function(mid){
                return {
                  association_id:CA.id,
                  membre_id:mid,
                  montant:+(soldesMap[mid]).toFixed(2),
                  mois:prochainPremierMois,
                  date_depot:dateClot
                };
              });

              if(!reconduites.length){
                toastOk('✅ Cycle '+start+' → '+end+' clôturé ! '+fiches.length+' fiche(s) d\'intérêts créées.');
                var sel=document.getElementById('va-bilan-annee');if(sel)sel.dataset.loaded='';
                rVABilan();
                return;
              }

              sb.from('va_depots').insert(reconduites).then(function(r4){
                if(r4&&r4.error){
                  toastOk('✅ Cycle clôturé, fiches créées. Reconduction partielle : '+r4.error.message);
                } else {
                  toastOk('✅ Cycle '+start+' → '+end+' clôturé ! '+fiches.length+' fiche(s) d\'intérêts. '+reconduites.length+' mise(s) reconduite(s) automatiquement pour '+prochainPremierMois+'.');
                }
                var sel=document.getElementById('va-bilan-annee');if(sel)sel.dataset.loaded='';
                rVABilan();
              });
            });
          });
        });
      });
  }).catch(function(e){toastErr('Erreur clôture: '+(e&&e.message?e.message:e));});
}
function showVAInteretsSQL(){
  alert('Exécutez ce SQL dans Supabase → SQL Editor :\n\n'+
    'CREATE TABLE va_interets_membres (\n'+
    '  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,\n'+
    '  association_id uuid REFERENCES associations(id) ON DELETE CASCADE,\n'+
    '  membre_id uuid REFERENCES membres(id) ON DELETE CASCADE,\n'+
    '  annee int NOT NULL,\n'+
    '  cycle_start text,\n'+
    '  cycle_end text,\n'+
    '  montant_depose numeric DEFAULT 0,\n'+
    '  points numeric DEFAULT 0,\n'+
    '  pct_points numeric DEFAULT 0,\n'+
    '  montant_interets numeric DEFAULT 0,\n'+
    '  date_distribution date,\n'+
    '  created_at timestamptz DEFAULT now()\n'+
    ');\n'+
    'ALTER TABLE va_interets_membres ENABLE ROW LEVEL SECURITY;\n'+
    'CREATE POLICY "va_im_all" ON va_interets_membres\n'+
    '  USING (association_id IN (\n'+
    '    SELECT association_id FROM utilisateurs\n'+
    '    WHERE auth_user_id = auth.uid()\n'+
    '  ));');
}

function rVAHistorique(){
  if(!CA)return;
  var sym=getDevSymbol();
  sb.from('va_interets_membres').select('*').eq('association_id',CA.id).order('annee',{ascending:false}).then(function(r){
    if(r.error){
      sH('va-historique-body','<div class="empty">Aucun historique. Effectuez une clôture de cycle pour générer les fiches d\'intérêts.</div>');
      return;
    }
    var fiches=r.data||[];
    if(!fiches.length){sH('va-historique-body','<div class="empty">Aucun cycle clôturé. Effectuez une clôture depuis le bilan ci-dessus.</div>');return;}
    var cycles={};
    fiches.forEach(function(f){
      var key=(f.cycle_start||'')+'_'+(f.cycle_end||'');
      if(!cycles[key])cycles[key]={start:f.cycle_start,end:f.cycle_end,annee:f.annee,date:f.date_distribution,fiches:[]};
      cycles[key].fiches.push(f);
    });
    sH('va-historique-body',Object.values(cycles).map(function(c){
      var totI=c.fiches.reduce(function(s,f){return s+(+f.montant_interets);},0);
      return '<div style="border:1px solid var(--border);border-radius:12px;padding:14px 16px;margin-bottom:12px">'+
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">'+
        '<div><div style="font-weight:700;font-size:15px">Cycle '+c.annee+' &nbsp;·&nbsp; <span style="font-size:13px;font-weight:400;color:var(--text2)">'+c.start+' → '+c.end+'</span></div>'+
        '<div style="font-size:11px;color:var(--text3);margin-top:2px">Clôturé le '+fdD(c.date)+'</div></div>'+
        '<div style="font-size:20px;font-weight:700;color:#9b72e8">'+fmt(totI)+' '+sym+' distribués</div></div>'+
        '<div class="table-wrap"><table style="font-size:12px">'+
        '<thead><tr><th>Membre</th><th>Dépôt</th><th>Points</th><th>%</th><th>Intérêts perçus</th></tr></thead><tbody>'+
        c.fiches.sort(function(a,b){return b.montant_interets-a.montant_interets;}).map(function(f){
          return '<tr><td>'+mChip(f.membre_id)+'</td>'+
            '<td>'+fmt(f.montant_depose)+' '+sym+'</td>'+
            '<td>'+f.points+'</td>'+
            '<td>'+f.pct_points+'%</td>'+
            '<td style="font-weight:700;color:#9b72e8">'+fmt(f.montant_interets)+' '+sym+'</td></tr>';
        }).join('')+
        '</tbody></table></div></div>';
    }).join(''));
  });
}

function exportVABilan(start,end){
  var sym=getDevSymbol();
  var rows=[['Membre','Depots cycle','Points','% des points','Interets gagnes ('+sym+')']];
  document.querySelectorAll('#va-bilan-tbody tr').forEach(function(tr){
    var tds=tr.querySelectorAll('td');
    if(tds.length>=5)rows.push([tds[0].textContent.trim(),tds[1].textContent.trim(),tds[2].textContent.trim(),tds[3].textContent.trim(),tds[4].textContent.trim()]);
  });
  var csv=rows.map(function(r){return r.map(function(v){return '"'+v.replace(/"/g,'""')+'"';}).join(',');}).join('\r\n');
  var a=document.createElement('a');a.href='data:text/csv;charset=utf-8,'+encodeURIComponent(csv);a.download='vente-argent-bilan-'+(start||'')+'-'+(end||'')+'.csv';a.click();
}

// ── RETRAIT FOND ────────────────────────────────────────────────
function prvVARetrait(){
  var mid=gV('va-ret-membre'),mt=+(document.getElementById('va-ret-mt')||{}).value||0;
  var sym=getDevSymbol();
  if(!mid){sH('va-ret-solde','--');sH('va-ret-preview','');return;}
  Promise.all([
    sb.from('va_depots').select('montant').eq('association_id',CA.id).eq('membre_id',mid),
    sb.from('va_retraits').select('montant').eq('association_id',CA.id).eq('membre_id',mid),
    sb.from('va_prets').select('capital').eq('association_id',CA.id).eq('emprunteur_id',mid).eq('statut','en cours')
  ]).then(function(rs){
    var totDep=(rs[0].data||[]).reduce(function(s,d){return s+(+d.montant);},0);
    var totRet=(rs[1].data||[]).reduce(function(s,r){return s+(+r.montant);},0);
    var totPret=(rs[2].data||[]).reduce(function(s,p){return s+(+p.capital);},0);
    var solde=+(totDep-totRet).toFixed(2);
    var dispo=+(solde-totPret).toFixed(2);
    var se=document.getElementById('va-ret-solde');
    if(se)se.innerHTML='Solde: <span style="color:var(--green)">'+fmt(solde)+' '+sym+'</span> | Disponible (hors prets): <span style="color:'+(dispo>=0?'var(--green)':'var(--red)')+'">'+fmt(dispo)+' '+sym+'</span>';
    if(mt>0){var ok=mt<=dispo;sH('va-ret-preview','<div class="alert '+(ok?'alert-info':'alert-error')+'">'+(ok?'Retrait de '+fmt(mt)+' '+sym+' autorise. Solde apres: '+fmt(+(dispo-mt).toFixed(2))+' '+sym:'Montant trop eleve. Max: '+fmt(dispo)+' '+sym)+'</div>');}
    else sH('va-ret-preview','');
  }).catch(function(){var se=document.getElementById('va-ret-solde');if(se)se.textContent='Creez la table va_retraits.';});
}
function addVARetrait(){
  if(!CA)return;
  var mid=gV('va-ret-membre'),mt=+document.getElementById('va-ret-mt').value,dt=(document.getElementById('va-ret-dt')||{}).value||td(),mo=gV('va-ret-mo');
  var sym=getDevSymbol();
  if(!mid||!mt||!dt){alert('Tous les champs sont requis.');return;}
  if(mt<=0){alert('Le montant doit etre positif.');return;}
  if(!confirm('Confirmer le retrait de '+fmt(mt)+' '+sym+' pour '+mNm(mid)+' ?\nCette operation est irreversible.'))return;
  Promise.all([
    sb.from('va_depots').select('montant').eq('association_id',CA.id).eq('membre_id',mid),
    sb.from('va_retraits').select('montant').eq('association_id',CA.id).eq('membre_id',mid),
    sb.from('va_prets').select('capital').eq('association_id',CA.id).eq('emprunteur_id',mid).eq('statut','en cours')
  ]).then(function(rs){
    var totDep=(rs[0].data||[]).reduce(function(s,d){return s+(+d.montant);},0);
    var totRet=(rs[1].data||[]).reduce(function(s,r){return s+(+r.montant);},0);
    var totPret=(rs[2].data||[]).reduce(function(s,p){return s+(+p.capital);},0);
    var dispo=+(totDep-totRet-totPret).toFixed(2);
    if(mt>dispo){alert('Montant trop eleve. Disponible: '+fmt(dispo)+' '+sym);return;}
    sb.from('va_retraits').insert({association_id:CA.id,membre_id:mid,montant:mt,date_retrait:dt,motif:mo||null}).then(function(r){
      if(r.error){toastErr('Erreur: '+r.error.message);return;}
      alerterCommissaire('Retrait Vente Argent',mt,mid,mo||'');
      document.getElementById('va-ret-mt').value='';sH('va-ret-preview','');G('vente-fond');
    });
  }).catch(function(){alert('Erreur verification solde.');});
}

function calcRetard(montantBase,joursRetard){
  var taux=+((CA&&CA.taux_retard)||2);
  var grace=+((CA&&CA.grace_retard)||7);
  if(joursRetard<=grace)return 0;
  return +(montantBase*(taux/100)*((joursRetard-grace)/30)).toFixed(2);
}
function getRetardInfo(echeance,montantBase){
  var today=new Date(td()),ech=new Date(echeance);
  if(today<=ech)return{retard:false,jours:0,interet:0};
  var jours=Math.ceil((today-ech)/(1000*86400));
  return{retard:true,jours:jours,interet:calcRetard(montantBase,jours)};
}
function rPIRetards(){
  if(!CA)return;
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"EUR";
  sb.from("prets_interets").select("*").eq("association_id",CA.id).eq("statut","en cours").then(function(r){
    var prets=r.data||[];
    var tbody=E("pi-remb-tbody");if(!tbody)return;
    tbody.innerHTML="";
    if(!prets.length){tbody.innerHTML="<tr><td colspan=\"8\"><div class=\"empty\">Aucun pret en cours</div></td></tr>";return;}
    var totRetards=0;
    prets.forEach(function(p){
      var base=(CA.base_retard==="capital")?p.capital:p.total_du;
      var ri=getRetardInfo(p.date_echeance,base);
      var mens=+(p.total_du/p.duree_mois).toFixed(2);
      if(ri.retard)totRetards+=ri.interet;
      var tr=document.createElement("tr");
      tr.innerHTML="<td>"+mNm(p.beneficiaire_id)+"</td>"
        +"<td>"+fmt(mens)+" "+sym+"</td>"
        +"<td style=\"color:"+(ri.retard?"var(--red)":"var(--text)")+"\">"
        +fdD(p.date_echeance)+(ri.retard?" <span style=\"font-size:10px;background:var(--red);color:#fff;padding:1px 5px;border-radius:4px\">+"+ri.jours+"j</span>":"")
        +"</td>"
        +"<td>"+fmt(p.capital)+" "+sym+"</td>"
        +"<td>"+fmt(p.interets)+" "+sym+"</td>"
        +(ri.retard?"<td style=\"color:var(--red);font-weight:600\">+"+fmt(ri.interet)+" "+sym+"</td>":"<td style=\"color:var(--text3)\">--</td>")
        +"<td style=\"font-weight:600;color:"+(ri.retard?"var(--red)":"var(--text)")+"\">"+(ri.retard?fmt(+(p.total_du+ri.interet).toFixed(2))+" "+sym:"En cours")+"</td>"
        +"<td style=\"display:flex;gap:5px\"></td>";
      var btnTd=tr.cells[7];
      var btn=document.createElement("button");
      btn.className="btn btn-secondary btn-sm";btn.style.color="var(--green)";
      btn.textContent=ri.retard?"Regulariser":"Cloturer";
      (function(pid,pret,retardInfo){
        btn.onclick=function(){
          var sym2=(typeof getDevSymbol==="function")?getDevSymbol():"EUR";
          var msg="Cloturer le pret de "+mNm(pret.beneficiaire_id)+"?";
          if(retardInfo.retard)msg+="\n\nRetard: "+retardInfo.jours+" jours\nInteret de retard: "+fmt(retardInfo.interet)+" "+getSym()+"\nTotal du: "+fmt(+(pret.total_du+retardInfo.interet).toFixed(2))+" "+sym2;
          if(!confirm(msg))return;
          var upd={statut:"rembourse"};
          if(retardInfo.retard)upd.interet_retard=retardInfo.interet;
          sb.from("prets_interets").update(upd).eq("id",pid).then(function(){rPIRetards();});
        };
      })(p.id,p,ri);
      btnTd.appendChild(btn);tbody.appendChild(tr);
    });
    var al=E("pi-retard-alert");
    if(al&&totRetards>0)al.innerHTML="<div class=\"alert alert-error\" style=\"margin-bottom:14px\">Interets de retard cumules : <strong>"+fmt(totRetards)+" "+sym+"</strong></div>";
    else if(al)al.innerHTML="";
  });
}


// ================================================================
// RESET ALL DATA
// ================================================================
function resetAllData(){
  if(!CA)return;
  var step1=confirm("⚠️ ATTENTION — Remettre à zéro TOUTES les données ?\n\nCela supprimera définitivement :\n• Tous les membres\n• Toutes les cotisations & adhésions\n• Toutes les réunions\n• Tous les retards & amendes\n• Toutes les enveloppes\n• Tous les projets\n• Tous les fonds\n• Toutes les sorties de caisse\n\nL'association elle-même et sa configuration seront conservées.\n\nCette action est IRRÉVERSIBLE.");
  if(!step1)return;
  var step2=confirm("Dernière confirmation : supprimer toutes les données de \""+CA.nom+"\" ?");
  if(!step2)return;
  var aid=CA.id;
  var tables=["remboursements","projets_participants","projets","prets","prets_interets","dons","cotisations","adhesions","retards","amendes","reunions","sorties_caisse","virements_cotisation","fonds_adhesion","caisse_operations","caisses_perso","membres","va_prets","va_depots","va_retraits"];
  var ps=tables.map(function(tb){
    return sb.from(tb).delete().eq("association_id",aid).then(function(){});
  });
  Promise.all(ps).then(function(){
    MC=[];FC={};
    toastOk("✅ Toutes les données ont été réinitialisées.");
    G("dashboard");
    rDash();
  }).catch(function(e){
    toastErr("Erreur lors de la réinitialisation : "+(e&&e.message?e.message:e));
  });
}

