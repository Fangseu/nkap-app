// ================================================================
// Abonnement de l'association (depuis le 18/12/2026, sql/2026-12-18_abonnements.sql)
// Offres : essai 30 jours · mensuel 10 € · annuel 100 € · 2 ans 168 € · 3 ans 200 € · offert (superadmin).
// (« a_vie » 200 € une fois n'est plus vendu depuis le 21/12/2026 ; reste reconnu pour une association qui l'aurait.)
// Pas de date de fin (plan_expire_at vide) = aucune limite (associations d'avant).
// Date dépassée : 7 jours de grâce (bandeau), puis lecture seule pour le bureau
// (la base refuse aussi les écritures : policies abo_ro_*) ; le portail des membres reste ouvert.
// Paiement : netlify/functions/stripe-checkout (prix fixés côté serveur) → Stripe → stripe-webhook.
// ================================================================
var NK_OFFRES={
  mensuel:{prix:10,lib:"Mensuel",per:"/ mois",note:"Résiliable à tout moment",icone:"📅"},
  annuel:{prix:100,lib:"Annuel",per:"/ an",note:"8,33 € par mois · 2 mois offerts",icone:"📆"},
  deux_ans:{prix:168,lib:"2 ans",per:"/ 2 ans",note:"7 € par mois · payé en une fois",icone:"🗓️"},
  trois_ans:{prix:200,lib:"3 ans",per:"/ 3 ans",note:"5,56 € par mois · payé en une fois",icone:"🏆",badge:"Le moins cher"}
};
var NK_GRACE_JOURS=7;
var NK_PLAN_LIB={essai:"Essai gratuit",mensuel:"Abonnement mensuel",annuel:"Abonnement annuel",deux_ans:"Abonnement 2 ans",trois_ans:"Abonnement 3 ans",a_vie:"Licence à vie",offert:"Accès offert"};
var NK_OFFRES_VENTE=["mensuel","annuel","deux_ans","trois_ans"];

