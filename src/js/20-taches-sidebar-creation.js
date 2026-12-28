// ================================================================
// MES TÂCHES — bouton 🔔 + pastille dans la barre du haut
// Chaque responsable voit ce qui l'attend selon son rôle (une tâche n'apparaît
// que si son rôle a accès à la page cible : hasPerm). Clic → page de la tâche.
// ================================================================
var _taches=[],_tachesAt=0,_tachesPromise=null;
function _tachesRole(){
  if(window._isSuperAdmin)return 'president';
  return window._roleInBureau||'president'; // admin sans rôle bureau = accès complet
}
function chargerTaches(force){
  if(!CA||!sb||window._DEMO_MODE||!isAdmin())return Promise.resolve([]);
  var role=_tachesRole();
  if(role==='commissaire')return Promise.resolve([]); // rôle de contrôle, lecture seule
  if(!force&&_tachesAt&&Date.now()-_tachesAt<30000)return Promise.resolve(_taches);
  if(_tachesPromise)return _tachesPromise;
  var aid=CA.id,t=td(),deb=debut();
  var d=new Date(),curYM=d.getFullYear()+"-"+(d.getMonth()<9?"0":"")+(d.getMonth()+1);
  var dans3=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
  function n(q){return q.then(function(r){return (r&&!r.error&&r.count)||0;},function(){return 0;});}
  function rows(q){return q.then(function(r){return (r&&!r.error&&r.data)||[];},function(){return [];});}
  var Q={
    decl:n(sb.from("declarations_paiement").select("id",{count:"exact",head:true}).eq("association_id",aid).eq("statut","en_attente")),
    vaDep:n(sb.from("va_demandes_depot").select("id",{count:"exact",head:true}).eq("association_id",aid).eq("statut","en_attente")),
    vaRet:n(sb.from("va_demandes_retrait").select("id",{count:"exact",head:true}).eq("association_id",aid).eq("statut","en_attente")),
    vaPret:n(sb.from("va_demandes_pret").select("id",{count:"exact",head:true}).eq("association_id",aid).eq("statut","en_attente")),
    ret:n(sb.from("retards").select("id",{count:"exact",head:true}).eq("association_id",aid).eq("statut","impaye")),
    am:n(sb.from("amendes").select("id",{count:"exact",head:true}).eq("association_id",aid).eq("statut","impaye")),
    reuns:rows(sb.from("reunions").select("id,date_reunion,date_a_confirmer,presents,absents,pv_valide").eq("association_id",aid).gte("date_reunion",deb)),
    votes:n(sb.from("votes").select("id",{count:"exact",head:true}).eq("association_id",aid).eq("statut","ouvert").lt("date_limite",t)),
    tirage:rows(sb.from("tontine_tirage").select("id").eq("association_id",aid).eq("mois_calendrier",curYM)),
    distrib:rows(sb.from("tontine_distributions").select("tirage_id").eq("association_id",aid).eq("mois_calendrier",curYM).eq("statut","verse")),
    deleg:rows(sb.from("delegations_bureau").select("id,date_fin").eq("association_id",aid).gte("date_fin",t).lte("date_fin",dans3)),
    // Tontine aux enchères : prêts sur la caisse des primes dont l'échéance est passée
    // Fonds d'adhésion négatifs : dettes de membres à régulariser
    fneg:n(sb.from("fonds_adhesion").select("id",{count:"exact",head:true}).eq("association_id",aid).lt("solde",-0.005)),
    pretsRetard:rows(sb.from("tontine_prets_primes").select("id,tontine_id").eq("association_id",aid).eq("statut","en_cours").lt("date_echeance",t))
  };
  var keys=Object.keys(Q);
  _tachesPromise=Promise.all(keys.map(function(k){return Q[k];})).then(function(vals){
    var v={};keys.forEach(function(k,i){v[k]=vals[i];});
    var passees=v.reuns.filter(function(r){return r.date_reunion<t&&!r.date_a_confirmer;});
    // Jour à fixer : tâche dès un mois avant le début du mois prévu (urgente une fois le mois commencé)
    var dansUnMois=new Date(Date.now()+31*86400000).toISOString().slice(0,7);
    var aFixer=v.reuns.filter(function(r){return r.date_a_confirmer&&String(r.date_reunion).slice(0,7)<=dansUnMois;});
    var aFixerUrgent=aFixer.some(function(r){return String(r.date_reunion).slice(0,7)<=t.slice(0,7);});
    var sansPresence=passees.filter(function(r){return !(r.presents||[]).length&&!(r.absents||[]).length;}).length;
    var pvAttente=passees.filter(function(r){return !r.pv_valide;}).length;
    var aVenir=v.reuns.some(function(r){return r.date_reunion>=t;});
    var verses={};v.distrib.forEach(function(x){verses[x.tirage_id]=1;});
    var gains=v.tirage.filter(function(x){return !verses[x.id];}).length;
    var L=[];
    function add(nb,ico,txt,page,niveau,avant){if(nb>0&&hasPerm(page))L.push({nb:nb,ico:ico,txt:txt,page:page,niveau:niveau||'normal',avant:avant||null});}
    // Trésorerie
    if(role!=='secretaire'){ // la validation est réservée au trésorier/président (contrôlé aussi par la base)
      add(v.decl,'💳','Paiement(s) déclaré(s) par des membres à valider','mon-compte','urgent');
      add(v.vaDep+v.vaRet,'💰','Demande(s) Vente Argent (dépôt / retrait) à traiter','mon-compte','urgent');
      add(v.vaPret,'💸',"Demande(s) de vente d'argent à accorder",'vente-prets','urgent');
      add(v.fneg,'🏛️',"Membre(s) avec un fonds d'adhésion négatif à régulariser",'adhesion-fonds');
      add(v.pretsRetard.length,'🏦','Prêt(s) tontine (caisse des primes) en retard de remboursement','tontine-calendrier','urgent',function(){window._tontineId=v.pretsRetard[0].tontine_id;});
    }
    add(gains,'🎰','Gain(s) de tontine du mois à verser','tontine-cotisations','urgent',function(){window._tCotMois=curYM;});
    add(v.ret,'⏱️','Retard(s) impayé(s) à encaisser','retards-liste');
    add(v.am,'⚠️','Amende(s) impayée(s) à encaisser','amendes-liste');
    // Secrétariat
    add(sansPresence,'📋','Réunion(s) passée(s) sans présences saisies','reunions-suivi','urgent');
    add(aFixer.length,'📌','Réunion(s) dont la date reste à fixer','reunions-liste',aFixerUrgent?'urgent':'normal');
    add(pvAttente,'📝',(role==='secretaire'?'PV de réunion à finaliser':'PV de réunion à valider'),'reunions-liste');
    if(!aVenir)add(1,'📅','Aucune prochaine réunion planifiée','reunions-nouvelle');
    add(v.votes,'🗳️','Vote(s) arrivé(s) à échéance à clôturer','votes-liste');
    // Présidence
    if(role==='president')add(v.deleg.length,'🔑','Délégation(s) qui expirent dans les 3 jours','membres');
    _taches=L;_tachesAt=Date.now();_tachesPromise=null;
    return L;
  },function(e){_tachesPromise=null;console.error('[taches]',e);return _taches;});
  return _tachesPromise;
}
function majTaches(force){
  var btn=E("taches-btn");if(!btn)return;
  if(!window._tachesPret||window._DEMO_MODE||!isAdmin()||_tachesRole()==='commissaire'){btn.style.display="none";return;}
  btn.style.display="";
  chargerTaches(force).then(function(L){
    var total=L.reduce(function(s,x){return s+x.nb;},0);
    var b=E("taches-badge");
    if(b){b.textContent=total>99?"99+":String(total);b.style.display=total?"":"none";}
    btn.title=total?(total+" action(s) en attente"):"Aucune tâche en attente";
    var p=E("taches-panel");if(p&&p.style.display!=="none")rendreTaches();
    // Plus d'ouverture automatique à la connexion (27/12/2026) : le bloc « À faire » du tableau de bord
    // montre déjà la même liste (66-apparence.js) ; le panneau reste ouvrable par son bouton.
  });
}
function rendreTaches(){
  var p=E("taches-panel");if(!p)return;
  var roleLbl={president:'Président',tresorier:'Trésorier',secretaire:'Secrétaire'}[_tachesRole()]||'';
  var h='<div style="display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--border)">'+
    '<div><div style="font-weight:700;font-size:15px;color:var(--text)">Mes tâches</div>'+
    (roleLbl?'<div style="font-size:11px;color:var(--text3)">Vue '+roleLbl+'</div>':'')+'</div>'+
    '<button onclick="fermerTaches()" aria-label="Fermer" style="border:none;background:none;font-size:18px;cursor:pointer;color:var(--text3)">✕</button></div>';
  if(!_taches.length){
    h+='<div style="padding:28px 16px;text-align:center"><div style="font-size:34px">🎉</div><div style="font-weight:600;margin-top:6px;color:var(--text)">Tout est à jour !</div><div style="font-size:12px;color:var(--text3);margin-top:2px">Aucune action ne vous attend.</div></div>';
  }else{
    h+=_taches.map(function(x,i){
      var urg=x.niveau==='urgent';
      return '<button onclick="allerTache('+i+')" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:12px 16px;border:none;border-bottom:1px solid var(--border);background:'+(urg?'rgba(244,100,95,.06)':'transparent')+';cursor:pointer;font:inherit;color:var(--text)">'+
        '<span style="font-size:20px;flex-shrink:0">'+x.ico+'</span>'+
        '<span style="flex:1;font-size:13px;line-height:1.35">'+esc(x.txt)+'</span>'+
        '<span style="flex-shrink:0;min-width:24px;text-align:center;font-size:12px;font-weight:700;padding:2px 8px;border-radius:10px;background:'+(urg?'#e5534b':'#1a9e7a')+';color:#fff">'+x.nb+'</span>'+
        '<span style="color:var(--text3);flex-shrink:0">›</span></button>';
    }).join('');
  }
  p.innerHTML=h;
}
function ouvrirTaches(){
  var p=E("taches-panel");if(!p)return;
  rendreTaches();p.style.display="block";
}
function fermerTaches(){var p=E("taches-panel");if(p)p.style.display="none";}
function toggleTaches(){
  var p=E("taches-panel");if(!p)return;
  if(p.style.display==="none"||!p.style.display){ouvrirTaches();majTaches(true);}else fermerTaches();
}
function allerTache(i){
  var x=_taches[i];if(!x)return;
  fermerTaches();
  if(typeof x.avant==="function"){try{x.avant();}catch(e){}}
  G(x.page);
}
document.addEventListener("click",function(ev){
  var p=E("taches-panel");if(!p||p.style.display==="none")return;
  if(p.contains(ev.target)||(E("taches-btn")&&E("taches-btn").contains(ev.target)))return;
  fermerTaches();
});

