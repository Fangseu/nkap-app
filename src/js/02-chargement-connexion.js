// ── Invitations (test d'intrusion 22/12/2026) ─────────────────────────────────
// Un compte n'est rattaché à une invitation que s'il présente le code secret du lien « Rejoindre »
// reçu par e-mail (ou par le message du bureau) : sans confirmation d'e-mail, n'importe qui pouvait
// s'inscrire avec l'adresse d'un invité et prendre sa place. Le code est gardé le temps de l'inscription.
function _nkInvitationDemande(){
  try{
    var p=new URLSearchParams(location.search),code=(p.get("invitation")||"").toLowerCase(),em=(p.get("email")||"").toLowerCase().trim();
    if(!/^[0-9a-f]{32}$/.test(code))return !!_nkInvitationLue();
    localStorage.setItem("nk_invitation",JSON.stringify({code:code,email:em,t:Date.now(),compte:p.get("compte")==="1"}));
    p.delete("invitation");p.delete("email");p.delete("compte");var q=p.toString();
    history.replaceState(null,"",location.pathname+(q?"?"+q:"")+location.hash);
    return true;
  }catch(e){return false;}
}
function _nkInvitationLue(){
  try{
    var x=JSON.parse(localStorage.getItem("nk_invitation")||"null");
    if(!x||!/^[0-9a-f]{32}$/.test(x.code||"")||Date.now()-(x.t||0)>30*864e5){localStorage.removeItem("nk_invitation");return null;}
    return x;
  }catch(e){return null;}
}
function _nkInvitationOublier(){try{localStorage.removeItem("nk_invitation");}catch(e){}}
// Écran de connexion ouvert depuis le lien « Rejoindre » : onglet inscription, e-mail pré-rempli
function _nkInvitationEcran(){
  var x=_nkInvitationLue();if(!x)return;
  var lp=E("landing-page");if(lp)lp.style.display="none";
  aTab(x.compte?0:1); // compte Nkap. déjà existant : onglet « Se connecter »
  var re=E("rg-email");if(re&&x.email)re.value=x.email;
  var le=E("li-email");if(le&&x.email)le.value=x.email;
  var am=E("auth-msg");
  if(am){
    am.className="";
    am.style.cssText="background:rgba(26,158,122,.1);border:1px solid rgba(62,207,142,.4);border-radius:10px;padding:12px 14px;margin-bottom:16px;font-size:13px;color:var(--text2);line-height:1.45";
    am.innerHTML=x.compte?"👋 <strong>Bienvenue !</strong> Connectez-vous avec votre mot de passe Nkap. habituel pour rejoindre votre nouvelle association.":"👋 <strong>Bienvenue !</strong> Choisissez votre mot de passe pour rejoindre votre association. Vous avez déjà un compte Nkap. ? Utilisez l'onglet « Se connecter ».";
    am.classList.remove("hidden");
  }
}
function afficherInvitationAConfirmer(){
  showSS("app");
  sH("page-dashboard",
    '<div style="max-width:500px;margin:60px auto;padding:20px"><div class="card">'+
    '<div class="card-title">📧 Encore une étape</div>'+
    '<p style="font-size:14px;color:var(--text2);line-height:1.5;margin-bottom:12px">Une association vous a invité(e) avec l\'adresse <strong>'+esc(CU&&CU.email||"")+'</strong>. Pour la rejoindre, ouvrez le lien <strong>« Rejoindre l\'association »</strong> de l\'e-mail d\'invitation que vous avez reçu (vérifiez vos spams).</p>'+
    '<p style="font-size:13px;color:var(--text3);margin-bottom:14px">Ce lien personnel protège votre compte : sans lui, quelqu\'un d\'autre pourrait se faire passer pour vous. Vous ne le trouvez plus ? Demandez au bureau de votre association de vous le renvoyer.</p>'+
    '<button onclick="doLogout()" style="background:none;border:1px solid var(--border);color:var(--text2);border-radius:8px;padding:8px 18px;font-size:13px;cursor:pointer;width:100%">Se déconnecter</button>'+
    '</div></div>');
  return "admin";
}

