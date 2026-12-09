// ================================================================
// ÉLECTIONS DU BUREAU
// Candidatures → vote secret depuis l'espace membre (+ voix saisies en séance)
// → clôture (le plus de voix l'emporte) → égalité = nouveau tour entre ex aequo
// → validation : l'ancien bureau est archivé, les élus prennent leur poste.
// Le secret et « une voix par membre » sont garantis par la base (fonctions
// voter_election / saisir_votes_seance / resultats_election, bulletins illisibles).
// Votants et candidats : membres actifs. Un candidat = un seul poste par élection.
// ================================================================
var ELEC_POSTES_STD=[['president','Président(e)'],['tresorier','Trésorier(e)'],['secretaire','Secrétaire'],['commissaire','Commissaire aux comptes'],['censeur','Censeur']];
var ELEC_STATUTS={
  candidatures:['📝 Candidatures ouvertes','badge-blue'],
  vote:['🗳️ Vote en cours','badge-yellow'],
  termine:['🏁 Vote clos','badge-gray'],
  valide:['✅ Résultats appliqués au bureau','badge-green'],
  annule:['Annulée','badge-gray']
};
function peutGererElections(){
  if(window._isSuperAdmin||(CU&&CU.email===SUPERADMIN_EMAIL))return true;
  if(!isAdmin())return false;
  var r=window._roleInBureau;
  return !r||r==='president'||r==='secretaire';
}
function _elecCharger(aid){
  return sb.from('elections').select('*').eq('association_id',aid).neq('statut','annule').order('created_at',{ascending:false}).then(function(re){
    var els=re.data||[];
    if(!els.length)return {els:[],postes:[],cands:[],emarg:[],res:{}};
    var ids=els.map(function(e){return e.id;});
    return Promise.all([
      sb.from('election_postes').select('*').in('election_id',ids).order('ordre',{ascending:true}),
      sb.from('election_candidats').select('*').in('election_id',ids).order('created_at',{ascending:true}),
      sb.from('election_emargements').select('poste_id,tour,membre_id,mode').eq('association_id',aid)
    ].concat(els.map(function(e){return sb.rpc('resultats_election',{p_election_id:e.id});}))).then(function(rs){
      var res={};
      els.forEach(function(e,i){res[e.id]=rs[3+i].data||[];});
      return {els:els,postes:rs[0].data||[],cands:rs[1].data||[],emarg:rs[2].data||[],res:res};
    });
  });
}
function _elecVoix(D,e,p,t,candId){
  return (D.res[e.id]||[]).filter(function(r){return r.poste_id===p.id&&+r.tour===t&&(r.candidat_id||null)===(candId||null);})
    .reduce(function(s,r){return s+(+r.voix||0);},0);
}
// Résultats des tours terminés d'un poste (barres)
function _elecResultatsHtml(D,e,p){
  var dernier=p.statut==='ouvert'?p.tour-1:p.tour;
  if(dernier<1)return '';
  var h='';
  for(var t=1;t<=dernier;t++){
    var cands=D.cands.filter(function(c){return c.poste_id===p.id&&c.statut==='valide'&&c.tour_max>=t;});
    var lignes=cands.map(function(c){return {nom:mNm(c.membre_id),v:_elecVoix(D,e,p,t,c.id)};});
    var blanc=_elecVoix(D,e,p,t,null);
    var total=lignes.reduce(function(s,x){return s+x.v;},0)+blanc;
    var max=Math.max.apply(null,lignes.map(function(x){return x.v;}).concat([0]));
    lignes.sort(function(a,b){return b.v-a.v;});
    h+='<div style="margin-top:6px">'+(dernier>1?'<div style="font-size:11px;color:var(--text3);margin-bottom:2px">Tour '+t+'</div>':'')+
      lignes.map(function(x){
        var pc=total?Math.round(x.v/total*100):0;
        return '<div style="display:flex;align-items:center;gap:8px;font-size:12px;margin:3px 0">'+
          '<span style="width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'+(x.v===max&&max>0?'font-weight:700':'')+'">'+esc(x.nom)+'</span>'+
          '<span style="flex:1;background:var(--bg3);border-radius:4px;height:8px;overflow:hidden"><span style="display:block;height:8px;width:'+pc+'%;background:var(--accent)"></span></span>'+
          '<span style="width:70px;text-align:right">'+x.v+' voix</span></div>';
      }).join('')+
      '<div style="font-size:11px;color:var(--text3)">'+total+' votant(s)'+(blanc?' · '+blanc+' blanc(s)':'')+'</div></div>';
  }
  return h;
}
function _elecEmailTous(sujet,template,data,filtre){
  if(!CA)return 0;
  var n=0;
  MC.filter(function(m){return m.statut==='actif'&&m.email&&(!filtre||filtre(m));}).forEach(function(m){
    n++;
    envoyerEmail(m.email,sujet,template,Object.assign({assoc:CA.nom,membre:m.prenom},data||{}));
  });
  return n;
}