// État de l'abonnement : illimite | actif | bientot | grace | lecture
function nkAboEtat(a){
  a=a||(typeof CA!=="undefined"?CA:null)||{};
  var fin=a.plan_expire_at?new Date(a.plan_expire_at):null,J=86400000,now=Date.now();
  var e={plan:a.plan||"gratuit",lib:NK_PLAN_LIB[a.plan]||"Accès complet",fin:fin,stripe:a.stripe_statut||null,auto:a.stripe_statut==="actif"};
  if(!fin||isNaN(fin)||a.plan==="a_vie"){e.statut="illimite";return e;}
  e.jours=Math.ceil((fin.getTime()-now)/J);
  e.finGrace=new Date(fin.getTime()+NK_GRACE_JOURS*J);
  e.joursGrace=Math.ceil((e.finGrace.getTime()-now)/J);
  if(now>=e.finGrace.getTime())e.statut="lecture";
  else if(now>=fin.getTime())e.statut="grace";
  else if(e.jours<=7&&!e.auto)e.statut="bientot";
  else e.statut="actif";
  return e;
}
function _aboDate(d){return d?d.toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"}):"";}
function _aboEstAdmin(){return window._aboRole==="admin";}
function _aboPortailVisible(){var mb=E("mb-content");return !!(mb&&mb.offsetParent!==null);}

// ── Lecture seule quand l'abonnement est terminé (grâce passée), pour le bureau seulement
function _aboLectureSeule(){
  if(typeof CA==="undefined"||!CA||!_aboEstAdmin()||_aboPortailVisible())return false;
  return nkAboEtat().statut==="lecture";
}
(function(){
  if(typeof _estLectureSeule==="function"){
    var _l0=_estLectureSeule;
    _estLectureSeule=function(){return _l0.apply(this,arguments)||_aboLectureSeule();};
  }
  if(typeof _msgLectureSeule==="function"){
    var _m0=_msgLectureSeule;
    _msgLectureSeule=function(){
      return _aboLectureSeule()?"🔒 Lecture seule — l'abonnement de l'association est terminé. Renouvelez-le dans Configuration → Abonnement.":_m0.apply(this,arguments);
    };
  }
})();

// ── Bandeau (bas à gauche) : fin proche, période de grâce, lecture seule
function nkAboMaj(){
  var b=E("nk-abo-bandeau");
  var e=(typeof CA!=="undefined"&&CA)?nkAboEtat():null;
  var montrer=e&&_aboEstAdmin()&&!window._supportActif&&!_aboPortailVisible()&&["bientot","grace","lecture"].indexOf(e.statut)>=0;
  if(montrer&&e.statut==="bientot"){try{if(sessionStorage.getItem("nk_abo_ferme")===CA.id)montrer=false;}catch(x){}}
  if(!montrer){if(b)b.remove();return;}
  if(!b){b=document.createElement("div");b.id="nk-abo-bandeau";document.body.appendChild(b);}
  var rouge=e.statut!=="bientot";
  b.style.cssText="position:fixed;left:14px;bottom:14px;z-index:9000;max-width:360px;background:"+(rouge?"#fff1f0":"#fff8e6")+";border:1px solid "+(rouge?"#f5b5b0":"#f3d58a")+";color:#3a2a00;border-radius:12px;padding:12px 14px;box-shadow:0 6px 24px rgba(0,0,0,.15);font-size:13px;line-height:1.45";
  var txt;
  if(e.statut==="bientot")txt="⏳ <b>"+esc(e.lib)+"</b> : fin "+(e.jours<=1?"demain":"dans "+e.jours+" jours")+" ("+_aboDate(e.fin)+").";
  else if(e.statut==="grace")txt="⚠️ <b>"+esc(e.lib)+" terminé</b> le "+_aboDate(e.fin)+". Lecture seule dans "+e.joursGrace+" jour"+(e.joursGrace>1?"s":"")+" sans renouvellement.";
  else txt="🔒 <b>Lecture seule</b> : l'abonnement est terminé. Vous pouvez tout consulter et exporter ; pour saisir à nouveau, renouvelez-le.";
  b.innerHTML='<div>'+txt+'</div><div style="display:flex;gap:8px;margin-top:9px;align-items:center">'+
    '<button type="button" onclick="nkAboOuvrir()" style="background:var(--accent);color:var(--on-accent);border:none;border-radius:8px;padding:7px 14px;font-weight:700;font-size:12.5px;cursor:pointer">'+(e.statut==="bientot"?"Choisir une offre":"Renouveler")+'</button>'+
    (e.statut==="bientot"?'<button type="button" onclick="nkAboFermer()" style="background:none;border:none;color:#7a6a40;font-size:12px;cursor:pointer">Plus tard</button>':'')+'</div>';
}
function nkAboFermer(){try{sessionStorage.setItem("nk_abo_ferme",CA.id);}catch(e){}nkAboMaj();}
function nkAboOuvrir(){
  if(typeof ouvrirConfig==="function")ouvrirConfig("asso");else G("configuration");
  setTimeout(function(){var c=E("cfg-abonnement");if(c)c.scrollIntoView({behavior:"smooth",block:"start"});},350);
}

// ── Carte « 💳 Abonnement » de Configuration (appelée par loadConf, 20-taches-sidebar-creation.js)
function nkAboRendu(){
  var pi=E("cf-plan");if(!pi||typeof CA==="undefined"||!CA)return;
  var e=nkAboEtat(),fin=_aboDate(e.fin),peutPayer=_aboEstAdmin()&&!window._supportActif;
  var rouge="var(--red)",vert="var(--green)";
  var badge=function(t,c){return '<span style="background:'+c+'22;color:'+c+';border:1px solid '+c+'55;padding:4px 12px;border-radius:20px;font-size:12.5px;font-weight:700">'+t+'</span>';};
  var h='<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:14px">',phrase="",offres=[];
  if(e.statut==="illimite"){
    h+=badge(e.plan==="a_vie"?"🔑 Licence à vie":esc(e.lib),e.plan==="a_vie"?"#8b5cf6":vert);
    phrase=e.plan==="a_vie"?"Accès à vie — aucun renouvellement. Merci pour votre confiance 🙏":"Accès complet, sans date de fin.";
  }else if(e.statut==="lecture"){
    h+=badge("🔒 Lecture seule",rouge);
    phrase="L'abonnement s'est terminé le "+fin+". Le bureau peut tout consulter et exporter, mais plus rien saisir. Tout redevient normal dès le paiement.";
    offres=NK_OFFRES_VENTE;
  }else if(e.statut==="grace"){
    h+=badge("⚠️ Terminé le "+fin,rouge);
    phrase="Encore "+e.joursGrace+" jour"+(e.joursGrace>1?"s":"")+" de saisie possible, puis lecture seule pour le bureau. Choisissez une offre pour continuer.";
    offres=NK_OFFRES_VENTE;
  }else if(e.stripe==="impaye"){
    h+=badge("⚠️ Paiement refusé",rouge);
    phrase="Le dernier prélèvement a échoué. Mettez à jour votre carte via « Gérer mon abonnement ». Accès complet jusqu'au "+fin+".";
  }else if(e.auto){
    h+=badge("✅ "+esc(e.lib),vert);
    phrase="Renouvelé automatiquement le "+fin+". Merci pour votre confiance 🙏";
  }else if(e.stripe==="annule_fin"||e.stripe==="annule"){
    h+=badge(esc(e.lib)+" résilié",'#d97706');
    phrase="Accès complet jusqu'au "+fin+", sans renouvellement. Vous pouvez reprendre une offre à tout moment.";
    offres=NK_OFFRES_VENTE;
  }else if(e.plan==="essai"){
    h+=badge("🎁 Essai gratuit",e.statut==="bientot"?'#d97706':vert);
    phrase="Jusqu'au "+fin+" ("+e.jours+" jour"+(e.jours>1?"s":"")+"). Abonnez-vous quand vous voulez : <b>vos jours d'essai restants sont conservés</b>, le premier prélèvement a lieu à la fin de l'essai. Plus la durée choisie est longue, moins c'est cher.";
    offres=NK_OFFRES_VENTE;
  }else{
    h+=badge(esc(e.lib),e.statut==="bientot"?'#d97706':vert);
    phrase="Accès complet jusqu'au "+fin+".";
    offres=NK_OFFRES_VENTE;
  }
  h+='</div><div style="font-size:13.5px;color:var(--text2);margin-bottom:14px;line-height:1.5">'+phrase+'</div>';
  if(peutPayer&&offres.length){
    h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">';
    offres.forEach(function(k){
      var o=NK_OFFRES[k],vie=k==="trois_ans",c=vie?"#8b5cf6":"var(--accent)";
      h+='<div style="border:2px solid '+c+';border-radius:12px;padding:15px;background:'+(vie?"rgba(139,92,246,.06)":"var(--accent-light)")+';position:relative">'+
        (o.badge?'<div style="position:absolute;top:-10px;left:50%;transform:translateX(-50%);background:#8b5cf6;color:#fff;font-size:10px;font-weight:700;padding:3px 10px;border-radius:20px;white-space:nowrap">'+o.badge+'</div>':'')+
        '<div style="font-weight:700;font-size:15px;color:'+(vie?"#8b5cf6":"var(--accent-ink)")+';margin-bottom:4px">'+o.icone+' '+o.lib+'</div>'+
        '<div style="font-size:26px;font-weight:800;font-family:\'Sora\',sans-serif;margin-bottom:2px">'+o.prix+' €<span style="font-size:13px;font-weight:400;color:var(--text2)"> '+o.per+'</span></div>'+
        '<div style="font-size:12px;color:var(--text3);margin-bottom:12px">'+o.note+'</div>'+
        '<button type="button" onclick="nkAboPayer(\''+k+'\',this)" style="width:100%;background:'+(vie?"linear-gradient(135deg,#8b5cf6,#6d28d9)":"var(--accent)")+';color:'+(vie?"#fff":"var(--on-accent)")+';border:none;border-radius:8px;padding:9px;font-size:13px;font-weight:700;cursor:pointer">'+"💳 Choisir "+(o.per.indexOf("ans")>0?"l'offre "+o.lib:o.lib.toLowerCase())+'</button></div>';
    });
    h+='</div>';
  }
  if(peutPayer&&CA.stripe_customer_id)h+='<div style="margin-top:14px"><button type="button" class="btn btn-sm" onclick="nkAboPortail(this)">⚙️ Gérer mon abonnement (carte, factures, résiliation)</button></div>';
  h+='<div id="cf-plan-paiements"></div>';
  if(offres.length&&peutPayer)h+='<div style="margin-top:12px;font-size:12px;color:var(--text3)">🔒 Paiement sécurisé par <strong style="color:#635bff">Stripe</strong> · carte, Apple Pay, Google Pay. Prix en euros, pour toute l\'association.</div>';
  pi.innerHTML=h;
  // Derniers paiements (journal du webhook)
  sb.from("abonnement_paiements").select("created_at,type,offre,montant,devise,facture_url").eq("association_id",CA.id).order("created_at",{ascending:false}).limit(6).then(function(r){
    var z=E("cf-plan-paiements");if(!z||!r||r.error||!(r.data||[]).length)return;
    z.innerHTML='<div style="margin-top:16px;font-size:12px;text-transform:uppercase;letter-spacing:.5px;color:var(--text3);margin-bottom:6px">Derniers paiements</div>'+
      r.data.map(function(p){
        return '<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--border);font-size:13px"><span>'+new Date(p.created_at).toLocaleDateString("fr-FR")+' · '+esc(NK_PLAN_LIB[p.offre]||p.offre||"")+'</span><span style="color:'+(p.type==="echec"?"var(--red)":"var(--text)")+'">'+(p.type==="echec"?"refusé ":"")+fmt(+p.montant||0)+' €'+
          (p.facture_url&&/^https:\/\//.test(p.facture_url)?' · <a href="'+esc(p.facture_url)+'" target="_blank" rel="noopener">facture</a>':'')+'</span></div>';
      }).join("");
  },function(){});
}

function _aboAppel(corps,btn){
  if(btn){btn.disabled=true;btn._t=btn.textContent;btn.textContent="Ouverture de Stripe…";}
  var rendre=function(){if(btn){btn.disabled=false;btn.textContent=btn._t;}};
  return sb.auth.getSession().then(function(s){
    var jeton=s&&s.data&&s.data.session&&s.data.session.access_token;
    if(!jeton)throw new Error("Session expirée : reconnectez-vous.");
    return fetch("/.netlify/functions/stripe-checkout",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+jeton},body:JSON.stringify(corps)});
  }).then(function(r){return r.json().catch(function(){return {};}).then(function(j){if(!r.ok||!j.url)throw new Error(j.erreur||"Paiement indisponible pour le moment.");return j.url;});})
    .then(function(url){window.location.href=url;},function(e){rendre();toastWarn(e.message);});
}
function nkAboPayer(offre,btn){
  if(!NK_OFFRES[offre]||!CA)return;
  _aboAppel({action:"payer",association_id:CA.id,offre:offre},btn);
}
function nkAboPortail(btn){if(CA)_aboAppel({action:"portail",association_id:CA.id},btn);}