function chargeD(){
  var em=(CU.email||"").toLowerCase().trim();
  var inv=_nkInvitationLue();
  var lier=Promise.resolve();
  if(inv){
    lier=sb.rpc("lier_mes_invitations",{p_code:inv.code}).then(function(r){
      if(r&&!r.error&&r.data>0){_nkInvitationOublier();return;}
      if(inv.email&&inv.email!==em)toastErr("Ce lien d'invitation est destiné à "+inv.email+" : connectez-vous avec cette adresse.");
      else _nkInvitationOublier(); // code déjà utilisé ou invitation retirée
    },function(){});
  }
  return lier.then(function(){return sb.from("utilisateurs").select("*,associations(*)").eq("auth_user_id",CU.id);}).then(function(res){
    var rows=(res.data||[]).filter(function(r){return r.associations;});
    if(rows.length===1) return routerUtilisateur(rows[0]);
    if(rows.length>1)   return choisirAssociation(rows);
    if(!em) return afficherErreurCompte();
    // Aucune association : fondateur dont l'association reste à créer, ou invité sans son lien
    var asso=creerAssoEnAttente();
    if(asso) return asso;
    return sb.rpc("invitation_en_attente",{p_email:em}).then(function(ck){
      if(ck&&!ck.error&&ck.data===true) return afficherInvitationAConfirmer();
      return afficherErreurCompte();
    },function(){return afficherErreurCompte();});
  });
}

// Fondateur inscrit avec confirmation d'e-mail : son association n'a pas pu être créée à l'inscription
// (pas encore de session). Le nom a été gardé avec le compte : on la crée à la première connexion.
// Version des conditions générales (/cgu.html) acceptées à la création d'une association : à changer avec la date de la page.
var NK_CGU_VERSION="2026-12-22";

function creerAssoEnAttente(){
  var md=(CU&&CU.user_metadata)||{};
  if(!md.nkap_assoc||window._creationAssoFaite) return null;
  window._creationAssoFaite=true;
  return sb.rpc("creer_mon_association",{p_nom:md.nkap_assoc,p_prenom:md.prenom||null,p_nom_famille:md.nom||null,p_cgu:md.nkap_cgu||null}).then(function(r){
    if(r.error){console.warn("[inscription] création de l'association impossible",r.error);return afficherErreurCompte();}
    return chargeD();
  });
}

function choisirAssociation(rows){
  // Afficher un écran de sélection d'association
  showSS("auth");
  var html=
    '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px">'+
    '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:16px;padding:36px;max-width:440px;width:100%">'+
    '<div style="text-align:center;margin-bottom:28px">'+
    '<div style="font-family:\'DM Serif Display\',serif;font-size:28px;color:var(--accent-ink);margin-bottom:8px">Nkap.</div>'+
    '<div style="font-size:16px;font-weight:700;color:var(--text);margin-bottom:6px">Choisissez votre association</div>'+
    '<div style="font-size:13px;color:var(--text2)">Votre email est lié à '+rows.length+' associations. Laquelle souhaitez-vous rejoindre ?</div>'+
    '</div>'+
    '<div style="display:flex;flex-direction:column;gap:10px">';

  rows.forEach(function(ud){
    var role=(ud.role||"admin").toLowerCase();
    var roleBadge=role==="admin"
      ? '<span style="font-size:10px;padding:2px 8px;border-radius:20px;background:rgba(26,158,122,.15);color:var(--accent-ink)">Admin</span>'
      : '<span style="font-size:10px;padding:2px 8px;border-radius:20px;background:rgba(26,158,122,.1);color:var(--green)">Membre</span>';
    var ini=esc((ud.associations.nom||"?").slice(0,2).toUpperCase());
    html+=
      '<button onclick="selectionnerAssociation(\''+ud.id+'\')" '+
      'style="display:flex;align-items:center;gap:14px;background:var(--bg3);border:1px solid var(--border);border-radius:12px;padding:16px;cursor:pointer;text-align:left;transition:all .2s;width:100%" '+
      'onmouseover="this.style.borderColor=\'var(--accent)\';this.style.background=\'rgba(245,200,66,.04)\'" '+
      'onmouseout="this.style.borderColor=\'var(--border)\';this.style.background=\'var(--bg3)\'">'+
      '<div style="width:44px;height:44px;border-radius:50%;background:rgba(245,200,66,.12);border:1px solid rgba(26,158,122,.3);display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:700;color:var(--accent-ink);flex-shrink:0">'+ini+'</div>'+
      '<div style="flex:1;min-width:0">'+
      '<div style="font-size:14px;font-weight:600;color:var(--text);margin-bottom:3px">'+esc(ud.associations.nom)+'</div>'+
      '<div style="font-size:12px;color:var(--text3)">'+roleBadge+'</div>'+
      '</div>'+
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text3)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>'+
      '</button>';
  });

  html+=
    '</div>'+
    '<button onclick="doLogout()" style="margin-top:20px;width:100%;background:none;border:1px solid var(--border);color:var(--text3);border-radius:8px;padding:9px;font-size:13px;cursor:pointer;font-family:\'DM Sans\',sans-serif">'+
    'Se déconnecter</button>'+
    '</div></div>';

  // Injecter dans l'écran auth
  var authEl=E("screen-auth");
  if(authEl){
    var picker=document.createElement("div");
    picker.id="asso-picker";
    picker.style.cssText="position:absolute;inset:0;background:var(--bg3);z-index:200";
    picker.innerHTML=html;
    authEl.appendChild(picker);
  }

  // Stocker les lignes pour y accéder depuis selectionnerAssociation
  window._assoRows=rows;
}