// ── Administration (Membres → Bureau → Élections) ────────────────
function rElections(){
  var z=E('elections-zone');if(!z||!CA)return;
  var g=peutGererElections();
  var b=E('elec-btn-nouvelle');if(b)b.style.display=g?'':'none';
  z.innerHTML='<div class="empty" style="font-size:12px">Chargement…</div>';
  _elecCharger(CA.id).then(function(D){
    window._elecD=D;
    if(!D.els.length){z.innerHTML='<div class="empty">Aucune élection'+(g?' — cliquez sur « + Nouvelle élection ».':'.')+'</div>';return;}
    z.innerHTML=D.els.map(function(e){return _elecCarteAdmin(e,D,g);}).join('');
  });
}
function _elecBtn(fn,arg,label,style){
  var cls=style==='primary'?'btn btn-primary btn-sm':(style==='d'?'btn btn-d btn-sm':'btn btn-secondary btn-sm');
  return '<button class="'+cls+'" style="width:auto" onclick="'+fn+'(\''+arg+'\')">'+label+'</button>';
}
function _elecCarteAdmin(e,D,g){
  var st=ELEC_STATUTS[e.statut]||[e.statut,'badge-gray'];
  var postes=D.postes.filter(function(p){return p.election_id===e.id;});
  var nbActifs=MC.filter(function(m){return m.statut==='actif';}).length;
  var h='<div style="border:1px solid var(--border);border-radius:12px;padding:14px;margin-bottom:12px">'+
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px"><strong>'+esc(e.titre)+'</strong><span class="badge '+st[1]+'">'+st[0]+'</span></div>'+
    '<div style="font-size:12px;color:var(--text3);margin-bottom:10px">'+
      (e.date_fin_candidatures?'Candidatures jusqu\'au '+fdD(e.date_fin_candidatures):'')+
      (e.date_fin_vote?' · Vote jusqu\'au '+fdD(e.date_fin_vote):'')+
      (e.valide_le?' · Appliquée le '+fdD(String(e.valide_le).slice(0,10)):'')+'</div>';
  postes.forEach(function(p){h+=_elecPosteAdmin(e,p,D,g,nbActifs);});
  if(g){
    var a=[];
    if(e.statut==='candidatures'){a.push(_elecBtn('elecOuvrirVote',e.id,'🗳️ Ouvrir le vote','primary'));}
    if(e.statut==='vote'){a.push(_elecBtn('elecRelancer',e.id,'📣 Relancer les non-votants'));a.push(_elecBtn('elecCloturer',e.id,'🏁 Clôturer le vote','primary'));}
    if(e.statut==='termine'&&!postes.some(function(p){return p.statut==='egalite';})){a.push(_elecBtn('elecAppliquer',e.id,'✅ Valider et appliquer au bureau','primary'));}
    if(e.statut!=='valide'){a.push(_elecBtn('elecAnnuler',e.id,'Annuler l\'élection','d'));}
    if(a.length)h+='<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">'+a.join('')+'</div>';
  }
  return h+'</div>';
}
function _elecPosteAdmin(e,p,D,g,nbActifs){
  var cands=D.cands.filter(function(c){return c.poste_id===p.id;});
  var votants=D.emarg.filter(function(x){return x.poste_id===p.id&&+x.tour===p.tour;}).length;
  var stP={
    ouvert:'',
    elu:'<span class="badge badge-green">Élu(e) : '+esc(mNm(p.elu_membre_id))+'</span>',
    egalite:'<span class="badge badge-red">Égalité — nouveau tour à lancer</span>',
    sans_candidat:'<span class="badge badge-gray">Aucun candidat — poste inchangé</span>'
  }[p.statut]||'';
  var stC={propose:['En attente','badge-yellow'],valide:['Validé','badge-green'],refuse:['Refusé','badge-gray']};
  var h='<div style="background:var(--bg3);border-radius:10px;padding:10px 12px;margin-bottom:8px">'+
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><strong style="font-size:13px">'+esc(p.poste_libelle)+(p.tour>1?' · Tour '+p.tour:'')+'</strong>'+stP+'</div>';
  if(cands.length){
    h+='<div style="margin-top:6px">'+cands.map(function(c){
      var s=stC[c.statut]||[c.statut,'badge-gray'];
      var elimine=c.statut==='valide'&&c.tour_max<p.tour;
      var act='';
      if(g&&e.statut==='candidatures'){
        if(c.statut!=='valide')act+=' '+_elecBtn('elecStatutCand',c.id+'\',\'valide','Valider');
        if(c.statut!=='refuse')act+=' '+_elecBtn('elecStatutCand',c.id+'\',\'refuse','Refuser','d');
      }
      return '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;padding:3px 0">'+
        '<span>'+esc(mNm(c.membre_id))+'</span><span class="badge '+s[1]+'" style="font-size:10px">'+s[0]+'</span>'+
        (elimine?'<span style="color:var(--text3);font-size:11px">(éliminé au tour '+c.tour_max+')</span>':'')+
        (c.message?'<span style="color:var(--text3);font-style:italic">« '+esc(c.message)+' »</span>':'')+act+'</div>';
    }).join('')+'</div>';
  }else{
    h+='<div style="font-size:12px;color:var(--text3);margin-top:4px">Aucun candidat pour le moment.</div>';
  }
  if(g&&e.statut==='candidatures'){
    var deja=D.cands.filter(function(c){return c.election_id===e.id;}).map(function(c){return c.membre_id;});
    var dispo=MC.filter(function(m){return m.statut==='actif'&&deja.indexOf(m.id)<0;});
    if(dispo.length)h+='<div style="display:flex;gap:6px;margin-top:6px"><select id="elec-add-'+p.id+'" style="flex:1;font-size:12px"><option value="">— Inscrire un candidat —</option>'+
      dispo.map(function(m){return '<option value="'+m.id+'">'+esc(m.prenom+' '+m.nom)+'</option>';}).join('')+'</select>'+
      _elecBtn('elecAjouterCand',p.id,'+ Inscrire')+'</div>';
  }
  if(e.statut==='vote'&&p.statut==='ouvert'){
    h+='<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:8px;font-size:12px">'+
      '<span>Participation : <strong>'+votants+'</strong> / '+nbActifs+' membres actifs</span>'+
      (g?_elecBtn('elecSeance',p.id,'🧾 Ajouter des voix en séance'):'')+'</div>';
  }
  h+=_elecResultatsHtml(D,e,p);
  if(g&&p.statut==='egalite')h+='<div style="margin-top:8px">'+_elecBtn('elecNouveauTour',p.id,'🔁 Lancer un nouveau tour entre les ex aequo','primary')+'</div>';
  return h+'</div>';
}
function elecToggleForm(){
  var f=E('elec-form');if(!f)return;
  var ouvrir=f.style.display==='none';
  f.style.display=ouvrir?'':'none';
  if(!ouvrir)return;
  if(E('elec-titre')&&!E('elec-titre').value)E('elec-titre').value='Élection du bureau '+new Date().getFullYear();
  var b=getBureau()||{};
  var liste=ELEC_POSTES_STD.map(function(x){return {cle:x[0],lib:x[1]};})
    .concat(_postesValides(b.autres).map(function(x){return {cle:'autre',lib:x.poste};}));
  sH('elec-postes',liste.map(function(x){
    return '<label style="display:flex;align-items:center;gap:6px;font-weight:400;margin:0;padding:5px 10px;background:var(--bg3);border-radius:8px;cursor:pointer">'+
      '<input type="checkbox" class="elec-poste-cb" data-cle="'+x.cle+'" data-lib="'+esc(x.lib)+'" checked style="width:auto"> '+esc(x.lib)+'</label>';
  }).join(''));
  var d=new Date();d.setDate(d.getDate()+7);
  if(E('elec-fin-cand')&&!E('elec-fin-cand').value)E('elec-fin-cand').value=d.toISOString().slice(0,10);
  d.setDate(d.getDate()+7);
  if(E('elec-fin-vote')&&!E('elec-fin-vote').value)E('elec-fin-vote').value=d.toISOString().slice(0,10);
}
function elecCreer(){
  if(!CA||!peutGererElections()){toastErr('Réservé au président et au secrétaire.');return;}
  var titre=gV('elec-titre');
  var postes=[],vus={};
  document.querySelectorAll('.elec-poste-cb:checked').forEach(function(cb){postes.push({cle:cb.dataset.cle,lib:cb.dataset.lib});});
  gV('elec-postes-libres').split(',').map(function(x){return x.trim();}).filter(Boolean).forEach(function(l){postes.push({cle:'autre',lib:l.slice(0,60)});});
  postes=postes.filter(function(x){var k=x.lib.toLowerCase();if(vus[k])return false;vus[k]=1;return true;});
  var fc=(E('elec-fin-cand')||{}).value,fv=(E('elec-fin-vote')||{}).value;
  if(!titre){toastWarn('Donnez un titre à l\'élection.');return;}
  if(!postes.length){toastWarn('Choisissez au moins un poste.');return;}
  if(!fc||!fv){toastWarn('Indiquez les deux dates.');return;}
  if(fv<fc){toastWarn('La fin du vote doit être après la fin des candidatures.');return;}
  if(!confirm('Ouvrir l\'élection « '+titre+' » ?\n\nPostes : '+postes.map(function(x){return x.lib;}).join(', ')+'\nCandidatures jusqu\'au '+fdD(fc)+' · vote jusqu\'au '+fdD(fv)+'\n\nTous les membres actifs seront prévenus par email.'))return;
  sb.from('elections').insert({association_id:CA.id,titre:titre,statut:'candidatures',date_fin_candidatures:fc,date_fin_vote:fv,cree_par_nom:_nomActeur()}).select().single().then(function(r){
    if(r.error){toastErr('Erreur : '+r.error.message);return;}
    var eid=r.data.id;
    return sb.from('election_postes').insert(postes.map(function(x,i){return {election_id:eid,association_id:CA.id,poste_cle:x.cle,poste_libelle:x.lib,ordre:i};})).then(function(rp){
      if(rp.error){toastErr('Erreur postes : '+rp.error.message);return;}
      var n=_elecEmailTous('🗳️ Élections — candidatures ouvertes — '+CA.nom,'election_candidatures',{titre:titre,postes:postes.map(function(x){return x.lib;}).join(', '),date:fdD(fc)});
      toastOk('Élection ouverte aux candidatures'+(n?' — '+n+' membre(s) prévenu(s)':'')+'.');
      E('elec-form').style.display='none';E('elec-titre').value='';E('elec-postes-libres').value='';
      rElections();
    });
  });
}
function elecStatutCand(cid,statut){
  sb.from('election_candidats').update({statut:statut}).eq('id',cid).eq('association_id',CA.id).select('id').then(function(r){
    if(r.error||!(r.data||[]).length){toastErr('Modification refusée'+(r.error?' : '+r.error.message:''));return;}
    rElections();
  });
}
function elecAjouterCand(pid){
  var D=window._elecD||{};var p=(D.postes||[]).find(function(x){return x.id===pid;});
  var mid=gV('elec-add-'+pid);
  if(!p||!mid){toastWarn('Choisissez un membre.');return;}
  sb.from('election_candidats').insert({election_id:p.election_id,poste_id:pid,association_id:CA.id,membre_id:mid,statut:'valide'}).then(function(r){
    if(r.error){toastErr(/unique|duplicate/i.test(r.error.message)?'Ce membre est déjà candidat dans cette élection (un seul poste par candidat).':'Erreur : '+r.error.message);return;}
    toastOk(mNm(mid)+' inscrit(e) comme candidat(e).');rElections();
  });
}
function elecOuvrirVote(eid){
  var D=window._elecD||{};var e=(D.els||[]).find(function(x){return x.id===eid;});if(!e)return;
  var postes=D.postes.filter(function(p){return p.election_id===eid;});
  var sans=postes.filter(function(p){return !D.cands.some(function(c){return c.poste_id===p.id&&c.statut==='valide';});});
  var enAttente=D.cands.filter(function(c){return c.election_id===eid&&c.statut==='propose';});
  if(sans.length===postes.length){alert('Aucun candidat validé : impossible d\'ouvrir le vote.');return;}
  var fv=prompt('Ouvrir le vote ?\n'+
    (enAttente.length?'\n⚠ '+enAttente.length+' candidature(s) encore « en attente » ne seront PAS sur le bulletin.':'')+
    (sans.length?'\n⚠ Sans candidat validé (poste inchangé) : '+sans.map(function(p){return p.poste_libelle;}).join(', '):'')+
    '\n\nDate de fin du vote (AAAA-MM-JJ) :',e.date_fin_vote||td());
  if(!fv)return;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(fv)||fv<td()){alert('Date invalide (format AAAA-MM-JJ, aujourd\'hui ou plus tard).');return;}
  Promise.all(sans.map(function(p){return sb.from('election_postes').update({statut:'sans_candidat'}).eq('id',p.id);})).then(function(){
    return sb.from('elections').update({statut:'vote',date_fin_vote:fv}).eq('id',eid).eq('association_id',CA.id);
  }).then(function(r){
    if(r&&r.error){toastErr('Erreur : '+r.error.message);return;}
    var n=_elecEmailTous('🗳️ Élections — le vote est ouvert — '+CA.nom,'election_vote',{titre:e.titre,date:fdD(fv)});
    toastOk('Vote ouvert'+(n?' — '+n+' membre(s) prévenu(s)':'')+'.');rElections();
  });
}
function elecRelancer(eid){
  var D=window._elecD||{};var e=(D.els||[]).find(function(x){return x.id===eid;});if(!e)return;
  var ouverts=D.postes.filter(function(p){return p.election_id===eid&&p.statut==='ouvert';});
  var aRelancer=function(m){return ouverts.some(function(p){return !D.emarg.some(function(x){return x.poste_id===p.id&&+x.tour===p.tour&&x.membre_id===m.id;});});};
  var nb=MC.filter(function(m){return m.statut==='actif'&&m.email&&aRelancer(m);}).length;
  if(!nb){toastOk('Tous les membres joignables ont déjà voté.');return;}
  if(!confirm('Envoyer un rappel par email aux '+nb+' membre(s) qui n\'ont pas encore voté ?'))return;
  _elecEmailTous('⏰ Élections — pensez à voter — '+CA.nom,'election_vote',{titre:e.titre,date:fdD(e.date_fin_vote),rappel:'1'},aRelancer);
  toastOk('Rappel envoyé à '+nb+' membre(s).');
}
function elecCloturer(eid){
  var D=window._elecD||{};var e=(D.els||[]).find(function(x){return x.id===eid;});if(!e)return;
  if(!confirm('Clôturer le vote « '+e.titre+' » ?\n\nPlus personne ne pourra voter. Les résultats seront calculés : le candidat qui a le plus de voix est élu ; en cas d\'égalité, vous pourrez lancer un nouveau tour.'))return;
  sb.rpc('cloturer_vote_election',{p_election_id:eid}).then(function(r){
    if(r.error){toastErr('Erreur : '+r.error.message);return;}
    toastOk('Vote clôturé — résultats calculés.');rElections();
  });
}
function elecNouveauTour(pid){
  var D=window._elecD||{};var p=(D.postes||[]).find(function(x){return x.id===pid;});if(!p)return;
  var d=new Date();d.setDate(d.getDate()+7);
  var fv=prompt('Nouveau tour pour « '+p.poste_libelle+' » entre les candidats à égalité.\n\nDate de fin du vote (AAAA-MM-JJ) :',d.toISOString().slice(0,10));
  if(!fv)return;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(fv)||fv<td()){alert('Date invalide (format AAAA-MM-JJ, aujourd\'hui ou plus tard).');return;}
  sb.rpc('nouveau_tour_election',{p_poste_id:pid,p_date_fin:fv}).then(function(r){
    if(r.error){toastErr('Erreur : '+r.error.message);return;}
    var e=(D.els||[]).find(function(x){return x.id===p.election_id;})||{};
    _elecEmailTous('🗳️ Élections — nouveau tour : '+p.poste_libelle+' — '+CA.nom,'election_vote',{titre:(e.titre||'')+' — '+p.poste_libelle+' (tour '+r.data+')',date:fdD(fv)});
    toastOk('Tour '+r.data+' ouvert pour « '+p.poste_libelle+' ».');rElections();
  });
}
// Voix papier saisies en séance : on coche les votants présents (ils ne pourront
// plus voter en ligne) et on reporte le décompte des bulletins ; le total doit correspondre.
function elecSeance(pid){
  var D=window._elecD||{};var p=(D.postes||[]).find(function(x){return x.id===pid;});if(!p)return;
  var cands=D.cands.filter(function(c){return c.poste_id===pid&&c.statut==='valide'&&c.tour_max>=p.tour;});
  var dejaIds=D.emarg.filter(function(x){return x.poste_id===pid&&+x.tour===p.tour;}).map(function(x){return x.membre_id;});
  var dispo=MC.filter(function(m){return m.statut==='actif'&&dejaIds.indexOf(m.id)<0;});
  var o=document.createElement('div');o.id='elec-seance-overlay';
  o.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
  o.innerHTML='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:22px;max-width:560px;width:100%;max-height:88vh;overflow-y:auto">'+
    '<div style="font-size:16px;font-weight:700;margin-bottom:4px">🧾 Voix en séance — '+esc(p.poste_libelle)+(p.tour>1?' (tour '+p.tour+')':'')+'</div>'+
    '<div style="font-size:12px;color:var(--text2);margin-bottom:12px">1. Cochez les membres présents qui ont voté sur papier (ceux qui ont déjà voté en ligne n\'apparaissent pas). 2. Reportez le nombre de bulletins pour chaque candidat. Le total doit être égal au nombre de votants cochés.</div>'+
    (dispo.length?'<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:5px;max-height:200px;overflow-y:auto;margin-bottom:12px">'+
      dispo.map(function(m){return '<label style="display:flex;align-items:center;gap:6px;font-size:12px;padding:5px 8px;background:var(--bg3);border-radius:7px;cursor:pointer;margin:0;font-weight:400"><input type="checkbox" class="elec-sea-m" value="'+m.id+'" style="width:auto"> '+esc(m.prenom+' '+m.nom)+'</label>';}).join('')+'</div>'
      :'<div class="empty" style="margin-bottom:12px">Tous les membres actifs ont déjà voté pour ce poste.</div>')+
    cands.map(function(c){return '<div style="display:flex;align-items:center;gap:10px;margin-bottom:6px"><span style="flex:1;font-size:13px">'+esc(mNm(c.membre_id))+'</span><input type="number" min="0" step="1" value="0" class="elec-sea-v" data-cid="'+c.id+'" style="width:90px"></div>';}).join('')+
    '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><span style="flex:1;font-size:13px;color:var(--text2)">Vote blanc</span><input type="number" min="0" step="1" value="0" class="elec-sea-v" data-cid="blanc" style="width:90px"></div>'+
    '<div id="elec-sea-total" style="font-size:12px;margin-bottom:12px"></div>'+
    '<div style="display:flex;gap:10px"><button id="elec-sea-ok" class="btn btn-primary" style="flex:1">Enregistrer les voix</button><button id="elec-sea-x" class="btn btn-secondary" style="width:auto">Annuler</button></div></div>';
  document.body.appendChild(o);
  function calc(){
    var nbM=o.querySelectorAll('.elec-sea-m:checked').length,tot=0;
    o.querySelectorAll('.elec-sea-v').forEach(function(i){tot+=Math.max(0,parseInt(i.value,10)||0);});
    var el=o.querySelector('#elec-sea-total');
    el.innerHTML='Votants cochés : <strong>'+nbM+'</strong> · Bulletins saisis : <strong>'+tot+'</strong> '+(nbM&&nbM===tot?'<span style="color:var(--green)">✓</span>':'<span style="color:var(--red)">(doivent être égaux)</span>');
    return {nbM:nbM,tot:tot};
  }
  o.addEventListener('input',calc);o.addEventListener('change',calc);calc();
  o.querySelector('#elec-sea-x').addEventListener('click',function(){o.remove();});
  o.querySelector('#elec-sea-ok').addEventListener('click',function(){
    var c=calc();
    if(!c.nbM||c.nbM!==c.tot){alert('Le nombre de bulletins doit être égal au nombre de votants cochés.');return;}
    var membres=Array.from(o.querySelectorAll('.elec-sea-m:checked')).map(function(i){return i.value;});
    var voix={};o.querySelectorAll('.elec-sea-v').forEach(function(i){var n=Math.max(0,parseInt(i.value,10)||0);if(n)voix[i.dataset.cid]=n;});
    if(!confirm('Enregistrer '+c.tot+' voix en séance pour « '+p.poste_libelle+' » ?\nLes '+c.nbM+' membres cochés ne pourront plus voter en ligne pour ce poste.'))return;
    sb.rpc('saisir_votes_seance',{p_poste_id:pid,p_membres:membres,p_voix:voix}).then(function(r){
      if(r.error){toastErr('Erreur : '+r.error.message);return;}
      o.remove();toastOk(r.data+' voix enregistrée(s) en séance.');rElections();
    });
  });
}
function elecAnnuler(eid){
  if(!confirm('Annuler cette élection ?\n\nElle disparaîtra de la liste et des espaces membres. Les votes déjà exprimés ne compteront pas.'))return;
  sb.from('elections').update({statut:'annule'}).eq('id',eid).eq('association_id',CA.id).then(function(r){
    if(r.error){toastErr('Erreur : '+r.error.message);return;}
    toastOk('Élection annulée.');rElections();
  });
}
// Validation : l'ancien bureau est archivé, les élus prennent leur poste
// (postes non soumis à l'élection ou sans candidat : inchangés).
function elecAppliquer(eid){
  if(!peutGererElections()){toastErr('Réservé au président et au secrétaire.');return;}
  var D=window._elecD||{};var e=(D.els||[]).find(function(x){return x.id===eid;});if(!e)return;
  var postes=D.postes.filter(function(p){return p.election_id===eid&&p.statut==='elu'&&p.elu_membre_id;});
  if(!postes.length){alert('Aucun élu à appliquer.');return;}
  var anc=getBureau()||{};
  var nb={president:anc.president||'',tresorier:anc.tresorier||'',secretaire:anc.secretaire||'',commissaire:anc.commissaire||'',censeur:anc.censeur||'',autres:_postesValides(anc.autres).slice()};
  postes.forEach(function(p){
    if(p.poste_cle!=='autre'){nb[p.poste_cle]=p.elu_membre_id;return;}
    var i=nb.autres.findIndex(function(x){return x.poste.toLowerCase()===p.poste_libelle.toLowerCase();});
    if(i>=0)nb.autres[i]={poste:nb.autres[i].poste,membre_id:p.elu_membre_id};else nb.autres.push({poste:p.poste_libelle,membre_id:p.elu_membre_id});
  });
  // Un même membre sur deux postes ? (ex. trésorier sortant élu président)
  var occ={};
  ['president','tresorier','secretaire','commissaire','censeur'].forEach(function(k){if(nb[k])(occ[nb[k]]=occ[nb[k]]||[]).push(k);});
  nb.autres.forEach(function(x){(occ[x.membre_id]=occ[x.membre_id]||[]).push(x.poste);});
  var doubles=Object.keys(occ).filter(function(m){return occ[m].length>1;}).map(function(m){return mNm(m)+' : '+occ[m].join(' + ');});
  var lignes=postes.map(function(p){return p.poste_libelle+' : '+mNm(p.elu_membre_id);});
  if(!confirm('Appliquer les résultats au bureau ?\n\n'+lignes.join('\n')+
    (doubles.length?'\n\n⚠ Membre(s) qui occuperaient plusieurs postes (à corriger ensuite dans « Nommer / Modifier » si besoin) :\n'+doubles.join('\n'):'')+
    '\n\nL\'ancien bureau sera archivé dans l\'historique. Les nouveaux président, trésorier, secrétaire et commissaire recevront leur accès.'))return;
  if(!nb.president){alert('Le bureau doit avoir un président.');return;}
  var dt=td();
  _archiveBureauSB(anc,dt).then(function(){
    return _saveBureauSB(nb.president,nb.tresorier,nb.secretaire,dt,nb.commissaire,nb.censeur,nb.autres);
  }).then(function(r){
    if(r&&r.error){toastErr('Erreur : '+r.error.message);return;}
    _bureauCache={president:nb.president,tresorier:nb.tresorier,secretaire:nb.secretaire,commissaire:nb.commissaire,censeur:nb.censeur,autres:nb.autres,dateDebut:dt};
    try{localStorage.setItem('nkap-bureau',JSON.stringify(_bureauCache));}catch(x){}
    _syncLegacySignataires(nb.president,nb.secretaire);
    _syncBureauSupabase(nb.president,nb.tresorier,nb.secretaire,nb.commissaire);
    return sb.from('elections').update({statut:'valide',valide_le:new Date().toISOString()}).eq('id',eid).eq('association_id',CA.id).then(function(){
      _elecEmailTous('🎉 Élections — résultats — '+CA.nom,'election_resultats',{titre:e.titre,postes:postes.map(function(p){return {poste:p.poste_libelle,elu:mNm(p.elu_membre_id)};})});
      toastOk('Nouveau bureau en place — ancien bureau archivé, résultats envoyés aux membres.');
      _renderBureau(_bureauCache);
    });
  });
}

