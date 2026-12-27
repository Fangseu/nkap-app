// ================================================================
// MODULE ACCÈS MEMBRES (admin)
// ================================================================
function initAccesMembres(){
  // Peupler le select avec les membres ayant un email
  var sel=E("acces-select-membre");
  if(!sel)return;
  var opts='<option value="">— Choisir un membre —</option>';
  MC.filter(function(m){return m.email&&m.statut==="actif";}).forEach(function(m){
    opts+='<option value="'+m.id+'" data-email="'+esc(m.email)+'" data-prenom="'+esc(m.prenom)+'" data-nom="'+esc(m.nom)+'">'+esc(m.prenom)+" "+esc(m.nom)+" — "+esc(m.email)+"</option>";
  });
  sel.innerHTML=opts;
  chargeAccesMembres();
}

function chargeAccesMembres(){
  if(!CA)return;
  sb.from("utilisateurs").select("*").eq("association_id",CA.id).eq("role","membre").then(function(r){
    var utilisateurs=r.data||[];
    var html="";
    if(!utilisateurs.length){
      html='<div class="empty" style="padding:20px 0">Aucun membre avec accès pour l\'instant</div>';
    } else {
      html='<div style="display:flex;flex-direction:column;gap:0;border:1px solid var(--border);border-radius:10px;overflow:hidden">';
      utilisateurs.forEach(function(u,i){
        var m=MC.find(function(x){return (x.email||"").toLowerCase()===(u.email||"").toLowerCase();});
        var nom=m?(m.prenom+" "+m.nom):(u.prenom||"")+" "+(u.nom||"");
        var ini=nom.trim().slice(0,2).toUpperCase()||"??";
        var brd=i>0?"border-top:1px solid var(--border);":"";
        html+='<div style="display:flex;align-items:center;gap:12px;padding:12px 16px;'+brd+'background:var(--bg2)">'+
          '<div style="width:36px;height:36px;border-radius:50%;background:var(--accent);color:var(--on-accent);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;flex-shrink:0">'+ini+'</div>'+
          '<div style="flex:1;min-width:0">'+
            '<div style="font-size:14px;font-weight:600;color:var(--text)">'+nom.trim()+'</div>'+
            '<div style="font-size:12px;color:var(--text3)">'+esc(u.email)+'</div>'+
          '</div>'+
          '<span class="badge badge-green" style="font-size:11px">Accès actif</span>'+
          '<button onclick="revoquerAcces(\''+u.auth_user_id+'\',\''+nom.trim()+'\')" style="background:none;border:1px solid rgba(244,100,95,.4);color:var(--red);border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer;white-space:nowrap" onmouseover="this.style.background=\'rgba(244,100,95,.08)\'" onmouseout="this.style.background=\'none\'">Révoquer</button>'+
        '</div>';
      });
      html+='</div>';
    }
    var el=E("acces-liste");if(el)el.innerHTML=html;
  });
}

function inviterMembre(){
  var sel=E("acces-select-membre");
  if(!sel||!sel.value){showAccesMsg("Sélectionnez un membre","e");return;}
  var opt=sel.options[sel.selectedIndex];
  var email=opt.getAttribute("data-email");
  var prenom=opt.getAttribute("data-prenom");
  var nom=opt.getAttribute("data-nom");
  if(!email){showAccesMsg("Ce membre n'a pas d'email renseigné sur sa fiche. Modifiez sa fiche d'abord.","e");return;}
  var emailN=email.toLowerCase().trim();
  if(!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(emailN)){showAccesMsg("L'email de cette fiche (« "+emailN+" ») n'est pas valide. Corrigez la fiche du membre d'abord.","e");return;}
  // L'admin qui choisit sa propre fiche n'a pas besoin d'un 2e accès : le bouton « Mon espace membre » suffit
  var monEmail=(CU&&CU.email||"").toLowerCase().trim();
  if(emailN===monEmail){showAccesMsg("C'est votre propre fiche : pas besoin d'accès. Utilisez le bouton « 👤 Mon espace membre » du menu.","w");return;}

  sb.from("utilisateurs").select("id,auth_user_id,role").eq("association_id",CA.id).eq("email",emailN).then(function(r){
    var existant=r.data&&r.data.length>0?r.data[0]:null;

    // Déjà actif (auth_user_id lié)
    if(existant&&existant.auth_user_id){
      showAccesMsg(prenom+" "+nom+" a déjà un accès actif","w");
      return;
    }

    // Déjà pré-enregistré mais pas encore connecté → juste ré-afficher le message
    if(existant&&!existant.auth_user_id){
      envoyerBienvenue(prenom,emailN);ouvrirModalInvitation(prenom,nom,emailN,true);
      return;
    }

    // Nouveau : insérer la ligne
    sb.from("utilisateurs").insert({
      association_id:CA.id,
      email:emailN,
      prenom:prenom,
      nom:nom,
      role:"membre",
      auth_user_id:null
    }).then(function(ins){
      if(ins.error){
        // Si erreur RLS → expliquer clairement
        if(ins.error.code==="42501"||ins.error.message.indexOf("row-level")>=0||ins.error.message.indexOf("policy")>=0){
          showAccesMsg("Erreur de permission RLS. Exécutez le SQL ci-dessus dans Supabase pour autoriser cette opération.","e");
        } else {
          showAccesMsg("Erreur : "+ins.error.message,"e");
        }
        return;
      }
      envoyerBienvenue(prenom,emailN);ouvrirModalInvitation(prenom,nom,emailN,true);
      chargeAccesMembres();
    });
  });
}

