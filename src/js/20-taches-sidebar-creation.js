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
    ret:n(sb.from("retards").select("id",{count:"exact",head:true}).eq("association_id",aid).eq("statut","impaye")),
    am:n(sb.from("amendes").select("id",{count:"exact",head:true}).eq("association_id",aid).eq("statut","impaye")),
    reuns:rows(sb.from("reunions").select("id,date_reunion,presents,absents,pv_valide").eq("association_id",aid).gte("date_reunion",deb)),
    votes:n(sb.from("votes").select("id",{count:"exact",head:true}).eq("association_id",aid).eq("statut","ouvert").lt("date_limite",t)),
    tirage:rows(sb.from("tontine_tirage").select("id").eq("association_id",aid).eq("mois_calendrier",curYM)),
    distrib:rows(sb.from("tontine_distributions").select("tirage_id").eq("association_id",aid).eq("mois_calendrier",curYM).eq("statut","verse")),
    deleg:rows(sb.from("delegations_bureau").select("id,date_fin").eq("association_id",aid).gte("date_fin",t).lte("date_fin",dans3)),
    // Tontine aux enchères : prêts sur la caisse des primes dont l'échéance est passée
    pretsRetard:rows(sb.from("tontine_prets_primes").select("id,tontine_id").eq("association_id",aid).eq("statut","en_cours").lt("date_echeance",t))
  };
  var keys=Object.keys(Q);
  _tachesPromise=Promise.all(keys.map(function(k){return Q[k];})).then(function(vals){
    var v={};keys.forEach(function(k,i){v[k]=vals[i];});
    var passees=v.reuns.filter(function(r){return r.date_reunion<t;});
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
      add(v.pretsRetard.length,'🏦','Prêt(s) tontine (caisse des primes) en retard de remboursement','tontine-calendrier','urgent',function(){window._tontineId=v.pretsRetard[0].tontine_id;});
    }
    add(gains,'🎰','Gain(s) de tontine du mois à verser','tontine-cotisations','urgent',function(){window._tCotMois=curYM;});
    add(v.ret,'⏱️','Retard(s) impayé(s) à encaisser','retards-liste');
    add(v.am,'⚠️','Amende(s) impayée(s) à encaisser','amendes-liste');
    // Secrétariat
    add(sansPresence,'📋','Réunion(s) passée(s) sans présences saisies','reunions-suivi','urgent');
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
    // À la connexion : ouvrir une fois par session s'il y a quelque chose à faire
    if(L.length&&!sessionStorage.getItem("nkap_taches_vu_"+CA.id)){
      sessionStorage.setItem("nkap_taches_vu_"+CA.id,"1");
      ouvrirTaches();
    }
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
  sb.from("utilisateurs").select("prenom,nom").eq("auth_user_id",CU.id).limit(1).then(function(pr){
    var prof=(pr.data&&pr.data[0])||{};
    // création côté base (association + ligne admin en une fois) : l'insertion directe était refusée par les règles RLS
    sb.rpc("creer_mon_association",{p_nom:nom,p_prenom:prof.prenom||null,p_nom_famille:prof.nom||null,p_nouvelle:true}).then(function(rc){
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
  updCycleInfo();
  var pi=E("cf-plan");
  if(pi){
    var planActuel=c.plan||"essai";
    var STRIPE_LINKS={
      sub_month:'https://buy.stripe.com/4gM5kF5BW8I78EK5QqdMI01',
      sub_year:'https://buy.stripe.com/4gM8wR1lG3nNcV092CdMI02',
      lifetime:'https://buy.stripe.com/14AeVf8O81fF6wCa6GdMI00'
    };
    var estActif=(planActuel==='abonnement'||planActuel==='lifetime');
    var badgeColor=planActuel==='lifetime'?'#8b5cf6':planActuel==='abonnement'?'var(--accent-ink)':'var(--text3)';
    var badgeLabel={essai:'Essai (30 jours)',abonnement:'Abonnement actif',lifetime:'Licence à vie',gratuit:'Gratuit'}[planActuel]||(planActuel.charAt(0).toUpperCase()+planActuel.slice(1));
    var html='<div style="display:flex;align-items:center;gap:10px;margin-bottom:18px">';
    html+='<span style="background:'+badgeColor+'22;color:'+badgeColor+';border:1px solid '+badgeColor+'44;padding:5px 14px;border-radius:20px;font-size:13px;font-weight:700">'+badgeLabel+'</span>';
    if(planActuel==='abonnement')html+='<span style="font-size:12px;color:var(--text3)">Merci pour votre confiance 🙏</span>';
    if(planActuel==='lifetime')html+='<span style="font-size:12px;color:var(--text3)">Accès à vie — aucun renouvellement</span>';
    if(!estActif)html+='<span style="font-size:12px;color:var(--red)">Choisissez un plan pour continuer à utiliser Nkap.</span>';
    html+='</div>';
    if(!estActif){
      html+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">';
      // Carte abonnement mensuel
      html+='<div style="border:2px solid var(--accent);border-radius:12px;padding:16px;background:var(--accent-light)">';
      html+='<div style="font-weight:700;font-size:15px;color:var(--accent-ink);margin-bottom:4px">📅 Mensuel</div>';
      html+='<div style="font-size:26px;font-weight:800;font-family:\'Sora\',sans-serif;margin-bottom:2px">5'+getSym()+'<span style="font-size:13px;font-weight:400;color:var(--text2)">/mois</span></div>';
      html+='<div style="font-size:12px;color:var(--text3);margin-bottom:12px">Résiliable à tout moment</div>';
      html+='<button onclick="window.open(\''+STRIPE_LINKS.sub_month+'\',\'_blank\')" style="width:100%;background:var(--accent);color:var(--on-accent);border:none;border-radius:8px;padding:9px;font-size:13px;font-weight:700;cursor:pointer;font-family:\'Plus Jakarta Sans\',sans-serif">💳 S\'abonner →</button>';
      html+='</div>';
      // Carte abonnement annuel
      html+='<div style="border:2px solid var(--accent);border-radius:12px;padding:16px;background:var(--accent-light);position:relative">';
      html+='<div style="position:absolute;top:-10px;left:50%;transform:translateX(-50%);background:var(--accent);color:var(--on-accent);font-size:10px;font-weight:700;padding:3px 10px;border-radius:20px;white-space:nowrap">-17% · 2 mois offerts</div>';
      html+='<div style="font-weight:700;font-size:15px;color:var(--accent-ink);margin-bottom:4px">📆 Annuel</div>';
      html+='<div style="font-size:26px;font-weight:800;font-family:\'Sora\',sans-serif;margin-bottom:2px">55'+getSym()+'<span style="font-size:13px;font-weight:400;color:var(--text2)">/an</span></div>';
      html+='<div style="font-size:12px;color:var(--text3);margin-bottom:12px">soit 4,58€/mois</div>';
      html+='<button onclick="window.open(\''+STRIPE_LINKS.sub_year+'\',\'_blank\')" style="width:100%;background:var(--accent);color:var(--on-accent);border:none;border-radius:8px;padding:9px;font-size:13px;font-weight:700;cursor:pointer;font-family:\'Plus Jakarta Sans\',sans-serif">💳 S\'abonner →</button>';
      html+='</div>';
      // Carte lifetime
      html+='<div style="border:2px solid #8b5cf6;border-radius:12px;padding:16px;background:rgba(139,92,246,.06)">';
      html+='<div style="font-weight:700;font-size:15px;color:#8b5cf6;margin-bottom:4px">🔑 Licence à vie</div>';
      html+='<div style="font-size:26px;font-weight:800;font-family:\'Sora\',sans-serif;margin-bottom:2px;color:#8b5cf6">80'+getSym()+'<span style="font-size:13px;font-weight:400;color:var(--text2)"> une fois</span></div>';
      html+='<div style="font-size:12px;color:var(--text3);margin-bottom:12px">Rentable dès 20 mois</div>';
      html+='<button onclick="window.open(\''+STRIPE_LINKS.lifetime+'\',\'_blank\')" style="width:100%;background:linear-gradient(135deg,#8b5cf6,#6d28d9);color:#fff;border:none;border-radius:8px;padding:9px;font-size:13px;font-weight:700;cursor:pointer;font-family:\'Plus Jakarta Sans\',sans-serif">🚀 Payer 80€ →</button>';
      html+='</div>';
      html+='</div>';
      html+='<div style="margin-top:14px;font-size:12px;color:var(--text3);display:flex;align-items:center;gap:6px"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>Paiement sécurisé par <strong style="color:#635bff;margin:0 3px">Stripe</strong> · CB, Apple Pay, Google Pay</div>';
    }
    pi.innerHTML=html;
  }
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
    podium_membres:!!(E("conf-podium")||{}).checked
  };
  var _regleAdh=lireConfAdhesion();
  if(_regleAdh===false){_sc_fin(false,"Vérifiez la règle d'augmentation du fonds d'adhésion (onglet Règles d'argent).");if(typeof cfgOnglet==="function")cfgOnglet("argent");return;}
  if(_regleAdh!==undefined)data.regle_adhesion=_regleAdh;
  var logoEl=E("conf-logo-preview-data");if(logoEl&&logoEl.value)data.logo_url=logoEl.value;
  sb.from("associations").update(data).eq("id",CA.id).then(function(r){
    if(r.error){_sc_fin(false,"Erreur : "+r.error.message);return;}
    Object.assign(CA,data);applyConf();updCycleInfo();
    _sc_fin(true,"✅ Réglages enregistrés");
  },function(e){_sc_fin(false,"Erreur réseau : "+(e&&e.message||e));});
}