function selectionnerAssociation(udId){
  var ud=window._assoRows&&window._assoRows.find(function(r){return r.id===udId;});
  if(!ud)return;
  var p=E("asso-picker");if(p)p.remove();
  window._assoRows=null;
  routerUtilisateur(ud);
}

function routerUtilisateur(ud){
  // Restart notif interval à chaque changement d'association
  if(typeof restartNotifInterval==="function")setTimeout(restartNotifInterval,3000);
  if(!ud) return afficherErreurCompte();
  if(ud.associations){
    CA=ud.associations;
    return _routerSuite(ud);
  }
  return sb.from("associations").select("*").eq("id",ud.association_id).single().then(function(r){
    if(!r.data) return afficherErreurCompte();
    CA=r.data;
    window._userRole=(r.data._role||"admin").toLowerCase();
    ud.associations=r.data;
    return _routerSuite(ud);
  });
}
function _routerSuite(ud){
  var role=(ud.role||"admin").toLowerCase();
  window._userRole=role; // Définir le rôle global
  if(role==="membre"){
    showSS("membre");
    updSBMembre(ud);
    chargeMembrePortal(ud);
    return "membre";
  }
  showSS("app");
  window._tachesPret=false; // « Mes tâches » attend la détection du rôle bureau (plus bas)
  rDash();
  updSB(ud);
  return refreshCache().then(function(){
    initMonEspaceMembre();
    return loadBureau();
  }).then(function(){
    return loadDelegations();
  }).then(function(){
    detecterRoleBureau();
    appliquerPermissionsBureau();
    checkSuperAdmin(); // toujours après appliquerPermissionsBureau qui remet les nav-section visibles
    _activerMasquageLectureSeule();
    window._tachesPret=true;_tachesAt=0;
    majTaches(true);
    return "admin";
  });
}
// Vérifie si l'admin connecté est aussi un membre de l'association
// et affiche/masque le bouton "Mon espace membre" en conséquence
function initMonEspaceMembre(){
  var btn=E('btn-mon-espace-membre');
  if(!btn||!CU)return;
  var email=(CU.email||'').toLowerCase().trim();
  if(!email){btn.style.display='none';return;}
  var m=MC.find(function(x){return (x.email||'').toLowerCase().trim()===email;});
  if(m){
    window._monMembreId=m.id;
    btn.style.display='flex';
  }else{
    window._monMembreId=null;
    btn.style.display='none';
  }
}

// Bascule vers l'espace membre personnel (admin → membre)
function ouvrirEspaceMembre(){
  if(!CU)return;
  var br=E('btn-retour-admin');
  if(br)br.style.display='inline-flex';
  // Passer temporairement en vue membre sans changer le rôle réel
  chargeMembrePortal({email:CU.email,prenom:'',nom:''});
}

// Retour à l'interface admin depuis l'espace membre
function retourAdmin(){
  var br=E('btn-retour-admin');
  if(br)br.style.display='none';
  showSS('app');
}