// E-mail de bienvenue = invitation à créer son compte (renvoyé si l'admin réactive un accès en attente)
function envoyerBienvenue(prenom,email,compteExistant){
  if(!CA||!email)return;
  envoyerEmail(email,compteExistant?'👋 '+CA.nom+' vous attend sur Nkap.':'👋 Bienvenue dans '+CA.nom+' — créez votre compte Nkap.','bienvenue',{assoc:CA.nom,prenom:prenom||'',email:email,compte_existant:!!compteExistant});
}

function ouvrirModalInvitation(prenom,nom,email,mailEnvoye){
  var base=window.location.origin+window.location.pathname;
  // Lien personnel « Rejoindre » : contient le code secret de l'invitation (exigé pour rattacher le compte)
  function texte(lien,avecCode){
    return "Bonjour "+prenom+",\n\n"+
    "Votre administrateur vous a donné accès à votre espace membre sur Nkap..\n\n"+
    (avecCode?"Ouvrez ce lien personnel (ne le transférez pas) : "+lien+"\n\n"+
      "1. Choisissez un mot de passe (ou connectez-vous si vous avez déjà un compte)\n"+
      "2. Utilisez l'email : "+email+"\n\n"
    :"Connectez-vous ici : "+lien+"\n\n"+
      "1. Cliquez sur \"Créer un compte\"\n"+
      "2. Utilisez l'email : "+email+"\n"+
      "3. Choisissez un mot de passe\n\n")+
    "Vous verrez directement votre tableau de bord personnel.";
  }
  var msg=texte(base,false);
  sb.from("utilisateurs").select("code_invitation").eq("association_id",CA.id).eq("email",email).is("auth_user_id",null).limit(1).then(function(r){
    var code=r&&!r.error&&r.data&&r.data[0]&&r.data[0].code_invitation;
    var t=E("inv-msg-txt");
    if(code&&t)t.value=texte(base+"?invitation="+encodeURIComponent(code)+"&email="+encodeURIComponent(email),true);
  },function(){});

  // Injecter directement sous la liste dans la carte accès membres
  var zone=E("acces-msg-invitation");
  if(!zone){
    zone=document.createElement("div");
    zone.id="acces-msg-invitation";
    var ref=E("acces-liste");
    if(ref&&ref.parentNode)ref.parentNode.insertBefore(zone,ref.nextSibling);
    else{var c=E("card-acces-membres");if(c)c.appendChild(zone);}
  }
  zone.innerHTML=
    '<div style="background:var(--bg3);border:1.5px solid var(--accent);border-radius:12px;padding:20px;margin:14px 0">'+
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">'+
    '<div style="font-size:14px;font-weight:700;color:var(--text)">✅ Accès activé — '+esc(prenom)+' '+esc(nom)+'</div>'+
    '<button onclick="E(\'acces-msg-invitation\').innerHTML=\'\'" style="background:none;border:none;color:var(--text3);font-size:18px;cursor:pointer;line-height:1">×</button>'+
    '</div>'+
    (mailEnvoye?'<p style="font-size:13px;color:var(--green);margin:0 0 8px">📧 E-mail d\'invitation envoyé à <strong>'+esc(email)+'</strong>.</p>':'')+
    '<p style="font-size:13px;color:var(--text2);margin:0 0 10px">'+(mailEnvoye?'Vous pouvez aussi lui transmettre ce message (WhatsApp, SMS…) :':'Copiez ce message et transmettez-le au membre (WhatsApp, SMS, email…) :')+'</p>'+
    '<textarea id="inv-msg-txt" readonly style="width:100%;height:200px;font-size:12px;font-family:monospace;background:var(--bg2);border:1px solid var(--border);border-radius:8px;padding:10px;color:var(--text);resize:vertical;box-sizing:border-box;line-height:1.6">'+esc(msg)+'</textarea>'+
    '<button onclick="copierInvitation()" style="margin-top:10px;width:100%;background:var(--accent);color:var(--on-accent);border:none;border-radius:8px;padding:11px;font-size:13px;font-weight:700;cursor:pointer">📋 Copier le message</button>'+
    '</div>';
  // Scroll jusqu'à la zone
  setTimeout(function(){zone.scrollIntoView({behavior:"smooth",block:"center"});},100);
}

