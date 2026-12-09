// ================================================================
// VOTES — Décisions soumises au vote des membres (Président/Trésorier-Secrétaire délégués)
// ================================================================
function _currentAdminNom(){return (E('sb-user')&&E('sb-user').textContent)||'Le bureau';}
function _peutGererVotes(){
  // Président, tout compte admin (propriétaire, ou trésorier/secrétaire connecté
  // avec son propre accès admin) et le superadmin plateforme peuvent tous
  // lancer/valider un vote.
  if(window._isSuperAdmin||(CU&&CU.email===SUPERADMIN_EMAIL))return true;
  return isAdmin();
}

function resetVoteForm(){
  if(E('vote-titre'))E('vote-titre').value='';
  if(E('vote-description'))E('vote-description').value='';
  if(E('vote-date-limite'))E('vote-date-limite').value='';
  if(E('vote-majorite'))E('vote-majorite').value='simple';
  if(E('vote-anonyme'))E('vote-anonyme').value='false';
}

function rVotes(){
  if(!CA)return;
  sb.from('votes').select('*').eq('association_id',CA.id).order('created_at',{ascending:false}).then(function(r){
    var votes=r.data||[];
    sH('votes-tbody',votes.length?votes.map(function(v){
      var majLabel=v.type_majorite==='absolue'?'Absolue (100%)':'Simple';
      var statutBadge=v.statut==='valide'?'<span class="badge badge-green">✅ Clôturé</span>':'<span class="badge badge-blue">🟢 Ouvert</span>';
      var resBadge=v.statut!=='valide'?'<span style="color:var(--text3)">--</span>':(v.resultat==='adopte'?'<span class="badge badge-green">✅ Adopté</span>':'<span class="badge badge-red">❌ Rejeté</span>');
      return '<tr><td>'+esc(v.titre)+'</td><td>'+majLabel+'</td><td>'+(v.anonyme?'🔒 Anonyme':'👤 Nominatif')+'</td><td>'+statutBadge+'</td><td>'+resBadge+'</td>'+
        '<td><button class="btn btn-s btn-sm" onclick="voirVote(\''+v.id+'\')">Détail</button></td></tr>';
    }).join(''):'<tr><td colspan="6"><div class="empty">Aucun vote pour le moment</div></td></tr>');
  });
}

function creerVote(){
  if(!CA||!_peutGererVotes()){toastErr('Permission refusée : seul un compte admin (président, trésorier, secrétaire ou superadmin) peut lancer un vote');return;}
  if(window._creerVoteRunning){toastWarn('Enregistrement en cours...');return;}
  var titre=gV('vote-titre');
  if(!titre){alert('Le titre est obligatoire.');return;}
  window._creerVoteRunning=true;
  var btn=E('btn-creer-vote');
  if(btn){btn.disabled=true;btn.textContent='Envoi...';}
  function _restore(){window._creerVoteRunning=false;if(btn){btn.disabled=false;btn.textContent='🗳️ Lancer le vote';}}
  var vote={
    association_id:CA.id,
    titre:titre,
    description:gV('vote-description')||null,
    type_majorite:(E('vote-majorite')||{}).value||'simple',
    anonyme:((E('vote-anonyme')||{}).value==='true'),
    date_limite:gV('vote-date-limite')||null,
    statut:'ouvert',
    cree_par_nom:_currentAdminNom()
  };
  sb.from('votes').insert(vote).select().single().then(function(r){
    if(r.error){toastErr('Erreur : '+r.error.message);_restore();return;}
    toastOk('✅ Vote lancé — les membres sont notifiés');
    notifierNouveauVote(r.data);
    resetVoteForm();
    _restore();
    G('votes-liste');
  }).catch(function(e){toastErr('Erreur : '+(e.message||e));_restore();});
}

function _barreVote(label,n,pct,col){
  return '<div><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px"><span>'+label+'</span><span>'+n+' ('+pct+'%)</span></div>'+
    '<div class="progress" style="height:8px"><div class="progress-bar" style="width:'+pct+'%;background:'+col+'"></div></div></div>';
}