// ── Espace membre : onglet « Élections » ─────────────────────────
function _mbElectionsInit(){
  var aid=window._mbAid;if(!aid)return;
  _elecCharger(aid).then(function(D){
    var limite=new Date(Date.now()-60*864e5).toISOString();
    D.els=D.els.filter(function(e){return e.statut!=='valide'||(e.valide_le&&e.valide_le>limite);});
    if(!D.els.length)return;
    window._mbElecD=D;
    var mid=window._mbMid;
    var aFaire=D.els.filter(function(e){return e.statut==='vote';}).reduce(function(s,e){
      return s+D.postes.filter(function(p){return p.election_id===e.id&&p.statut==='ouvert'&&!D.emarg.some(function(x){return x.poste_id===p.id&&+x.tour===p.tour&&x.membre_id===mid;});}).length;
    },0);
    var nav=E('mb-tabs-nav'),panelAide=E('mbt-aide');
    if(!nav||!panelAide)return;
    var ancien=E('mbtb-elections');if(ancien)ancien.remove();
    var tmp=document.createElement('div');tmp.innerHTML=_mbTabBtn('elections','🗳️','Élections',aFaire);
    nav.insertBefore(tmp.firstChild,E('mbtb-aide'));
    if(!E('mbt-elections')){
      var panel=document.createElement('div');panel.id='mbt-elections';panel.className='mb-tab-panel';panel.style.display='none';
      panelAide.parentNode.appendChild(panel);
    }
    _mbElecRender();
    if(window._mbActiveTab==='elections')switchMbTab('elections',true);
  });
}
function _mbElecRender(){
  var D=window._mbElecD,mid=window._mbMid,pan=E('mbt-elections');if(!D||!pan)return;
  var actif=(window._mbM||{}).statut==='actif';
  pan.innerHTML=D.els.map(function(e){
    var st=ELEC_STATUTS[e.statut]||[e.statut,'badge-gray'];
    var postes=D.postes.filter(function(p){return p.election_id===e.id;});
    var maCand=D.cands.find(function(c){return c.election_id===e.id&&c.membre_id===mid;});
    var h='<div class="card" style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px"><div class="card-title" style="margin:0">🗳️ '+esc(e.titre)+'</div><span class="badge '+st[1]+'">'+st[0]+'</span></div>';
    if(e.statut==='candidatures'){
      h+='<div style="font-size:12px;color:var(--text2);margin-bottom:10px">Candidatures ouvertes jusqu\'au <strong>'+fdD(e.date_fin_candidatures)+'</strong> · vote jusqu\'au '+fdD(e.date_fin_vote)+'.</div>';
      if(maCand){
        var pc=postes.find(function(p){return p.id===maCand.poste_id;})||{};
        var lib={propose:'en attente de validation par le bureau',valide:'validée',refuse:'refusée par le bureau'}[maCand.statut]||maCand.statut;
        h+='<div class="alert alert-info" style="font-size:13px">Vous êtes candidat(e) au poste <strong>'+esc(pc.poste_libelle||'')+'</strong> — candidature '+lib+'. '+
          '<button class="mb-elec-retirer btn btn-secondary btn-sm" data-id="'+maCand.id+'" style="width:auto;margin-left:6px">Retirer ma candidature</button></div>';
      }else if(actif){
        h+='<div style="background:var(--bg3);border-radius:10px;padding:10px 12px;margin-bottom:10px"><div style="font-size:13px;font-weight:600;margin-bottom:6px">Se porter candidat(e)</div>'+
          '<select id="mb-elec-poste-'+e.id+'" style="width:100%;margin-bottom:6px">'+postes.map(function(p){return '<option value="'+p.id+'">'+esc(p.poste_libelle)+'</option>';}).join('')+'</select>'+
          '<textarea id="mb-elec-msg-'+e.id+'" placeholder="Quelques mots pour les membres (optionnel)" maxlength="300" style="width:100%;height:54px;margin-bottom:6px"></textarea>'+
          '<button class="mb-elec-candidater btn btn-primary btn-sm" data-eid="'+e.id+'" style="width:auto">🙋 Me porter candidat(e)</button>'+
          '<div style="font-size:11px;color:var(--text3);margin-top:4px">Un seul poste par candidat. Le bureau valide les candidatures.</div></div>';
      }
    }
    postes.forEach(function(p){
      var cands=D.cands.filter(function(c){return c.poste_id===p.id&&(c.statut==='valide'||(e.statut==='candidatures'&&c.statut==='propose'));});
      h+='<div style="border-top:1px solid var(--border);padding:10px 0"><div style="font-weight:600;font-size:13px;margin-bottom:4px">'+esc(p.poste_libelle)+(p.tour>1?' · Tour '+p.tour:'')+
        (p.statut==='elu'?' <span class="badge badge-green">Élu(e) : '+esc(mNm(p.elu_membre_id))+'</span>':'')+
        (p.statut==='egalite'?' <span class="badge badge-red">Égalité — un nouveau tour va être organisé</span>':'')+
        (p.statut==='sans_candidat'?' <span class="badge badge-gray">Aucun candidat</span>':'')+'</div>';
      if(e.statut==='candidatures'){
        h+=cands.length?cands.map(function(c){return '<div style="font-size:12px;padding:2px 0">• '+esc(mNm(c.membre_id))+(c.statut==='propose'?' <span style="color:var(--text3)">(en attente)</span>':'')+(c.message?' — <em style="color:var(--text3)">« '+esc(c.message)+' »</em>':'')+'</div>';}).join(''):'<div style="font-size:12px;color:var(--text3)">Aucun candidat pour le moment.</div>';
      }
      if(e.statut==='vote'&&p.statut==='ouvert'){
        var aVote=D.emarg.some(function(x){return x.poste_id===p.id&&+x.tour===p.tour&&x.membre_id===mid;});
        var elig=D.cands.filter(function(c){return c.poste_id===p.id&&c.statut==='valide'&&c.tour_max>=p.tour;});
        if(aVote)h+='<span class="badge badge-green">✓ Vous avez voté (vote secret)</span>';
        else if(!actif)h+='<div style="font-size:12px;color:var(--text3)">Seuls les membres actifs peuvent voter.</div>';
        else h+=elig.map(function(c){return '<label style="display:flex;align-items:flex-start;gap:8px;padding:6px 8px;margin:3px 0;background:var(--bg3);border-radius:8px;cursor:pointer;font-weight:400"><input type="radio" name="mbelec-'+p.id+'" value="'+c.id+'" style="width:auto;margin-top:2px"><span><strong>'+esc(mNm(c.membre_id))+'</strong>'+(c.message?'<br><em style="font-size:11px;color:var(--text3)">« '+esc(c.message)+' »</em>':'')+'</span></label>';}).join('')+
          '<label style="display:flex;align-items:center;gap:8px;padding:6px 8px;margin:3px 0;background:var(--bg3);border-radius:8px;cursor:pointer;font-weight:400;color:var(--text2)"><input type="radio" name="mbelec-'+p.id+'" value="blanc" style="width:auto"> Vote blanc</label>'+
          '<button class="mb-elec-voter btn btn-primary btn-sm" data-pid="'+p.id+'" style="width:auto;margin-top:4px">🗳️ Voter</button>';
      }
      h+=_elecResultatsHtml(D,e,p);
      h+='</div>';
    });
    if(e.statut==='vote')h+='<div style="font-size:11px;color:var(--text3);margin-top:4px">🔒 Vote secret : personne, même le bureau, ne peut voir pour qui vous avez voté. Fin du vote : '+fdD(e.date_fin_vote)+'.</div>';
    return h+'</div>';
  }).join('');
  pan.querySelectorAll('.mb-elec-voter').forEach(function(b){b.onclick=function(){mbElecVoter(b.dataset.pid);};});
  pan.querySelectorAll('.mb-elec-candidater').forEach(function(b){b.onclick=function(){mbElecCandidater(b.dataset.eid);};});
  pan.querySelectorAll('.mb-elec-retirer').forEach(function(b){b.onclick=function(){mbElecRetirer(b.dataset.id);};});
}
function mbElecVoter(pid){
  var D=window._mbElecD||{};var p=(D.postes||[]).find(function(x){return x.id===pid;});if(!p)return;
  var sel=document.querySelector('input[name="mbelec-'+pid+'"]:checked');
  if(!sel){alert('Choisissez un candidat (ou « Vote blanc »).');return;}
  var c=sel.value==='blanc'?null:D.cands.find(function(x){return x.id===sel.value;});
  if(!confirm('Confirmer votre vote pour « '+p.poste_libelle+' » : '+(c?mNm(c.membre_id):'vote blanc')+' ?\n\nLe vote est secret et définitif.'))return;
  sb.rpc('voter_election',{p_poste_id:pid,p_candidat_id:c?c.id:null}).then(function(r){
    if(r.error){toastErr(r.error.message);return;}
    toastOk('✅ Vote enregistré — merci !');_mbElectionsInit();
  });
}
function mbElecCandidater(eid){
  var pid=(E('mb-elec-poste-'+eid)||{}).value,msg=((E('mb-elec-msg-'+eid)||{}).value||'').trim();
  if(!pid)return;
  var D=window._mbElecD||{};var p=(D.postes||[]).find(function(x){return x.id===pid;})||{};
  if(!confirm('Vous porter candidat(e) au poste « '+p.poste_libelle+' » ?'))return;
  sb.from('election_candidats').insert({election_id:eid,poste_id:pid,association_id:window._mbAid,membre_id:window._mbMid,message:msg||null,statut:'propose'}).then(function(r){
    if(r.error){toastErr(/unique|duplicate/i.test(r.error.message)?'Vous êtes déjà candidat(e) dans cette élection.':'Candidature refusée : '+r.error.message);return;}
    toastOk('Candidature envoyée — le bureau doit la valider.');_mbElectionsInit();
  });
}
function mbElecRetirer(cid){
  if(!confirm('Retirer votre candidature ?'))return;
  sb.from('election_candidats').delete().eq('id',cid).select('id').then(function(r){
    if(r.error||!(r.data||[]).length){toastErr('Retrait impossible'+(r.error?' : '+r.error.message:' (les candidatures sont peut-être closes)')+'.');return;}
    toastOk('Candidature retirée.');_mbElectionsInit();
  });
}