function copierInvitation(){
  var t=E("inv-msg-txt");
  if(!t)return;
  t.select();
  if(navigator.clipboard){
    navigator.clipboard.writeText(t.value).then(function(){
      showAccesMsg("✅ Message copié ! Collez-le dans WhatsApp ou votre email.","s");
    });
  } else {
    document.execCommand("copy");
    showAccesMsg("✅ Message copié !","s");
  }
}

function revoquerAcces(authUid,nom){
  if(!confirm("Révoquer l'accès de "+nom+" ?\nIl ne pourra plus se connecter à son espace membre."))return;
  sb.from("utilisateurs").delete().eq("auth_user_id",authUid).eq("association_id",CA.id).then(function(r){
    if(r.error){showAccesMsg("Erreur : "+r.error.message,"e");return;}
    showAccesMsg("Accès de "+nom+" révoqué.","s");
    chargeAccesMembres();
  });
}

function showAccesMsg(msg,type){
  var e=E("acces-msg");
  if(!e)return;
  var cls={s:"al al-s",e:"al al-e",w:"al al-w"}[type]||"al al-s";
  e.className=cls;e.textContent=msg;e.classList.remove("hidden");
  setTimeout(function(){e.classList.add("hidden");},5000);
}

// ================================================================
// MULTI-ADMIN
// ================================================================
function initMultiAdmin(){
  chargeAdmins();
}

function chargeAdmins(){
  if(!CA)return;
  var el=E("admin-liste");if(!el)return;
  sb.from("utilisateurs").select("*").eq("association_id",CA.id).eq("role","admin").then(function(r){
    var admins=r.data||[];
    if(!admins.length){el.innerHTML='<div class="empty">Aucun admin trouvé</div>';return;}
    var h='<div style="display:flex;flex-direction:column;gap:0;border:1px solid var(--border);border-radius:10px;overflow:hidden">';
    admins.forEach(function(a,i){
      var nom=((a.prenom||"")+" "+(a.nom||"")).trim()||a.email||"—";
      var ini=nom.slice(0,2).toUpperCase();
      var isMe=a.auth_user_id===CU.id;
      var support=!!a.support_jusqu_a; // accès support temporaire : se coupe depuis la carte « Accès support Nkap »
      var brd=i>0?"border-top:1px solid var(--border);":"";
      h+='<div style="display:flex;align-items:center;gap:12px;padding:12px 16px;'+brd+'background:var(--bg2)">'+
        '<div style="width:36px;height:36px;border-radius:50%;background:'+(isMe?"var(--accent)":"rgba(26,158,122,.15)")+';color:'+(isMe?"var(--on-accent)":"var(--accent-ink)")+';display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;flex-shrink:0">'+ini+'</div>'+
        '<div style="flex:1;min-width:0">'+
        '<div style="font-size:14px;font-weight:600;color:var(--text)">'+esc(nom)+(isMe?' <span style="font-size:11px;color:var(--text3)">(vous)</span>':'')+'</div>'+
        '<div style="font-size:12px;color:var(--text3)">'+esc(support?"Accès temporaire jusqu'au "+new Date(a.support_jusqu_a).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):(a.email||"—"))+'</div>'+
        '</div>'+
        (support?'<span class="badge badge-blue" style="font-size:11px">🛟 Support</span>':'<span class="badge badge-green" style="font-size:11px">Admin</span>')+
        (!isMe&&!support?'<button class="btn-suppr-admin" data-id="'+a.id+'" data-nom="'+esc(nom)+'" style="background:none;border:1px solid rgba(244,100,95,.4);color:var(--red);border-radius:6px;padding:5px 10px;font-size:11px;cursor:pointer">Retirer</button>':'')+
        '</div>';
    });
    h+='</div>';
    el.innerHTML=h;
    el.querySelectorAll(".btn-suppr-admin").forEach(function(btn){
      btn.addEventListener("click",function(){
        retirerAdmin(this.dataset.id,this.dataset.nom);
      });
    });
  });
}

function ajouterAdmin(){
  var prenom=(E("admin-prenom")||{}).value.trim();
  var nom=(E("admin-nom")||{}).value.trim();
  var email=(E("admin-email")||{}).value.trim().toLowerCase();
  if(!email){showAdminMsg("Email requis","e");return;}

  // Vérifier si déjà dans la table
  sb.from("utilisateurs").select("id,role").eq("association_id",CA.id).eq("email",email).then(function(r){
    if(r.data&&r.data.length>0){
      var existing=r.data[0];
      if(existing.role==="admin"){showAdminMsg("Cet email est déjà administrateur","w");return;}
      // Promouvoir membre en admin
      sb.from("utilisateurs").update({role:"admin",prenom:prenom||existing.prenom,nom:nom||existing.nom}).eq("id",existing.id).then(function(u){
        if(u.error){showAdminMsg("Erreur : "+u.error.message,"e");return;}
        showAdminMsg("✅ "+email+" est maintenant administrateur","s");
        clearAdminForm();chargeAdmins();
      });
      return;
    }
    // Créer nouvelle entrée admin pré-enregistré
    sb.from("utilisateurs").insert({
      association_id:CA.id,
      email:email,
      prenom:prenom||"",
      nom:nom||"",
      role:"admin",
      auth_user_id:null
    }).then(function(ins){
      if(ins.error){showAdminMsg("Erreur : "+ins.error.message,"e");return;}
      showAdminMsg("✅ Admin ajouté — transmettez-lui le lien de l'app pour qu'il crée son compte avec cet email","s");
      clearAdminForm();chargeAdmins();
    });
  });
}