function voirVote(id){
  sb.from('votes').select('*').eq('id',id).eq('association_id',CA.id).single().then(function(r){
    if(!r.data)return;
    var v=r.data;
    window._currentVoteId=id;
    sb.from('votes_reponses').select('*,membres(prenom,nom)').eq('vote_id',id).then(function(rr){
      var reps=rr.data||[];
      var nbPour=reps.filter(function(x){return x.choix==='pour';}).length;
      var nbContre=reps.filter(function(x){return x.choix==='contre';}).length;
      var nbAbs=reps.filter(function(x){return x.choix==='abstention';}).length;
      var tot=reps.length;
      var actifs=MC.filter(function(m){return m.statut==='actif';}).length;
      function pct(n){return tot?Math.round(n/tot*100):0;}
      E('vote-modal-titre').textContent=v.titre;
      var majLabel=v.type_majorite==='absolue'?'Majorité absolue (100%)':'Majorité simple';
      var statutBadge=v.statut==='valide'?'<span class="badge badge-green">✅ Clôturé</span>':'<span class="badge badge-blue">🟢 Ouvert</span>';
      var resHtml=v.statut==='valide'?('<div style="margin-top:10px;font-size:14px;font-weight:700;color:'+(v.resultat==='adopte'?'var(--green)':'var(--red)')+'">'+(v.resultat==='adopte'?'✅ Vote ADOPTÉ':'❌ Vote REJETÉ')+' <span style="font-weight:400;font-size:11px;color:var(--text3)">— validé par '+esc(v.valide_par_nom||'')+'</span></div>'):'';
      var detailMembres='';
      if(!v.anonyme&&reps.length){
        detailMembres='<hr style="border:none;border-top:1px solid var(--border);margin:14px 0">'+
          '<div style="font-size:11px;color:var(--text2);text-transform:uppercase;margin-bottom:8px">Détail des votes (nominatif)</div>'+
          reps.map(function(x){
            var nom=x.membres?(x.membres.prenom+' '+x.membres.nom):'Membre';
            var lbl={pour:'✅ Pour',contre:'❌ Contre',abstention:'⚪ Abstention'}[x.choix]||x.choix;
            var col={pour:'var(--green)',contre:'var(--red)',abstention:'var(--text3)'}[x.choix];
            return '<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:13px"><span>'+esc(nom)+'</span><span style="color:'+col+';font-weight:600">'+lbl+'</span></div>';
          }).join('');
      }
      sH('vote-modal-content',
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">'+statutBadge+'<span class="badge bg">'+majLabel+'</span><span class="badge bg">'+(v.anonyme?'🔒 Anonyme':'👤 Nominatif')+'</span></div>'+
        (v.description?'<p style="font-size:13px;color:var(--text2);margin-bottom:12px;white-space:pre-line">'+esc(v.description)+'</p>':'')+
        '<div style="font-size:12px;color:var(--text2);margin-bottom:10px">Participation : <strong>'+tot+'/'+actifs+'</strong> membre(s) actif(s) ont voté'+(v.date_limite?' · Date limite : '+fdD(v.date_limite):'')+'</div>'+
        '<div style="display:flex;flex-direction:column;gap:8px">'+
        _barreVote('✅ Pour',nbPour,pct(nbPour),'var(--green)')+
        _barreVote('❌ Contre',nbContre,pct(nbContre),'var(--red)')+
        _barreVote('⚪ Abstention',nbAbs,pct(nbAbs),'var(--text3)')+
        '</div>'+
        resHtml+detailMembres
      );
      var valBtn=E('vote-modal-valider');
      if(valBtn)valBtn.style.display=(v.statut==='ouvert'&&_peutGererVotes())?'inline-flex':'none';
      var delBtn=E('vote-modal-del');
      if(delBtn){
        delBtn.style.display=_peutGererVotes()?'inline-flex':'none';
        delBtn.onclick=function(){
          if(!confirm('Supprimer ce vote et toutes ses réponses ?'))return;
          sb.from('votes_reponses').delete().eq('vote_id',id).then(function(){
            sb.from('votes').delete().eq('id',id).then(function(){closeModal('modal-vote');rVotes();});
          });
        };
      }
      openModal('modal-vote');
    });
  });
}

function calculerResultatVote(nbPour,nbContre,typeMajorite){
  if(typeMajorite==='absolue')return (nbPour>0&&nbContre===0)?'adopte':'rejete';
  return (nbPour>nbContre)?'adopte':'rejete';
}

function validerVote(){
  var id=window._currentVoteId;
  if(!id||!_peutGererVotes()){toastErr('Permission refusée');return;}
  if(!confirm('Clôturer ce vote et valider les résultats ?\n\nLes membres recevront le résultat via leur espace, par email et WhatsApp. Cette action est définitive.'))return;
  sb.from('votes').select('*').eq('id',id).eq('association_id',CA.id).single().then(function(r){
    if(!r.data)return;
    var v=r.data;
    sb.from('votes_reponses').select('choix').eq('vote_id',id).then(function(rr){
      var reps=rr.data||[];
      var nbPour=reps.filter(function(x){return x.choix==='pour';}).length;
      var nbContre=reps.filter(function(x){return x.choix==='contre';}).length;
      var nbAbs=reps.filter(function(x){return x.choix==='abstention';}).length;
      var resultat=calculerResultatVote(nbPour,nbContre,v.type_majorite);
      sb.from('votes').update({statut:'valide',resultat:resultat,valide_par_nom:_currentAdminNom(),valide_le:new Date().toISOString()}).eq('id',id).then(function(ru){
        if(ru.error){toastErr('Erreur : '+ru.error.message);return;}
        toastOk('Résultats validés et envoyés aux membres');
        v.resultat=resultat;
        notifierResultatVote(v,nbPour,nbContre,nbAbs);
        closeModal('modal-vote');
        rVotes();
      });
    });
  });
}

function notifierNouveauVote(vote){
  if(!CA||!MC.length)return;
  var majLabel=vote.type_majorite==='absolue'?'Majorité absolue (100%)':'Majorité simple';
  MC.filter(function(m){return m.statut==='actif';}).forEach(function(mb){
    if(mb.email)envoyerEmail(mb.email,'🗳️ Nouveau vote — '+vote.titre+' — '+CA.nom,'nouveau_vote',
      {assoc:CA.nom,titre:vote.titre,description:vote.description||'',majorite:majLabel,date_limite:vote.date_limite||''});
    if(mb.tel)envoyerWhatsApp(mb.tel,'nouveau_vote',[vote.titre,majLabel],CA.nom);
  });
}

function notifierResultatVote(vote,nbPour,nbContre,nbAbstention){
  if(!CA||!MC.length)return;
  var resLabel=vote.resultat==='adopte'?'✅ Adopté':'❌ Rejeté';
  MC.filter(function(m){return m.statut==='actif';}).forEach(function(mb){
    if(mb.email)envoyerEmail(mb.email,'📊 Résultat du vote — '+vote.titre+' — '+CA.nom,'resultat_vote',
      {assoc:CA.nom,titre:vote.titre,resultat:resLabel,pour:nbPour,contre:nbContre,abstention:nbAbstention});
    if(mb.tel)envoyerWhatsApp(mb.tel,'resultat_vote',[vote.titre,resLabel],CA.nom);
  });
}

