// ================================================================
// PERMISSIONS PAR RÔLE DE BUREAU
// ================================================================

// Répartition : le secrétaire crée (réunions, votes, dons/amendes/retards,
// projets, cycles de tontine) ; le trésorier valide/encaisse (cotisations,
// adhésion, paiements de retards/amendes/dons, cotisations tontine) et gère
// l'ensemble des caisses (Fond Caisse, Fond Cotisation, Caisses perso.).
// Le trésorier a aussi un accès lecture à 'reunions-liste' (sans les
// sous-pages de création) uniquement pour atteindre le bouton "Clôturer la
// saison", réservé à président+trésorier bien que physiquement affiché sur
// cette page — voir initCloturerSaison().
var PERMS_BUREAU = {
  // président = null → accès total, pas de filtre
  tresorier: [
    'dashboard','membres',
    'reunions-liste',
    'cotisations-liste','cotisations-nouvelle',
    'adhesion-fonds','adhesion-paiements','adhesion-nouveau',
    'retards-liste',
    'amendes-liste',
    'dons-liste','dons-remboursements',
    'projets-liste','projets-remboursements',
    'tontine','tontine-calendrier','tontine-cotisations',
    'fond-caisse-journal','fond-caisse-sortie',
    'fond-cotisation-journal','fond-cotisation-virement',
    'caisses-liste','caisses-nouvelle','caisse-detail','caisse-entree','caisse-sortie',
    'vente-fond','vente-depot','vente-retrait','vente-prets','vente-pret-new','vente-bilan',
    'votes-liste','votes-nouvelle',
    'comptabilite','alertes','mon-compte','documents','assistant-ia','guide','messagerie'
  ],
  // Commissaire aux comptes : consultation de toutes les pages d'argent, sans pages de saisie
  commissaire: [
    'dashboard','membres','reunions-liste',
    'cotisations-liste','adhesion-fonds','adhesion-paiements',
    'retards-liste','amendes-liste','dons-liste','dons-remboursements',
    'projets-liste','projets-remboursements',
    'tontine','tontine-calendrier','tontine-cotisations',
    'fond-caisse-journal','fond-cotisation-journal','caisses-liste','caisse-detail',
    'vente-fond','vente-prets','vente-bilan',
    'comptabilite','alertes','mon-compte','documents','guide','messagerie'
  ],
  secretaire: [
    'dashboard','membres',
    'reunions-liste','reunions-suivi','reunions-nouvelle',
    'votes-liste','votes-nouvelle',
    'retards-nouveau',
    'amendes-nouvelle',
    'dons-nouveau',
    'projets-nouveau',
    'tontine','tontine-calendrier','tontine-cotisations',
    'alertes','mon-compte','documents','assistant-ia','guide','messagerie'
  ]
};
// Note: la création et la validation des votes sont ouvertes à tout compte admin
// (président, trésorier, secrétaire, propriétaire) et au superadmin — voir _peutGererVotes().

// ================================================================
// DÉLÉGATIONS TEMPORAIRES
// ================================================================

function loadDelegations(){
  if(!CA)return Promise.resolve([]);
  var today=new Date().toISOString().slice(0,10);
  return sb.from('delegations_bureau')
    .select('*')
    .eq('association_id',CA.id)
    .gte('date_fin',today)
    .order('date_debut',{ascending:true})
    .then(function(r){
      _delegationsCache=(r.data||[]);
      return _delegationsCache;
    });
}

function rDelegations(){
  var el=E('delegations-liste');
  if(!el)return;
  var today=new Date().toISOString().slice(0,10);
  if(!_delegationsCache.length){
    el.innerHTML='<div class="empty">Aucune délégation en cours</div>';
  }else{
    var roleLabels={president:'🎖️ Président',tresorier:'💰 Trésorier',secretaire:'📋 Secrétaire'};
    el.innerHTML=_delegationsCache.map(function(d){
      var m=MC.find(function(x){return x.id===d.membre_id;});
      var nom=m?(m.prenom+' '+m.nom):'—';
      var actif=d.date_debut<=today&&d.date_fin>=today;
      return '<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:8px;background:'+(actif?'#e8f5e9':'#f5f5f5')+';margin-bottom:6px">'+
        '<div style="flex:1">'+
          '<strong>'+nom+'</strong> → '+roleLabels[d.role_delegue]+
          (d.motif?'<br><span style="font-size:12px;color:var(--text2)">'+esc(d.motif)+'</span>':'')+
          '<br><span style="font-size:11px;color:var(--text2)">Du '+d.date_debut+' au '+d.date_fin+'</span>'+
        '</div>'+
        (actif?'<span style="font-size:11px;font-weight:600;color:#388e3c;background:#c8e6c9;padding:2px 8px;border-radius:10px">● ACTIF</span>':
          '<span style="font-size:11px;color:#888;background:#e0e0e0;padding:2px 8px;border-radius:10px">À venir</span>')+
        '<button onclick="supprimerDelegation(\''+d.id+'\')" style="border:none;background:none;cursor:pointer;color:var(--danger);font-size:16px;padding:2px 6px" title="Supprimer">🗑</button>'+
      '</div>';
    }).join('');
  }
  // Peupler le select membres
  var sel=E('deleg-membre');
  if(sel&&sel.options.length<=1){
    MC.filter(function(m){return m.statut==='actif';}).forEach(function(m){
      var o=document.createElement('option');
      o.value=m.id;
      o.textContent=m.prenom+' '+m.nom;
      sel.appendChild(o);
    });
  }
  // Dates par défaut = aujourd'hui
  var deb=E('deleg-date-debut'),fin=E('deleg-date-fin');
  if(deb&&!deb.value)deb.value=today;
  if(fin&&!fin.value)fin.value=today;
}