function retirerAdmin(id,nom){
  if(admins&&admins.length<=1){showAdminMsg("Impossible — il doit rester au moins 1 admin","e");return;}
  if(!confirm("Retirer les droits admin de "+nom+" ?\nIl n'aura plus accès à la gestion de l'association."))return;
  sb.from("utilisateurs").delete().eq("id",id).eq("association_id",CA.id).then(function(r){
    if(r.error){showAdminMsg("Erreur : "+r.error.message,"e");return;}
    showAdminMsg("Accès admin retiré pour "+nom,"s");
    chargeAdmins();
  });
}

function clearAdminForm(){
  if(E("admin-prenom"))E("admin-prenom").value="";
  if(E("admin-nom"))E("admin-nom").value="";
  if(E("admin-email"))E("admin-email").value="";
}

function showAdminMsg(msg,type){
  var e=E("admin-msg");if(!e)return;
  e.className="al al-"+(type==="s"?"s":type==="w"?"w":"e");
  e.textContent=msg;e.classList.remove("hidden");
  if(type==="s")setTimeout(function(){e.classList.add("hidden");},5000);
}

// ================================================================
// SIGNATAIRES PV
// ================================================================
function initSignataires(){
  var opts='<option value="">— Sélectionner —</option>'+
    MC.filter(function(m){return m.statut==="actif";}).map(function(m){
      return '<option value="'+m.id+'">'+esc(m.prenom)+' '+esc(m.nom)+'</option>';
    }).join("");
  var ps=E("sig-president");if(ps)ps.innerHTML=opts;
  var ss=E("sig-secretaire");if(ss)ss.innerHTML=opts;
  // Charger valeurs sauvegardées
  var saved=null;try{saved=JSON.parse(localStorage.getItem("mboa-signataires")||"{}");}catch(e){}
  if(saved){
    if(ps&&saved.president)ps.value=saved.president;
    if(ss&&saved.secretaire)ss.value=saved.secretaire;
  }
  // Appliquer aux membres (role fictif en mémoire pour genererPV)
  appliquerSignataires(saved);
}

function sauvegarderSignataires(){
  var ps=E("sig-president"),ss=E("sig-secretaire");
  var data={president:ps?ps.value:"",secretaire:ss?ss.value:""};
  try{localStorage.setItem("mboa-signataires",JSON.stringify(data));}catch(e){}
  appliquerSignataires(data);
}

function appliquerSignataires(data){
  if(!data)return;
  MC.forEach(function(m){delete m.role;});
  if(data.president){var p=MC.find(function(m){return m.id===data.president;});if(p)p.role="president";}
  if(data.secretaire){var s=MC.find(function(m){return m.id===data.secretaire;});if(s)s.role="secretaire";}
}

// ================================================================
// GESTION DU BUREAU (module Membres → onglet Bureau)
// ================================================================

var _bureauCache={};
var _delegationsCache=[];

function getBureau(){return _bureauCache;}

// Charge le bureau depuis Supabase (avec fallback localStorage)
function loadBureau(){
  if(!CA)return Promise.resolve({});
  return sb.from('bureau')
    .select('president_id,tresorier_id,secretaire_id,commissaire_id,censeur_id,autres_postes,date_debut')
    .eq('association_id',CA.id)
    .maybeSingle()
    .then(function(r){
      if(r.data){
        _bureauCache={
          president:r.data.president_id,
          tresorier:r.data.tresorier_id,
          secretaire:r.data.secretaire_id,
          commissaire:r.data.commissaire_id,
          censeur:r.data.censeur_id,
          autres:Array.isArray(r.data.autres_postes)?r.data.autres_postes:[],
          dateDebut:r.data.date_debut
        };
      }else{
        // Fallback: migration depuis localStorage si la table est vide
        try{_bureauCache=JSON.parse(localStorage.getItem('nkap-bureau')||'{}');}catch(e){_bureauCache={};}
      }
      return _bureauCache;
    });
}