function afficherErreurCompte(){
  showSS("app");
  sH("page-dashboard",
    '<div style="max-width:500px;margin:60px auto;padding:20px">'+
    '<div class="alert alert-error" style="margin-bottom:16px">Compte non configuré. Votre compte n\'est pas lié à une association.</div>'+
    '<div class="card">'+
    '<div class="card-title">Que faire ?</div>'+
    '<p style="font-size:13px;color:var(--text2);margin-bottom:12px">Si vous êtes un <strong>membre</strong>, votre administrateur doit d\'abord activer votre accès depuis <em>Configuration → Accès membres</em>, puis vous transmettre les instructions.</p>'+
    '<p style="font-size:13px;color:var(--text2);margin-bottom:12px">Si vous êtes <strong>admin</strong>, vérifiez la table <code>utilisateurs</code> dans Supabase.</p>'+
    '<div style="font-size:11px;color:var(--text3);margin-bottom:4px">Votre auth_user_id :</div>'+
    '<div style="background:var(--bg3);border-radius:8px;padding:10px;font-size:12px;font-family:monospace;word-break:break-all;color:var(--accent-ink)">'+(CU?CU.id:"inconnu")+'</div>'+
    '<div style="font-size:11px;color:var(--text3);margin:8px 0 4px">Votre email :</div>'+
    '<div style="background:var(--bg3);border-radius:8px;padding:10px;font-size:12px;font-family:monospace;color:var(--accent-ink)">'+(CU?CU.email:"inconnu")+'</div>'+
    '<button onclick="doLogout()" style="margin-top:16px;background:none;border:1px solid var(--border);color:var(--text2);border-radius:8px;padding:8px 18px;font-size:13px;cursor:pointer;width:100%">Se déconnecter</button>'+
    '</div></div>'
  );
  return "admin";
}
var _cacheTime=0,_cachePromise=null;
function refreshCache(force){
  if(!CA)return Promise.resolve();
  if(!force&&MC.length&&(Date.now()-_cacheTime)<10000)return Promise.resolve();
  if(_cachePromise)return _cachePromise;
  _cachePromise=Promise.all([
    sb.from("membres").select("*").eq("association_id",CA.id).order("nom"),
    sb.from("fonds_adhesion").select("membre_id,solde").eq("association_id",CA.id)
  ]).then(function(rs){
    MC=rs[0].data||[];
    FC={};(rs[1].data||[]).forEach(function(f){FC[f.membre_id]=+f.solde;});
    sH("sb-count",""+MC.filter(function(m){return m.statut==="actif";}).length);
    _cacheTime=Date.now();
    _cachePromise=null;
  }).catch(function(e){
    // Sans ce reset, une seule erreur réseau bloquait tous les appels suivants
    // (même promesse rejetée renvoyée) jusqu'au rechargement de la page.
    _cachePromise=null;
    console.error("[refreshCache]",e);
    toastWarn("Connexion difficile : certaines données ne sont peut-être pas à jour.");
  });
  return _cachePromise;
}
function updSB(ud){
  checkSuperAdmin();
  var nom=((ud.prenom||"")+" "+(ud.nom||"")).trim()||CU.email;
  E("sb-nom").textContent=(CA&&CA.nom)||"Nkap.";
  E("sb-plan").textContent="Plan "+((CA&&CA.plan)||"gratuit");
  if(E("sb-user"))E("sb-user").textContent=nom;
  if(E("sb-role"))E("sb-role").textContent=ud.role||"Admin";
  if(E("sb-av"))E("sb-av").textContent=nom.slice(0,2).toUpperCase();
  // Afficher le bouton "Changer d'association" si l'utilisateur est dans plusieurs assos
  if(CU) sb.from("utilisateurs").select("id").eq("auth_user_id",CU.id).then(function(r){
    var btn=E("btn-switch-asso");
    if(btn&&r.data&&r.data.length>1)btn.style.display="block";
  });
  applyConf();
}
function applyConf(){
  if(!CA)return;
  if(CA.logo_url){var inp=E("conf-logo-preview-data");if(inp)inp.value=CA.logo_url;var prev=E("conf-logo-img");if(prev){prev.src=CA.logo_url;prev.style.display="block";}var noImg=E("conf-logo-noimg");if(noImg)noImg.style.display="none";}
  nkPalette(CA.couleur_accent);
  var m={"cf-nom":"nom","cf-heure":"heure_reunion","cf-t1":"tranche1_max","cf-t2":"tranche2_max"};
  Object.keys(m).forEach(function(k){var e=E(k);if(e&&CA[m[k]])e.value=CA[m[k]];});
  function sv(id,v){var e=E(id);if(e&&v!=null)e.value=v;}
  sv("cf-col",CA.couleur_accent||"#1a9e7a");sv("cf-col-hex",CA.couleur_accent||"#1a9e7a");
  sv("cf-m1",CA.tranche1_montant||2.5);sv("cf-m2",CA.tranche2_montant||5);
  sv("cf-am",CA.montant_amende_absence||15);sv("cf-nba",CA.nb_absences_avant_amende||3);
  sv("cf-mr",CA.mois_reset||10);sv("cf-dr",CA.duree_remboursement||3);
  if(typeof nkDiscAppliquer==="function")nkDiscAppliquer();
}
function doSetup(){
  var url=gV("setup-url"),key=gV("setup-key");
  if(!url||!key){showSUErr("Remplissez les deux champs.");return;}
  if(url.indexOf("https://")!==0){showSUErr("URL doit commencer par https://");return;}
  if(key.indexOf("eyJ")!==0){showSUErr("La cle commence par eyJ...");return;}
  SB_URL=url;SB_KEY=key;
  E("setup-err").classList.add("hidden");
  initSB(url,key);
}
function showSUErr(msg){var e=E("setup-err");e.textContent=msg;e.classList.remove("hidden");}
function resetSU(){if(!confirm("Changer les cles Supabase?"))return;location.reload();}
function togglePwd(inputId, btn){
  var inp=document.getElementById(inputId);
  if(!inp)return;
  var showing=inp.type==="text";
  inp.type=showing?"password":"text";
  var showIcon=btn.querySelector('svg:first-child');
  var hideIcon=btn.querySelector('svg:last-child');
  if(showIcon)showIcon.style.display=showing?"":"none";
  if(hideIcon)hideIcon.style.display=showing?"none":"";
}
function aTab(i){
  document.querySelectorAll(".auth-tab").forEach(function(t,j){t.classList.toggle("active",i===j);});
  E("f-login").classList.toggle("hidden",i!==0);
  E("f-register").classList.toggle("hidden",i!==1);
  E("auth-msg").classList.add("hidden");
}
function showAM(msg,type){var e=E("auth-msg");e.className="al al-"+(type||"e");e.textContent=msg;e.classList.remove("hidden");}
function doLogin(){
  var email=gV("li-email"),pwd=E("li-pwd").value;
  if(!email||!pwd){showAM("Remplissez email et mot de passe.");return;}
  var btn=E("btn-li");btn.innerHTML='<span class="spin"></span>';btn.disabled=true;
  sb.auth.signInWithPassword({email:email,password:pwd}).then(function(r){
    btn.innerHTML="Se connecter";btn.disabled=false;
    if(r.error)showAM(r.error.message.indexOf("Invalid")>=0?"Email ou mot de passe incorrect.":r.error.message);
  });
}
function doRegister(){
  var asso=gV("rg-asso"),prenom=gV("rg-prenom"),nom=gV("rg-nom"),email=gV("rg-email"),pwd=E("rg-pwd").value;
  if(!prenom||!nom||!email||!pwd){showAM("Tous les champs sont requis.");return;}
  if(pwd.length<8){showAM("Mot de passe: minimum 8 caractères.");return;}
  var emailN=email.toLowerCase().trim();
  var btn=E("btn-rg");btn.innerHTML='<span class="spin"></span> Création en cours…';btn.disabled=true;

  // Membre invité ? La personne n'est pas encore connectée : la base ne la laisse pas lire « utilisateurs »,
  // d'où la fonction invitation_en_attente (oui/non seulement). Une invitation passe avant le champ « association » :
  // sinon un membre qui le remplit crée une association vide au lieu de rejoindre la sienne (19/12/2026).
  sb.rpc("invitation_en_attente",{p_email:emailN})
    .then(function(ck){
      var pending=!ck.error&&ck.data===true;
      if(!pending&&!asso){btn.innerHTML="Créer mon espace gratuit";btn.disabled=false;showAM("Aucune invitation trouvée pour cet e-mail. Vérifiez qu'il s'agit bien de l'adresse donnée à votre association, ou renseignez le nom de l'association à créer.");return;}
      // Création d'une association : les conditions générales doivent être acceptées (case obligatoire)
      var cgu=E("rg-cgu");
      if(!pending&&!(cgu&&cgu.checked)){
        btn.innerHTML="Créer mon espace gratuit";btn.disabled=false;
        var zc=E("rg-cgu-zone");if(zc)zc.style.display="";
        showAM("Pour créer votre association, cochez la case d'acceptation des conditions générales d'utilisation.");return;
      }

      // Le nom de l'association voyage avec le compte : si l'e-mail doit d'abord être confirmé,
      // l'association est créée à la première connexion (creerAssoEnAttente dans chargeD).
      var meta=pending?{prenom:prenom,nom:nom}:{nkap_assoc:asso,nkap_cgu:NK_CGU_VERSION,prenom:prenom,nom:nom};
      sb.auth.signUp({email:emailN,password:pwd,options:{emailRedirectTo:null,data:meta}}).then(function(r){
        if(r.error){
          btn.innerHTML="Créer mon espace gratuit";btn.disabled=false;
          var msg=r.error.message.toLowerCase();
          if(msg.indexOf("already")>=0||msg.indexOf("registered")>=0){
            aTab(0);var le=E("li-email");if(le)le.value=emailN;
            showAM("Un compte existe déjà avec cet e-mail : connectez-vous (ou « Mot de passe oublié »).");
          } else if(msg.indexOf("rate limit")>=0){
            showAM("Trop de tentatives pour le moment. Réessayez dans une heure.");
          } else {showAM(r.error.message);}
          return;
        }

        if(pending){
          // ── MEMBRE INVITÉ : pas de nouvelle association ; chargeD rattache l'invitation (même e-mail) à la connexion ──
          btn.innerHTML="Créer mon espace gratuit";btn.disabled=false;
          if(r.data&&r.data.session){
            CU=r.data.session.user;
            chargeD();
            return;
          }
          aTab(0);
          var liEmail=E("li-email");if(liEmail)liEmail.value=emailN;
          var authMsg=E("auth-msg");
          authMsg.className="";
          authMsg.style.cssText="background:rgba(26,158,122,.1);border:1px solid rgba(62,207,142,.4);border-radius:10px;padding:16px;text-align:center;margin-bottom:16px;";
          authMsg.innerHTML=
            '<div style="font-size:22px;margin-bottom:8px">✅</div>'+
            '<div style="font-weight:700;color:var(--green);font-size:15px;margin-bottom:6px">Compte activé !</div>'+
            '<div style="font-size:13px;color:var(--text2);line-height:1.5">Connectez-vous avec<br><strong style="color:var(--text)">'+esc(emailN)+'</strong></div>'+
            '<div style="font-size:12px;color:var(--text3);margin-top:10px">Vous accéderez directement à votre espace membre.</div>';
          authMsg.classList.remove("hidden");
          return;
        }

        // ── NOUVEAU FONDATEUR : l'association est créée côté base (fonction creer_mon_association),
        //    tout de suite si la session est ouverte, sinon à la première connexion après confirmation de l'e-mail ──
        function finInscription(){
          btn.innerHTML="Créer mon espace gratuit";btn.disabled=false;
          aTab(0);
          var liEmail=E("li-email");if(liEmail)liEmail.value=emailN;
          var authMsg=E("auth-msg");authMsg.className="";
          authMsg.style.cssText="background:rgba(26,158,122,.1);border:1px solid rgba(62,207,142,.4);border-radius:10px;padding:16px;text-align:center;margin-bottom:16px;";
          authMsg.innerHTML=
            '<div style="font-size:22px;margin-bottom:8px">📧</div>'+
            '<div style="font-weight:700;color:var(--green);font-size:15px;margin-bottom:6px">Compte créé !</div>'+
            '<div style="font-size:13px;color:var(--text2);line-height:1.5">Email de confirmation envoyé à<br><strong style="color:var(--text)">'+emailN+'</strong></div>'+
            '<div style="font-size:12px;color:var(--text3);margin-top:10px">Vérifiez vos spams, puis connectez-vous : votre espace « '+esc(asso)+' » sera prêt à la première connexion.</div>';
          authMsg.classList.remove("hidden");
        }
        if(!(r.data&&r.data.session)){finInscription();return;}
        CU=r.data.session.user;
        sb.rpc("creer_mon_association",{p_nom:asso,p_prenom:prenom,p_nom_famille:nom,p_cgu:NK_CGU_VERSION}).then(function(rc){
          btn.innerHTML="Créer mon espace gratuit";btn.disabled=false;
          if(rc.error){showAM("Erreur à la création de l'association : "+rc.error.message);return;}
          window._creationAssoFaite=true;
          chargeD().then(function(role){if(role!=="membre"){showSS("app");rDash();}});
        });
      }).catch(function(e){
        btn.innerHTML="Créer mon espace gratuit";btn.disabled=false;
        showAM("Erreur inattendue: "+(e&&e.message?e.message:e));
      });
    });
}
function ouvrirFormulaireNouveauMdp(){
  // Fermer toute modale existante
  var old=E('new-pwd-modal');if(old)old.remove();
  var modal=document.createElement('div');
  modal.id='new-pwd-modal';
  modal.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.75);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
  modal.innerHTML=
    '<div style="background:var(--bg2);border-radius:16px;padding:28px;max-width:380px;width:100%;border:1px solid var(--border)">'+
    '<div style="font-size:17px;font-weight:700;color:var(--text);margin-bottom:6px">🔑 Nouveau mot de passe</div>'+
    '<div style="font-size:13px;color:var(--text2);margin-bottom:18px">Choisissez un nouveau mot de passe pour votre compte.</div>'+
    '<div class="form-group" style="margin-bottom:12px">'+
    '<label style="font-size:12px;color:var(--text2)">Nouveau mot de passe</label>'+
    '<input type="password" id="new-pwd-input" placeholder="••••••••" style="width:100%" minlength="6">'+
    '</div>'+
    '<div class="form-group" style="margin-bottom:16px">'+
    '<label style="font-size:12px;color:var(--text2)">Confirmer le mot de passe</label>'+
    '<input type="password" id="new-pwd-confirm" placeholder="••••••••" style="width:100%" minlength="6" onkeydown="if(event.key===\'Enter\')enregistrerNouveauMdp()">'+
    '</div>'+
    '<div id="new-pwd-msg" class="hidden" style="font-size:13px;margin-bottom:12px;padding:10px;border-radius:8px"></div>'+
    '<button onclick="enregistrerNouveauMdp()" id="btn-new-pwd" style="width:100%;background:var(--accent);color:var(--on-accent);border:none;border-radius:8px;padding:11px;font-size:14px;font-weight:700;cursor:pointer">✅ Enregistrer le nouveau mot de passe</button>'+
    '</div>';
  document.body.appendChild(modal);
  setTimeout(function(){var i=E('new-pwd-input');if(i)i.focus();},100);
}