// Filtre la sidebar selon le rôle détecté
function appliquerPermissionsBureau(){
  // Réinitialiser d'abord
  document.querySelectorAll('.ni').forEach(function(el){el.style.display='';});
  document.querySelectorAll('.nav-section').forEach(function(s){s.style.display='';});

  var role=window._roleInBureau;

  // Badge rôle dans la sidebar
  var roleEl=E('sb-role');
  if(roleEl){
    var labels={tresorier:'💰 Trésorier',secretaire:'📋 Secrétaire',president:'🎖️ Président',commissaire:'🔍 Commissaire aux comptes (lecture seule)'};
    var lbl=role?labels[role]||'Admin':'Admin';
    if(window._isDelegue&&role)lbl='🔄 Délégué(e) '+lbl;
    roleEl.textContent=lbl;
  }

  // Le superadmin (propriétaire de la plateforme) voit toujours tout, quel que
  // soit son éventuel rôle de bureau dans cette association.
  if(CU&&CU.email===SUPERADMIN_EMAIL)return;

  if(!role||role==='president')return; // Président = tout visible

  var perms=PERMS_BUREAU[role];
  if(!perms)return;

  // Masquer les items interdits
  document.querySelectorAll('.ni').forEach(function(el){
    var oc=el.getAttribute('onclick')||'';
    var m=oc.match(/G\(['"]([^'"]+)['"]\)/);
    if(!m)return;
    if(perms.indexOf(m[1])===-1)el.style.display='none';
  });

  // Masquer les sections entièrement vides
  document.querySelectorAll('.nav-section').forEach(function(section){
    var anyVisible=false;
    section.querySelectorAll('.ni').forEach(function(item){
      if(item.style.display!=='none')anyVisible=true;
    });
    section.style.display=anyVisible?'':'none';
  });
}