// Upsert bureau dans Supabase (UNIQUE sur association_id)
function _saveBureauSB(presId,tresId,secId,dateDebut,comId,censId,autres){
  if(!CA)return Promise.resolve({});
  return sb.from('bureau').upsert({
    association_id:CA.id,
    president_id:presId||null,
    tresorier_id:tresId||null,
    secretaire_id:secId||null,
    commissaire_id:comId||null,
    censeur_id:censId||null,
    autres_postes:_postesValides(autres),
    date_debut:dateDebut||null
  },{onConflict:'association_id'});
}

// Archive l'ancien bureau dans historique_bureaux
function _archiveBureauSB(ancien,dateFin){
  if(!CA||(!ancien.president&&!ancien.tresorier&&!ancien.secretaire&&!ancien.commissaire&&!ancien.censeur&&!(ancien.autres||[]).length))return Promise.resolve({});
  return sb.from('historique_bureaux').insert({
    association_id:CA.id,
    president_id:ancien.president||null,
    tresorier_id:ancien.tresorier||null,
    secretaire_id:ancien.secretaire||null,
    commissaire_id:ancien.commissaire||null,
    censeur_id:ancien.censeur||null,
    autres_postes:_postesValides(ancien.autres),
    date_debut:ancien.dateDebut||null,
    date_fin:dateFin
  });
}

// Postes informatifs libres : [{poste, membre_id}] (aucun droit dans l'application)
function _postesValides(l){
  return (l||[]).filter(function(x){return x&&x.poste&&String(x.poste).trim()&&x.membre_id;})
    .map(function(x){return {poste:String(x.poste).trim().slice(0,60),membre_id:x.membre_id};});
}
function _renderPostesForm(l){
  var el=E('bureau-autres-liste');if(!el)return;
  var opts='<option value="">— Sélectionner —</option>'+MC.filter(function(m){return m.statut==='actif';}).map(function(m){
    return '<option value="'+m.id+'">'+esc(m.prenom)+' '+esc(m.nom)+'</option>';
  }).join('');
  el.innerHTML=(l||[]).map(function(x,i){
    return '<div class="bureau-autre-ligne" style="display:flex;gap:8px;align-items:center;margin-bottom:6px">'+
      '<input type="text" class="bureau-autre-poste" placeholder="Ex : Conseiller, Chargé culturel…" value="'+esc(x.poste||'')+'" style="flex:1">'+
      '<select class="bureau-autre-membre" style="flex:1">'+opts+'</select>'+
      '<button type="button" class="btn btn-secondary btn-sm" style="width:auto" onclick="retirerPosteBureau('+i+')">✕</button></div>';
  }).join('');
  var sels=el.querySelectorAll('.bureau-autre-membre');
  (l||[]).forEach(function(x,i){if(sels[i]&&x.membre_id)sels[i].value=x.membre_id;});
}
function _lirePostesForm(){
  var out=[];
  document.querySelectorAll('#bureau-autres-liste .bureau-autre-ligne').forEach(function(row){
    out.push({poste:row.querySelector('.bureau-autre-poste').value,membre_id:row.querySelector('.bureau-autre-membre').value});
  });
  return out;
}
function ajouterPosteBureau(){var l=_lirePostesForm();l.push({poste:'',membre_id:''});_renderPostesForm(l);}
function retirerPosteBureau(i){var l=_lirePostesForm();l.splice(i,1);_renderPostesForm(l);}

function _bNom(id){
  if(!id)return null;
  var m=MC.find(function(x){return x.id===id;});
  return m?(m.prenom+' '+m.nom).trim():null;
}
function _bCard(icon,titre,nom,roleKey){
  return '<div style="background:var(--bg3);border:1px solid var(--border);border-radius:12px;padding:16px;text-align:center">'+
    '<div style="font-size:22px;margin-bottom:8px">'+icon+'</div>'+
    '<div style="font-size:11px;text-transform:uppercase;letter-spacing:.8px;color:var(--text3);margin-bottom:6px">'+titre+'</div>'+
    '<div style="font-size:14px;font-weight:600;color:'+(nom?'var(--text)':'var(--text3)')+'">'+( nom||'— Non nommé —')+'</div>'+
    (roleKey&&nom?'<div id="bureau-acces-'+roleKey+'" style="min-height:22px;margin-top:6px"></div>':'')+
    '</div>';
}

function switchMbAdminTab(tab,el){
  ['liste','bureau'].forEach(function(t){
    var p=E('mb-tab-'+t);if(p)p.style.display=t===tab?'':'none';
  });
  document.querySelectorAll('#mb-tabs .tab').forEach(function(t){t.classList.remove('active');});
  if(el&&el.classList)el.classList.add('active');
  if(tab==='bureau')rBureau();
}

function rBureau(){
  loadBureau().then(function(b){_renderBureau(b);});
}