async function enregistrerNouveauMdp(){
  var pwd=E('new-pwd-input');
  var confirm2=E('new-pwd-confirm');
  var msg=E('new-pwd-msg');
  var btn=E('btn-new-pwd');
  var p=pwd?pwd.value:'';
  var c=confirm2?confirm2.value:'';

  function showMsg(txt,ok){
    if(msg){
      msg.style.background=ok?'rgba(62,207,142,.1)':'rgba(244,100,95,.1)';
      msg.style.color=ok?'var(--green)':'var(--red)';
      msg.textContent=txt;
      msg.classList.remove('hidden');
    }
  }

  if(!p||p.length<6){showMsg('⚠️ Le mot de passe doit faire au moins 6 caractères.',false);return;}
  if(p!==c){showMsg('⚠️ Les mots de passe ne correspondent pas.',false);return;}

  if(btn){btn.disabled=true;btn.textContent='Enregistrement…';}
  var r=await sb.auth.updateUser({password:p});
  if(r.error){
    showMsg('❌ '+r.error.message,false);
    if(btn){btn.disabled=false;btn.textContent='✅ Enregistrer le nouveau mot de passe';}
  } else {
    showMsg('✅ Mot de passe mis à jour ! Redirection…',true);
    setTimeout(function(){
      var m=E('new-pwd-modal');if(m)m.remove();
      window.location.hash='app';
    },2000);
  }
}