function changerAssociation(){
  if(!CU)return;
  sb.from("utilisateurs").select("*,associations(*)").eq("auth_user_id",CU.id).then(function(res){
    var rows=(res.data||[]).filter(function(r){return r.associations;});
    if(rows.length>1) choisirAssociation(rows);
  });
}

// Créer une nouvelle association pour l'utilisateur déjà connecté (admin ou membre)
// sans repasser par sb.auth.signUp — évite de dépendre du comportement de Supabase
// sur un email déjà enregistré (cf. ancien flux via le formulaire "S'inscrire").
function ouvrirCreerAssociation(){
  if(!CU)return;
  var nom=prompt("Nom de la nouvelle association à créer :");
  if(!nom||!nom.trim())return;
  nom=nom.trim();
  if(!confirm("En créant « "+nom+" », vous acceptez au nom de cette association les conditions générales d'utilisation de Nkap. (nkap-app.be/cgu.html).\n\nContinuer ?"))return;
  sb.from("utilisateurs").select("prenom,nom").eq("auth_user_id",CU.id).limit(1).then(function(pr){
    var prof=(pr.data&&pr.data[0])||{};
    // création côté base (association + ligne admin en une fois) : l'insertion directe était refusée par les règles RLS
    sb.rpc("creer_mon_association",{p_nom:nom,p_prenom:prof.prenom||null,p_nom_famille:prof.nom||null,p_nouvelle:true,p_cgu:NK_CGU_VERSION}).then(function(rc){
      if(rc.error){toastErr("Erreur: "+rc.error.message);return;}
      sb.from("utilisateurs").select("*,associations(*)").eq("auth_user_id",CU.id).eq("association_id",rc.data).single().then(function(ru){
        if(ru.error||!ru.data){toastErr("Association créée, mais impossible de l'ouvrir : reconnectez-vous.");return;}
        toastOk('Association "'+nom+'" créée !');
        var p=E("asso-picker");if(p)p.remove();
        routerUtilisateur(ru.data);
      });
    });
  });
}