function _renderBureau(b){
  var membres=MC.filter(function(m){return m.statut==='actif';});
  var opts='<option value="">— Sélectionner —</option>'+membres.map(function(m){
    return '<option value="'+m.id+'">'+esc(m.prenom)+' '+esc(m.nom)+'</option>';
  }).join('');
  ['bureau-president','bureau-tresorier','bureau-secretaire','bureau-commissaire','bureau-censeur','renouv-president','renouv-tresorier','renouv-secretaire','renouv-commissaire','renouv-censeur'].forEach(function(id){
    var el=E(id);if(el)el.innerHTML=opts;
  });
  if(b.president&&E('bureau-president'))E('bureau-president').value=b.president;
  if(b.tresorier&&E('bureau-tresorier'))E('bureau-tresorier').value=b.tresorier;
  if(b.secretaire&&E('bureau-secretaire'))E('bureau-secretaire').value=b.secretaire;
  if(b.commissaire&&E('bureau-commissaire'))E('bureau-commissaire').value=b.commissaire;
  if(b.censeur&&E('bureau-censeur'))E('bureau-censeur').value=b.censeur;
  if(E('bureau-date-debut'))E('bureau-date-debut').value=b.dateDebut||td();
  _renderPostesForm(b.autres||[]);

  var nomP=_bNom(b.president),nomT=_bNom(b.tresorier),nomS=_bNom(b.secretaire),nomC=_bNom(b.commissaire),nomCe=_bNom(b.censeur);
  var autres=_postesValides(b.autres);
  var hasBureau=!!(nomP||nomT||nomS||nomC||nomCe||autres.length);
  var disp=E('bureau-actuel-display'),vide=E('bureau-actuel-vide');
  if(hasBureau&&disp){
    disp.style.display='';if(vide)vide.style.display='none';
    disp.innerHTML=
      _bCard('🎖️','Président(e)',nomP,'president')+
      _bCard('💰','Trésorier(e)',nomT,'tresorier')+
      _bCard('📋','Secrétaire',nomS,'secretaire')+
      _bCard('🔍','Commissaire aux comptes (lecture seule)',nomC,'commissaire')+
      _bCard('⚖️','Censeur',nomCe,null)+
      autres.map(function(x){return _bCard('📌',esc(x.poste),_bNom(x.membre_id),null);}).join('')+
      (b.dateDebut?'<div style="grid-column:1/-1;font-size:12px;color:var(--text3);padding-top:4px">En fonction depuis le '+fdD(b.dateDebut)+'</div>':'');
    setTimeout(function(){_verifierAccesBureau(b);},50);
  }else if(disp){
    disp.style.display='none';if(vide)vide.style.display='';
  }

  var tc=E('bureau-transfert-card');
  // Seulement pour un admin qui n'a aucun rôle au bureau (ex. le créateur de l'espace) — pas pour le président, le trésorier ou la secrétaire
  if(tc)tc.style.display=(isAdmin()&&nomP&&!window._roleInBureau)?'':'none';
  var rc=E('bureau-renouvellement-card');
  if(rc)rc.style.display=hasBureau?'':'none';

  rHistoriqueBureau();
  loadDelegations().then(function(){rDelegations();});
  appliquerBureau(b);
  rElections();
}

function toggleBureauEdit(){
  var fc=E('bureau-form-card');if(!fc)return;
  fc.style.display=fc.style.display==='none'?'':'none';
}

function sauvegarderBureau(){
  var presId=(E('bureau-president')||{}).value;
  var tresId=(E('bureau-tresorier')||{}).value;
  var secId=(E('bureau-secretaire')||{}).value;
  var comId=(E('bureau-commissaire')||{}).value;
  var censId=(E('bureau-censeur')||{}).value;
  var autres=_lirePostesForm();
  if(autres.some(function(x){return (x.poste.trim()&&!x.membre_id)||(!x.poste.trim()&&x.membre_id);})){toastWarn('Chaque poste ajouté doit avoir un nom et un membre.');return;}
  autres=_postesValides(autres);
  var dateDebut=(E('bureau-date-debut')||{}).value||td();
  if(!presId){toastWarn('Le Président est obligatoire');return;}
  var btn=document.querySelector('#bureau-form-card .btn-primary');
  if(btn){btn.disabled=true;btn.textContent='Enregistrement...';}
  _saveBureauSB(presId,tresId,secId,dateDebut,comId,censId,autres).then(function(r){
    if(btn){btn.disabled=false;btn.textContent='💾 Enregistrer';}
    if(r&&r.error){toastErr('Erreur : '+r.error.message);return;}
    _bureauCache={president:presId,tresorier:tresId,secretaire:secId,commissaire:comId,censeur:censId,autres:autres,dateDebut:dateDebut};
    try{localStorage.setItem('nkap-bureau',JSON.stringify(_bureauCache));}catch(e){}
    _syncLegacySignataires(presId,secId);
    _syncBureauSupabase(presId,tresId,secId,comId);
    toggleBureauEdit();
    _renderBureau(_bureauCache);
    toastOk('Bureau enregistré');
  });
}