// ── Retour de Stripe (?abonnement=ok|annule|retour) : on attend la confirmation du webhook
function _aboRetourStripe(){
  var p;try{p=new URLSearchParams(location.search);}catch(e){return;}
  var v=p.get("abonnement");if(!v)return;
  p.delete("abonnement");var q=p.toString();
  try{history.replaceState(null,"",location.pathname+(q?"?"+q:"")+location.hash);}catch(e){}
  var n=0,t=setInterval(function(){
    if(++n>120){clearInterval(t);return;}
    if(typeof CA==="undefined"||!CA||!window.sb)return;
    clearInterval(t);
    if(v==="annule"){toastWarn("Paiement annulé : rien n'a été débité.");return;}
    if(v!=="ok"){_aboRelire();return;}
    toastOk("Merci ! Paiement reçu — activation de l'abonnement…");
    var avant=(CA.plan||"")+"|"+(CA.plan_expire_at||"")+"|"+(CA.stripe_statut||""),k=0;
    var u=setInterval(function(){
      _aboRelire().then(function(ch){
        var apres=(CA.plan||"")+"|"+(CA.plan_expire_at||"")+"|"+(CA.stripe_statut||"");
        if(apres!==avant){clearInterval(u);toastOk("✅ Abonnement activé : "+(NK_PLAN_LIB[CA.plan]||CA.plan)+". Merci !");if(nkAboEtat().statut!=="lecture"&&window._aboEtaitLecture)location.reload();}
        else if(++k>=10){clearInterval(u);toastWarn("Le paiement est en cours de confirmation : l'abonnement s'affichera d'ici quelques minutes.");}
      });
    },3000);
  },250);
}
function _aboRelire(){
  return sb.from("associations").select("plan,plan_expire_at,stripe_statut,stripe_customer_id").eq("id",CA.id).single().then(function(r){
    if(r&&r.data){window._aboEtaitLecture=window._aboEtaitLecture||nkAboEtat().statut==="lecture";Object.assign(CA,r.data);nkAboMaj();var p=E("page-configuration");if(p&&p.classList.contains("active"))nkAboRendu();}
  },function(){});
}

// Après chaque ouverture de l'espace (_routerSuite) : bandeau ; notification « ?onglet=abonnement »
(function(){
  if(typeof _routerSuite==="function"){
    var _rs=_routerSuite;
    _routerSuite=function(ud){
      window._aboRole=((ud&&ud.role)||"admin").toLowerCase();
      var r=_rs.apply(this,arguments);
      Promise.resolve(r).then(function(){setTimeout(nkAboMaj,600);},function(){});
      return r;
    };
  }
  if(typeof _nkOuvrirOnglet==="function"){
    var _o0=_nkOuvrirOnglet;
    _nkOuvrirOnglet=function(o){
      if(o==="abonnement"&&_aboEstAdmin()&&!_aboPortailVisible()){nkAboOuvrir();return true;}
      return _o0.apply(this,arguments);
    };
  }
  _aboRetourStripe();
  setInterval(nkAboMaj,15*60000);
})();