function loadConf(){
  if(!CA)return;
  var c=CA;
  if(E("conf-nom"))E("conf-nom").value=c.nom||"";
  if(E("conf-heure"))E("conf-heure").value=c.heure_reunion||"17:30";
  if(E("conf-t1-max"))E("conf-t1-max").value=c.tranche1_max||"18:00";
  if(E("conf-t1-montant"))E("conf-t1-montant").value=c.tranche1_montant||2.5;
  if(E("conf-t2-max"))E("conf-t2-max").value=c.tranche2_max||"19:00";
  if(E("conf-t2-montant"))E("conf-t2-montant").value=c.tranche2_montant||5;
  if(E("conf-t3-max"))E("conf-t3-max").value=c.tranche3_max||"20:00";
  if(E("conf-t3-montant"))E("conf-t3-montant").value=c.tranche3_montant||10;
  if(E("conf-amende"))E("conf-amende").value=c.montant_amende_absence||15;
  if(E("conf-nb-abs"))E("conf-nb-abs").value=c.nb_absences_avant_amende||3;
  if(E("conf-podium"))E("conf-podium").checked=!!c.podium_membres;
  if(E("conf-presence-noms"))E("conf-presence-noms").checked=!!c.presence_nominative;
  if(typeof chargerConfDiscussion==="function")chargerConfDiscussion();
  if(E("conf-mois-reset"))E("conf-mois-reset").value=c.mois_reset||10;
  if(E("conf-duree-remb"))E("conf-duree-remb").value=c.duree_remboursement||3;
  if(E("conf-couleur"))E("conf-couleur").value=c.couleur_accent||"#1a9e7a";
  if(E("conf-couleur-hex"))E("conf-couleur-hex").value=c.couleur_accent||"#1a9e7a";
  var dev=c.devise||"EUR";
  var known=["EUR","USD","GBP","XAF","XOF","MAD","TND","DZD","CAD","CHF"];
  if(E("conf-devise")){E("conf-devise").value=known.indexOf(dev)>=0?dev:"custom";}
  if(known.indexOf(dev)<0&&E("conf-devise-custom"))E("conf-devise-custom").value=dev;
  if(E("conf-cycle-debut"))E("conf-cycle-debut").value=c.cycle_debut||1;
  if(E("conf-cycle-duree"))E("conf-cycle-duree").value=c.cycle_duree||12;
  if(E("conf-taux-retard"))E("conf-taux-retard").value=c.taux_retard||2;
  if(E("conf-base-retard"))E("conf-base-retard").value=c.base_retard||"restant";
  if(E("conf-grace-retard"))E("conf-grace-retard").value=c.grace_retard||7;
  chargerConfAdhesion(c.regle_adhesion);
  if(typeof chargerConfVA==="function")chargerConfVA(c.regle_va);
  updCycleInfo();
  if(typeof nkAboRendu==="function")nkAboRendu();
  chargerConfSauvegarde();
}
// Sauvegarde mensuelle par e-mail (associations.sauvegarde_mensuelle, envoyée par netlify/functions/sauvegarde-mensuelle.js)
function chargerConfSauvegarde(){
  var z=E("conf-sauv-zone"),cb=E("conf-sauv-mensuelle");if(!z||!cb||!CA)return;
  if(CA.sauvegarde_mensuelle===undefined){z.style.display="none";return;}
  z.style.display="flex";cb.checked=CA.sauvegarde_mensuelle!==false;if(E("conf-sauv-msg"))E("conf-sauv-msg").textContent="";
}
function majSauvegardeMensuelle(cb){
  var msg=E("conf-sauv-msg"),v=!!cb.checked;
  if(typeof _estLectureSeule==="function"&&_estLectureSeule()){cb.checked=!v;if(msg){msg.style.color="var(--red)";msg.textContent=typeof _msgLectureSeule==="function"?_msgLectureSeule():"Lecture seule";}return;}
  cb.disabled=true;if(msg){msg.style.color="var(--text3)";msg.textContent="Enregistrement…";}
  sb.from("associations").update({sauvegarde_mensuelle:v}).eq("id",CA.id).select("id").then(function(r){
    cb.disabled=false;
    if(r.error||!r.data||!r.data.length){cb.checked=!v;if(msg){msg.style.color="var(--red)";msg.textContent="Non enregistré"+(r.error?" : "+r.error.message:" (droits insuffisants)");}return;}
    CA.sauvegarde_mensuelle=v;if(msg){msg.style.color="var(--green)";msg.textContent=v?"✅ Activée : prochain envoi le 1er du mois":"Désactivée";}
  },function(e){cb.disabled=false;cb.checked=!v;if(msg){msg.style.color="var(--red)";msg.textContent="Erreur réseau";}});
}
// Règle « augmentation annuelle du fonds d'adhésion » (associations.regle_adhesion, appliquée par rappels-quotidiens)
function chargerConfAdhesion(r){
  if(!E("conf-adh-mode"))return;
  r=r&&r.mode==="annuelle"?r:null;
  E("conf-adh-mode").value=r?"annuelle":"";
  E("conf-adh-montant").value=r?r.montant:"";
  E("conf-adh-delai").value=r?r.delai_mois:3;
  E("conf-adh-taux").value=r?r.taux:0;
  E("conf-adh-depuis").value=r?r.depuis:new Date().getFullYear()+1;
  majConfAdhesion();
}
function majConfAdhesion(){
  var on=(E("conf-adh-mode")||{}).value==="annuelle";
  document.querySelectorAll(".conf-adh-det").forEach(function(x){x.style.display=on?"":"none";});
  var z=E("conf-adh-resume");if(!z)return;
  if(!on){z.textContent="";return;}
  var mt=+E("conf-adh-montant").value||0,dl=+E("conf-adh-delai").value||0,tx=+E("conf-adh-taux").value||0,dp=+E("conf-adh-depuis").value||0;
  var mois=["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
  var fin=dl>0?mois[(9+dl-1)%12]:"?";
  z.textContent="Chaque cycle à partir de "+(dp||"?")+" : "+fmt(mt)+" "+getSym()+" par membre, à payer pour la réunion de "+fin+(tx>0?", puis "+fmt(Math.round(mt*tx)/100)+" "+getSym()+" d'intérêts par mois de retard (amende séparée).":", sans intérêts de retard.");
}
// undefined = champ absent (ne pas toucher) ; null = aucune règle ; false = saisie invalide
function lireConfAdhesion(){
  if(!E("conf-adh-mode"))return undefined;
  if(E("conf-adh-mode").value!=="annuelle")return null;
  var mt=+E("conf-adh-montant").value,dl=Math.round(+E("conf-adh-delai").value),tx=+E("conf-adh-taux").value||0,dp=Math.round(+E("conf-adh-depuis").value);
  if(!(mt>0)){toastErr("Fonds d'adhésion : indiquez le montant de l'augmentation");return false;}
  if(!(dl>=1&&dl<=12)){toastErr("Fonds d'adhésion : le délai doit être entre 1 et 12 mois");return false;}
  if(tx<0||tx>100){toastErr("Fonds d'adhésion : taux d'intérêt invalide");return false;}
  if(!(dp>=2020&&dp<=2100)){toastErr("Fonds d'adhésion : indiquez l'année du premier cycle concerné");return false;}
  return {mode:"annuelle",montant:mt,delai_mois:dl,taux:tx,depuis:dp};
}
function saveConf(btn){
  if(!CA||!isAdmin()){toastErr('Permission refusée');return;}
  // Sauvegarder la clé Anthropic localement (jamais en DB)
  var _anthKey=(E('s-anthropic-key')||{}).value||'';
  if(_anthKey.startsWith('sk-')){ lsSet('nkap-openai-key',_anthKey); window.OPENAI_KEY=_anthKey; }
  // Un bouton « Enregistrer » par onglet : on réactive celui qui a été cliqué et on affiche le message à côté
  var _sc_btn=(btn&&btn.nodeType===1)?btn:document.querySelector('[onclick^="saveConf("]');
  var _sc_txt=_sc_btn?_sc_btn.textContent:'';
  var _sc_fin=function(ok,txt){
    if(_sc_btn){_sc_btn.disabled=false;_sc_btn.textContent=_sc_txt||'💾 Enregistrer';}
    var zone=_sc_btn&&_sc_btn.parentNode&&_sc_btn.parentNode.querySelector('.cfg-save-msg');
    if(zone){zone.textContent=txt;zone.style.color=ok?'var(--green)':'var(--red)';if(ok)setTimeout(function(){if(zone.textContent===txt)zone.textContent='';},4000);}
    else{var m=E("conf-msg");if(m){m.className=ok?"al al-s":"al al-e";m.textContent=txt;m.classList.remove("hidden");if(ok)setTimeout(function(){m.classList.add("hidden");},3000);}}
  };
  if(_sc_btn){if(_sc_btn.disabled)return;_sc_btn.disabled=true;_sc_btn.textContent='Enregistrement…';}
  var devSel=(E("conf-devise")||{}).value||"EUR";
  var devVal=devSel==="custom"?((E("conf-devise-custom")||{}).value||"EUR"):devSel;
  var data={
    nom:gV("conf-nom")||CA.nom,
    heure_reunion:(E("conf-heure")||{}).value||"17:30",
    tranche1_max:(E("conf-t1-max")||{}).value||"18:00",
    tranche1_montant:+((E("conf-t1-montant")||{}).value||2.5),
    tranche2_max:(E("conf-t2-max")||{}).value||"19:00",
    tranche2_montant:+((E("conf-t2-montant")||{}).value||5),
    tranche3_max:(E("conf-t3-max")||{}).value||"20:00",
    tranche3_montant:+((E("conf-t3-montant")||{}).value||10),
    montant_amende_absence:+((E("conf-amende")||{}).value||15),
    nb_absences_avant_amende:+((E("conf-nb-abs")||{}).value||3),
    mois_reset:+((E("conf-mois-reset")||{}).value||10),
    duree_remboursement:+((E("conf-duree-remb")||{}).value||3),
    couleur_accent:nkCouleurValide((E("conf-couleur")||{}).value),
    devise:devVal,
    cycle_debut:+((E("conf-cycle-debut")||{}).value||1),
    cycle_duree:+((E("conf-cycle-duree")||{}).value||12),
    taux_retard:+((E("conf-taux-retard")||{}).value||2),
    base_retard:(E("conf-base-retard")||{}).value||"restant",
    grace_retard:+((E("conf-grace-retard")||{}).value||7),
    podium_membres:!!(E("conf-podium")||{}).checked,
    presence_nominative:!!(E("conf-presence-noms")||{}).checked
  };
  var _regleAdh=lireConfAdhesion();
  if(_regleAdh===false){_sc_fin(false,"Vérifiez la règle d'augmentation du fonds d'adhésion (onglet Règles d'argent).");if(typeof cfgOnglet==="function")cfgOnglet("argent");return;}
  if(_regleAdh!==undefined)data.regle_adhesion=_regleAdh;
  var _regleVA=typeof lireConfVA==="function"?lireConfVA():undefined;
  if(_regleVA===false){_sc_fin(false,"Vérifiez les conditions de vente d'argent (onglet Règles d'argent).");if(typeof cfgOnglet==="function")cfgOnglet("argent");return;}
  if(_regleVA!==undefined)data.regle_va=_regleVA;
  var _regleDisc=typeof lireConfDiscussion==="function"?lireConfDiscussion():undefined;
  if(_regleDisc!==undefined)data.regle_discussion=_regleDisc;
  var logoEl=E("conf-logo-preview-data");if(logoEl&&logoEl.value)data.logo_url=logoEl.value;
  sb.from("associations").update(data).eq("id",CA.id).then(function(r){
    if(r.error){_sc_fin(false,"Erreur : "+r.error.message);return;}
    Object.assign(CA,data);applyConf();updCycleInfo();
    _sc_fin(true,"✅ Réglages enregistrés");
  },function(e){_sc_fin(false,"Erreur réseau : "+(e&&e.message||e));});
}