function _syncLegacySignataires(presId,secId){
  try{localStorage.setItem('mboa-signataires',JSON.stringify({president:presId,secretaire:secId}));}catch(e){}
  var ps=E('sig-president'),ss=E('sig-secretaire');
  if(ps&&presId)ps.value=presId;
  if(ss&&secId)ss.value=secId;
}

function _syncBureauSupabase(presId,tresId,secId,comId){
  if(!CA)return;
  [presId,tresId,secId,comId].forEach(function(mid){
    if(!mid)return;
    activerAccesBureau(mid,true);
  });
}

// Vérifie et affiche le statut d'accès de chaque membre du bureau
function _verifierAccesBureau(b){
  if(!CA)return;
  sb.from('utilisateurs').select('email,role,auth_user_id').eq('association_id',CA.id).then(function(r){
    var udList=r.data||[];
    [
      {id:b.president,key:'president'},
      {id:b.tresorier,key:'tresorier'},
      {id:b.secretaire,key:'secretaire'},
      {id:b.commissaire,key:'commissaire'}
    ].forEach(function(item){
      var el=E('bureau-acces-'+item.key);if(!el)return;
      if(!item.id){el.innerHTML='';return;}
      var m=MC.find(function(x){return x.id===item.id;});
      if(!m){el.innerHTML='';return;}
      if(!m.email){
        el.innerHTML='<div style="font-size:10px;color:var(--orange)">⚠️ Pas d\'email sur la fiche</div>'+
          '<button onclick="editM(\''+m.id+'\')" style="margin-top:3px;font-size:10px;padding:2px 7px;border-radius:5px;background:var(--orange);color:#fff;border:none;cursor:pointer">Ajouter email</button>';
        return;
      }
      var ud=udList.find(function(u){return u.email&&u.email.toLowerCase()===m.email.toLowerCase();});
      if(ud&&ud.role==='admin'){
        el.innerHTML='<div style="font-size:10px;color:var(--green)">✅ Accès admin actif</div>';
      }else if(ud){
        el.innerHTML='<div style="font-size:10px;color:var(--orange)">⚠️ Accès membre seulement</div>'+
          '<button onclick="activerAccesBureau(\''+m.id+'\')" style="margin-top:3px;font-size:10px;padding:2px 7px;border-radius:5px;background:var(--orange);color:#fff;border:none;cursor:pointer">Passer en admin</button>';
      }else{
        el.innerHTML='<div style="font-size:10px;color:var(--text3)">⚡ Pas encore de compte</div>'+
          '<button onclick="activerAccesBureau(\''+m.id+'\')" style="margin-top:3px;font-size:10px;padding:2px 7px;border-radius:5px;background:var(--accent);color:var(--on-accent);border:none;cursor:pointer">Pré-enregistrer</button>';
      }
    });
  });
}

// Active l'accès admin pour un membre du bureau (email insensible à la casse)
function activerAccesBureau(membreId,silent){
  var m=MC.find(function(x){return x.id===membreId;});
  if(!m)return;
  if(!m.email){if(!silent)toastWarn('Ajoutez d\'abord un email à la fiche de '+m.prenom+' '+m.nom);return;}
  sb.from('utilisateurs').select('id,role').eq('association_id',CA.id).ilike('email',m.email).then(function(r){
    if(r.data&&r.data.length){
      var ud=r.data[0];
      if(ud.role==='admin'){if(!silent)toastInfo('Accès admin déjà actif');return;}
      sb.from('utilisateurs').update({role:'admin'}).eq('id',ud.id).then(function(res){
        if(res.error){if(!silent)toastErr('Erreur : '+res.error.message);return;}
        if(!silent)toastOk('Accès admin activé pour '+m.prenom+' '+m.nom);
        _verifierAccesBureau(getBureau());
      });
    }else{
      sb.from('utilisateurs').insert({association_id:CA.id,email:m.email,prenom:m.prenom||'',nom:m.nom||'',role:'admin',auth_user_id:null}).then(function(res){
        if(res.error){if(!silent)toastErr('Erreur : '+res.error.message);return;}
        if(!silent)toastOk(m.prenom+' '+m.nom+' pré-enregistré(e) — il/elle peut créer son compte');
        _verifierAccesBureau(getBureau());
      });
    }
  });
}

function transfererAdministration(){
  var b=getBureau();
  if(!b.president){toastWarn("Nommez d'abord un Président avant de transférer");return;}
  var nomP=_bNom(b.president)||'le Président';
  if(!confirm('Transférer l\'administration à '+nomP+' ?\n\n• '+nomP+' deviendra administrateur de l\'application\n• Vous resterez simple membre\n• Action irréversible sans intervention du nouveau Président\n\nConfirmer ?'))return;
  sb.from('utilisateurs').update({role:'membre'}).eq('association_id',CA.id).eq('auth_user_id',CU.id).then(function(r){
    if(r.error){toastErr('Erreur : '+r.error.message);return;}
    toastOk('Administration transférée — rechargement en cours...');
    setTimeout(function(){window.location.reload();},2500);
  });
}