function creerDelegation(){
  var membreId=(E('deleg-membre')||{}).value;
  var role=(E('deleg-role')||{}).value;
  var debut=(E('deleg-date-debut')||{}).value;
  var fin=(E('deleg-date-fin')||{}).value;
  var motif=((E('deleg-motif')||{}).value||'').trim();
  if(!membreId){toastErr('Sélectionnez un membre');return;}
  if(!role){toastErr('Sélectionnez le rôle à déléguer');return;}
  if(!debut||!fin){toastErr('Les deux dates sont obligatoires');return;}
  if(fin<debut){toastErr('La date de fin doit être après la date de début');return;}
  var btn=E('btn-creer-delegation');
  if(btn){btn.disabled=true;btn.textContent='...';}
  // cree_par référence utilisateurs.id (pas l'id du compte de connexion) : on le retrouve d'abord
  sb.from('utilisateurs').select('id').eq('auth_user_id',CU?CU.id:'').eq('association_id',CA.id).maybeSingle().then(function(ru){
    return sb.from('delegations_bureau').insert({
      association_id:CA.id,
      membre_id:membreId,
      role_delegue:role,
      date_debut:debut,
      date_fin:fin,
      motif:motif||null,
      cree_par:(ru&&ru.data&&ru.data.id)||null
    });
  }).then(function(r){
    if(btn){btn.disabled=false;btn.textContent='✅ Déléguer';}
    if(r&&r.error){toastErr('Erreur : '+r.error.message);return;}
    toastOk('Délégation créée');
    activerAccesBureau(membreId,true);
    return loadDelegations();
  }).then(function(){
    rDelegations();
    if(E('deleg-membre'))E('deleg-membre').value='';
    if(E('deleg-role'))E('deleg-role').value='';
    if(E('deleg-motif'))E('deleg-motif').value='';
  });
}

function supprimerDelegation(id){
  if(!confirm('Supprimer cette délégation ?'))return;
  sb.from('delegations_bureau').delete().eq('id',id).then(function(r){
    if(r&&r.error){toastErr('Erreur : '+r.error.message);return;}
    toastOk('Délégation supprimée');
    _delegationsCache=_delegationsCache.filter(function(d){return d.id!==id;});
    rDelegations();
  });
}