function _mbTabBtn(id,icon,label,alertCount){
  var cnt=alertCount&&alertCount>0?'<span style="background:var(--red);color:#fff;border-radius:10px;font-size:9px;font-weight:700;padding:1px 5px;min-width:16px;display:inline-flex;align-items:center;justify-content:center;margin-left:3px">'+alertCount+'</span>':'';
  return '<button onclick="switchMbTab(\''+id+'\')" id="mbtb-'+id+'" '+
    'style="display:flex;align-items:center;gap:4px;padding:10px 13px;border:none;border-bottom:3px solid transparent;background:none;cursor:pointer;font-size:12px;font-weight:600;color:var(--text2);white-space:nowrap;transition:color .15s,border-color .15s">'+
    icon+' '+label+cnt+'</button>';
}

function _mbNavCard(tabId,icon,title,sub){
  return '<button onclick="switchMbTab(\''+tabId+'\')" style="background:var(--bg3);border:1px solid var(--border);border-radius:12px;padding:14px;text-align:left;cursor:pointer;width:100%">'+
    '<div style="font-size:20px;margin-bottom:4px">'+icon+'</div>'+
    '<div style="font-size:13px;font-weight:700;color:var(--text)">'+title+'</div>'+
    '<div style="font-size:11px;color:var(--text3);margin-top:2px">'+sub+'</div></button>';
}

// Filtre les cartes de cycles tontine (onglet Tontine, espace membre) par
// saison, sans re-générer le HTML — simple bascule d'affichage.
function filtrerMbTontine(){
  var sel=E('mbt-tontine-filtre-saison');
  var val=sel?sel.value:'toutes';
  document.querySelectorAll('.mbt-tontine-cycle').forEach(function(card){
    var s=card.getAttribute('data-saison');
    card.style.display=(val==='toutes'||!s||s===val)?'':'none';
  });
}