function dofPwd(){
  // Créer une modale propre (prompt() bloqué sur mobile/PWA)
  var old=E('forgot-pwd-modal');if(old)old.remove();
  var modal=document.createElement('div');
  modal.id='forgot-pwd-modal';
  modal.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
  modal.innerHTML=
    '<div style="background:var(--bg2);border-radius:16px;padding:28px;max-width:380px;width:100%;border:1px solid var(--border)">'+
    '<div style="font-size:17px;font-weight:700;color:var(--text);margin-bottom:6px">🔑 Mot de passe oublié</div>'+
    '<div style="font-size:13px;color:var(--text2);margin-bottom:18px">Entrez votre email. Vous recevrez un lien pour réinitialiser votre mot de passe.</div>'+
    '<div class="form-group" style="margin-bottom:16px">'+
    '<label style="font-size:12px;color:var(--text2)">Email</label>'+
    '<input type="email" id="forgot-email-input" placeholder="vous@email.com" style="width:100%" onkeydown="if(event.key===\'Enter\')envoyerLienReinit()">'+
    '</div>'+
    '<div id="forgot-msg" class="hidden" style="font-size:13px;margin-bottom:12px;padding:10px;border-radius:8px"></div>'+
    '<div style="display:flex;gap:10px">'+
    '<button onclick="document.getElementById(\'forgot-pwd-modal\').remove()" style="flex:1;background:var(--bg3);border:1px solid var(--border);color:var(--text2);border-radius:8px;padding:10px;font-size:13px;cursor:pointer">Annuler</button>'+
    '<button onclick="envoyerLienReinit()" id="btn-forgot" style="flex:1;background:var(--accent);color:var(--on-accent);border:none;border-radius:8px;padding:10px;font-size:13px;font-weight:600;cursor:pointer">Envoyer le lien</button>'+
    '</div></div>';
  document.body.appendChild(modal);
  modal.addEventListener('click',function(e){if(e.target===modal)modal.remove();});
  setTimeout(function(){var i=E('forgot-email-input');if(i)i.focus();},100);
}