// ================================================================
// COMMISSAIRE AUX COMPTES
// Lecture seule : il voit toutes les pages d'argent mais toute écriture en
// base est bloquée côté application (garde sur sb.from) et les boutons
// d'action sont masqués. Dans son espace membre, ses propres actions
// (vote, déclaration de paiement…) restent possibles.
// Alertes : un email lui est envoyé à chaque suppression, sortie de caisse,
// retrait Vente Argent ou remboursement de projet.
// ================================================================
function _nomActeur(){
  var m=window._monMembreId&&MC.find(function(x){return x.id===window._monMembreId;});
  return m?(m.prenom+" "+m.nom):((CU&&CU.email)||"un administrateur");
}
function alerterCommissaire(operation,montant,membreId,detail){
  try{
    if(!CA)return;
    var b=getBureau();if(!b||!b.commissaire)return;
    if(b.commissaire===window._monMembreId)return;
    var c=MC.find(function(x){return x.id===b.commissaire;});
    if(!c||!c.email)return;
    envoyerEmail(c.email,"🔍 Contrôle des comptes — "+operation+" — "+CA.nom,"alerte_commissaire",{
      assoc:CA.nom,operation:operation,
      montant:(montant!=null&&montant!=="")?fmt(+montant)+" "+getSym():"",
      membre:membreId?mNm(membreId):"",par:_nomActeur(),
      date:new Date().toLocaleDateString("fr-FR"),detail:detail||""});
  }catch(e){console.warn("[alerte commissaire]",e);}
}
var _RO_TABLES_LIBRES=["messages","push_subscriptions"];
function _msgLectureSeule(){return "🔍 Lecture seule — en tant que commissaire aux comptes, vous pouvez tout consulter mais rien modifier.";}
function _estLectureSeule(){
  if(window._roleInBureau!=="commissaire"||window._isSuperAdmin)return false;
  if(CU&&CU.email===SUPERADMIN_EMAIL)return false;
  var mb=E("mb-content");if(mb&&mb.offsetParent!==null)return false;
  return true;
}
function _fauxBuilderLectureSeule(){
  var res={data:null,error:{message:_msgLectureSeule().replace(/^\S+\s+/,"")}};
  var p=new Proxy(function(){},{
    get:function(t,k){
      if(k==="then")return function(a,b){return Promise.resolve(res).then(a,b);};
      if(k==="catch")return function(b){return Promise.resolve(res).catch(b);};
      if(k==="finally")return function(f){return Promise.resolve(res).finally(f);};
      return function(){return p;};
    },
    apply:function(){return p;}
  });
  return p;
}
function _installerGardeLectureSeule(){
  if(!sb||sb._gardeRO)return;
  var orig=sb.from.bind(sb);
  sb.from=function(t){
    var q=orig(t);
    if(_RO_TABLES_LIBRES.indexOf(t)<0&&_estLectureSeule()){
      ["insert","update","upsert","delete"].forEach(function(m){
        q[m]=function(){toastWarn(_msgLectureSeule());return _fauxBuilderLectureSeule();};
      });
    }
    return q;
  };
  sb._gardeRO=true;
}
var _RO_BTN_RE=/^\s*(add|del|suppr|pay|valid|clotur|verrouill|retir|ajout|enregistr|sauvegard|save|modif|edit|confirm|acompte|solde|annul|gener(?!erPV)|lancer|marquer|rembours|transf|creer|import|activer|toggleBureauEdit|ouvrirParticipants|ouvrirEchange|repondre|reinit|reset|rouvr|_confirmerVersGain|ajusterParts|verser|mrk|openMM|ouvrirNouveauCycle|ouvrirTirageManuel|ouvrirUploadDoc|inviter|revoquer|devalider|quickEdit|toggleReunEdit|sauver|envoyerLienReinit|ouvrirPersonnalisation|demanderMdpAdmin|tm[A-Z]|elec)/;
var _RO_PAGE_RE=/G\(['"][a-z-]*(nouveau|nouvelle|sortie|virement|entree|depot|retrait|pret-new)['"]\)/;
var _roObs=null,_roPlanifie=false;
function _masquerActionsLectureSeule(){
  _roPlanifie=false;
  if(!_estLectureSeule())return;
  document.querySelectorAll(".page button[onclick], .page .btn[onclick]").forEach(function(b){
    var oc=b.getAttribute("onclick")||"";
    if(_RO_BTN_RE.test(oc)||_RO_PAGE_RE.test(oc))b.style.display="none";
  });
}
function _activerMasquageLectureSeule(){
  if(!_estLectureSeule()){if(_roObs){_roObs.disconnect();_roObs=null;}return;}
  _masquerActionsLectureSeule();
  if(!_roObs){
    _roObs=new MutationObserver(function(){if(!_roPlanifie){_roPlanifie=true;requestAnimationFrame(_masquerActionsLectureSeule);}});
    _roObs.observe(document.body,{childList:true,subtree:true});
  }
}

// Détermine le rôle bureau du compte connecté (rôle direct ou délégation active)
function detecterRoleBureau(){
  var b=getBureau();
  window._roleInBureau=null;
  window._isDelegue=false;
  if(!b||!window._monMembreId)return;
  if(b.president===window._monMembreId)window._roleInBureau='president';
  else if(b.tresorier===window._monMembreId)window._roleInBureau='tresorier';
  else if(b.secretaire===window._monMembreId)window._roleInBureau='secretaire';
  else if(b.commissaire===window._monMembreId)window._roleInBureau='commissaire';
  // Si aucun rôle direct, vérifier une délégation temporaire active aujourd'hui
  if(!window._roleInBureau){
    var today=new Date().toISOString().slice(0,10);
    var del=_delegationsCache.find(function(d){
      return d.membre_id===window._monMembreId&&d.date_debut<=today&&d.date_fin>=today;
    });
    if(del){window._roleInBureau=del.role_delegue;window._isDelegue=true;}
  }
}

// Retourne true si l'utilisateur peut accéder à ce module
function hasPerm(page){
  if(window._isSuperAdmin)return true;
  var role=window._roleInBureau;
  if(!role||role==='president')return true;
  var perms=PERMS_BUREAU[role];
  if(!perms)return true;
  return perms.indexOf(page)!==-1;
}