function confirmerRenouvellement(){
  var presId=(E('renouv-president')||{}).value;
  var tresId=(E('renouv-tresorier')||{}).value;
  var secId=(E('renouv-secretaire')||{}).value;
  var comId=(E('renouv-commissaire')||{}).value;
  var censId=(E('renouv-censeur')||{}).value;
  var dateElex=(E('renouv-date')||{}).value||td();
  if(!presId){toastWarn('Le Président est obligatoire');return;}
  if(!confirm('Confirmer le renouvellement du bureau ?\n\nL\'ancien bureau sera archivé dans l\'historique.'))return;
  var ancien=getBureau();
  _archiveBureauSB(ancien,dateElex).then(function(){
    return _saveBureauSB(presId,tresId,secId,dateElex,comId,censId,ancien.autres);
  }).then(function(r){
    if(r&&r.error){toastErr('Erreur : '+r.error.message);return;}
    _bureauCache={president:presId,tresorier:tresId,secretaire:secId,commissaire:comId,censeur:censId,autres:_postesValides(ancien.autres),dateDebut:dateElex};
    try{localStorage.setItem('nkap-bureau',JSON.stringify(_bureauCache));}catch(e){}
    _syncLegacySignataires(presId,secId);
    _syncBureauSupabase(presId,tresId,secId,comId);
    _renderBureau(_bureauCache);
    toastOk('Nouveau bureau enregistré — ancien bureau archivé dans l\'historique');
  });
}

function rHistoriqueBureau(){
  var el=E('bureau-historique-liste');if(!el)return;
  el.innerHTML='<div class="empty" style="font-size:12px">Chargement…</div>';
  if(!CA){el.innerHTML='<div class="empty">Aucun historique de bureau</div>';return;}
  sb.from('historique_bureaux')
    .select('president_id,tresorier_id,secretaire_id,commissaire_id,censeur_id,autres_postes,date_debut,date_fin')
    .eq('association_id',CA.id)
    .order('date_fin',{ascending:false})
    .then(function(r){
      var hist=r.data||[];
      if(!hist.length){el.innerHTML='<div class="empty">Aucun historique de bureau</div>';return;}
      var h='<div style="display:flex;flex-direction:column;border:1px solid var(--border);border-radius:10px;overflow:hidden">';
      hist.forEach(function(bh,i){
        var brd=i?'border-top:1px solid var(--border);':'';
        h+='<div style="padding:12px 16px;background:var(--bg2);'+brd+'">'+
          '<div style="font-size:11px;color:var(--text3);font-weight:600;margin-bottom:8px">'+
          (bh.date_debut?fdD(bh.date_debut):'—')+' → '+(bh.date_fin?fdD(bh.date_fin):'—')+
          '</div>'+
          '<div style="display:flex;gap:20px;flex-wrap:wrap;font-size:13px;color:var(--text2)">'+
          '<span>🎖️ '+(_bNom(bh.president_id)||'—')+'</span>'+
          '<span>💰 '+(_bNom(bh.tresorier_id)||'—')+'</span>'+
          '<span>📋 '+(_bNom(bh.secretaire_id)||'—')+'</span>'+
          (bh.commissaire_id?'<span>🔍 '+(_bNom(bh.commissaire_id)||'—')+'</span>':'')+
          (bh.censeur_id?'<span>⚖️ '+(_bNom(bh.censeur_id)||'—')+'</span>':'')+
          _postesValides(bh.autres_postes).map(function(x){return '<span>📌 '+esc(x.poste)+' : '+(_bNom(x.membre_id)||'—')+'</span>';}).join('')+
          '</div></div>';
      });
      h+='</div>';
      el.innerHTML=h;
    });
}

function appliquerBureau(b){
  if(!b)return;
  MC.forEach(function(m){delete m.role;delete m.role_bureau;delete m.role_bureau_txt;});
  if(b.president){var p=MC.find(function(m){return m.id===b.president;});if(p){p.role='president';p.role_bureau='president';}}
  if(b.tresorier){var t=MC.find(function(m){return m.id===b.tresorier;});if(t){t.role='tresorier';t.role_bureau='tresorier';}}
  if(b.secretaire){var s=MC.find(function(m){return m.id===b.secretaire;});if(s){s.role='secretaire';s.role_bureau='secretaire';}}
  if(b.commissaire){var c=MC.find(function(m){return m.id===b.commissaire;});if(c&&!c.role_bureau)c.role_bureau='commissaire';}
  if(b.censeur){var ce=MC.find(function(m){return m.id===b.censeur;});if(ce&&!ce.role_bureau)ce.role_bureau='censeur';}
  _postesValides(b.autres).forEach(function(x){var a=MC.find(function(m){return m.id===x.membre_id;});if(a&&!a.role_bureau){a.role_bureau='autre';a.role_bureau_txt=x.poste;}});
}