function envoyerLienReinit(){
  var input=E('forgot-email-input');
  var msg=E('forgot-msg');
  var btn=E('btn-forgot');
  var email=input?input.value.trim():'';
  if(!email){
    if(msg){msg.style.background='rgba(244,100,95,.1)';msg.style.color='var(--red)';msg.textContent='⚠️ Entrez votre email.';msg.classList.remove('hidden');}
    return;
  }
  if(btn){btn.disabled=true;btn.textContent='Envoi…';}
  // URL de redirection après reset — l'app elle-même
  // Sans « #… » : Supabase ajoute lui-même #access_token=…&type=recovery (un double # cassait le lien)
  var redirectUrl=window.location.origin+window.location.pathname;
  sb.auth.resetPasswordForEmail(email,{redirectTo:redirectUrl}).then(function(r){
    if(btn){btn.disabled=false;btn.textContent='Envoyer le lien';}
    if(r.error){
      if(msg){msg.style.background='rgba(244,100,95,.1)';msg.style.color='var(--red)';msg.textContent='❌ '+r.error.message;msg.classList.remove('hidden');}
    } else {
      if(msg){msg.style.background='rgba(62,207,142,.1)';msg.style.color='var(--green)';msg.textContent='✅ Lien envoyé ! Vérifiez votre boîte email (et vos spams).';msg.classList.remove('hidden');}
      if(input)input.disabled=true;
      if(btn)btn.style.display='none';
      setTimeout(function(){var m=E('forgot-pwd-modal');if(m)m.remove();},4000);
    }
  });
}
function doLogout(){
  stopNotifInterval(); // ← nettoyage avant signOut
  CU=null;CA=null;MC=[];FC={};
  var p=E("asso-picker");if(p)p.remove();
  window._assoRows=null;
  window._DEMO_MODE=false;
  var b=E("demo-banner");if(b)b.remove();
  sb.auth.signOut().then(function(){
    retourAccueil();
  });
}
// Après une déconnexion : retour à la page d'accueil publique (sans « #app », qui rouvrirait l'écran de connexion)
function retourAccueil(){window.location.replace(window.location.pathname||'/');}

