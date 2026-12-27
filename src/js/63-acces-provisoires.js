// ── Accès membres avec mot de passe provisoire (20/12/2026) ──────────────────
// Kit de démarrage (étape 4) et Configuration → Accès membres :
//  • « Créer les accès » : le serveur (netlify/functions/acces-provisoire) crée le compte de chaque
//    membre invité, avec un mot de passe aléatoire envoyé UNIQUEMENT par e-mail (jamais affiché ici) ;
//    à la 1re connexion, 60-mot-de-passe-provisoire.js oblige à choisir le sien.
//  • « Renvoyer un mot de passe » : pour un compte créé mais jamais connecté.
// Droit : président, ou support ouvert en mode « démarrage » (peut_gerer_acces, vérifié par le serveur).
// État des accès : RPC acces_etat_membres (invite | jamais | connecte).
// sql/2026-12-20_acces_provisoires.sql

function _apJeton(){
  return sb.auth.getSession().then(function(r){return (r&&r.data&&r.data.session&&r.data.session.access_token)||"";});
}
function _apAppel(corps){
  return _apJeton().then(function(j){
    return fetch("/.netlify/functions/acces-provisoire",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+j},body:JSON.stringify(corps)})
      .then(function(r){return r.json().catch(function(){return {};}).then(function(x){if(!r.ok)throw new Error(x.erreur||("Erreur "+r.status));return x;});});
  });
}
function apPeutGerer(){
  if(!CA)return Promise.resolve(false);
  return sb.rpc("peut_gerer_acces",{p_aid:CA.id}).then(function(r){return !r.error&&r.data===true;},function(){return false;});
}
function apEtats(){
  if(!CA)return Promise.resolve({});
  return sb.rpc("acces_etat_membres",{p_aid:CA.id}).then(function(r){
    var m={};((r&&r.data)||[]).forEach(function(x){m[x.email]=x;});return m;
  },function(){return {};});
}

// Crée les accès de la liste (membres {prenom,nom,email}) ; crée d'abord l'invitation si elle manque.
// msg(texte,type) pour l'avancement ; renvoie le bilan.
function apCreerAcces(liste,msg){
  var bilan={cree:0,deja_compte:0,pas_invite:0,annule:0,erreur:0};
  var aInviter=liste.filter(function(m){return !m._invite;});
  var etape1=aInviter.length?sb.from("utilisateurs").insert(aInviter.map(function(m){
    return {association_id:CA.id,email:m.email.toLowerCase().trim(),prenom:m.prenom,nom:m.nom,role:"membre",auth_user_id:null};
  })).then(function(r){if(r.error)throw new Error("Invitations : "+r.error.message);}):Promise.resolve();
  var emails=liste.map(function(m){return m.email.toLowerCase().trim();});
  var lots=[];for(var i=0;i<emails.length;i+=5)lots.push(emails.slice(i,i+5));
  var fait=0;
  return etape1.then(function(){
    return lots.reduce(function(p,lot){
      return p.then(function(){
        msg("Création des accès "+(fait+1)+"–"+(fait+lot.length)+" / "+emails.length+"…","w");
        return _apAppel({action:"creer",association_id:CA.id,emails:lot}).then(function(x){
          (x.resultats||[]).forEach(function(r){
            bilan[r.resultat]=(bilan[r.resultat]||0)+1;
            // Compte Nkap. déjà existant (autre association) : e-mail « Rejoindre l'association » avec le lien personnel
            if(r.resultat==="deja_compte"){
              var mm=liste.find(function(m){return m.email.toLowerCase().trim()===r.email;});
              envoyerBienvenue(mm?mm.prenom:"",r.email,true);
            }
          });
        },function(e){bilan.erreur+=lot.length;bilan._msg=e.message;}).then(function(){fait+=lot.length;});
      });
    },Promise.resolve());
  }).then(function(){return bilan;});
}
function apBilanTexte(b){
  var t="✅ "+b.cree+" accès créé(s) : chaque membre a reçu son mot de passe provisoire par e-mail.";
  if(b.deja_compte)t+="<br>"+b.deja_compte+" membre(s) avaient déjà un compte Nkap. : ils ont reçu un e-mail « Rejoindre l'association » à ouvrir, puis se connectent avec leur mot de passe habituel.";
  if(b.annule)t+="<br>"+b.annule+" e-mail(s) n'ont pas pu partir : accès annulé(s), réessayez plus tard.";
  if(b.pas_invite)t+="<br>"+b.pas_invite+" membre(s) ignoré(s) (fiche inactive ou invitation absente).";
  if(b.erreur)t+="<br>⚠️ "+b.erreur+" erreur(s)"+(b._msg?" : "+esc(b._msg):"")+".";
  return t;
}
function apRenvoyer(email,nom,apres){
  if(!confirm("Envoyer un nouveau mot de passe provisoire à "+nom+" ?\n\nL'ancien ne marchera plus. Le nouveau part uniquement par e-mail ("+email+").\nConseillez-lui aussi de regarder dans ses courriers indésirables (spam)."))return;
  _apAppel({action:"renvoyer",association_id:CA.id,email:email}).then(function(){
    toastOk("✅ Nouveau mot de passe envoyé à "+nom+".");
    if(typeof apres==="function")apres();
  },function(e){toastErr(e.message);});
}

// ── Kit de démarrage : bloc ajouté dans l'étape 4 ─────────────────────────────
function dmAccesProvRendu(){
  var z=E("dm-acces-prov"),et=window._dmEtat;
  if(!z||!et||!CA)return;
  Promise.all([apPeutGerer(),apEtats()]).then(function(rs){
    var peut=rs[0],etats=rs[1];
    if(!peut){z.innerHTML="";return;}
    var mon=((typeof CU!=="undefined"&&CU&&CU.email)||"").toLowerCase();
    var cibles=[],jamais=[];
    (et.membres||[]).forEach(function(m){
      if(m.statut!=="actif"||!m.email)return;
      var e=m.email.toLowerCase().trim();
      if(e===mon||!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e))return;
      var s=etats[e];
      if(!s)cibles.push({prenom:m.prenom,nom:m.nom,email:e,_invite:false});
      else if(s.etat==="invite")cibles.push({prenom:m.prenom,nom:m.nom,email:e,_invite:true});
      else if(s.etat==="jamais"&&s.provisoire)jamais.push({prenom:m.prenom,nom:m.nom,email:e});
    });
    window._apCibles=cibles;
    var h='<div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border)">'+
      '<div style="font-size:14px;font-weight:700;margin-bottom:6px">🔑 Ou créer directement leurs accès</div>'+
      '<p style="font-size:13px;color:var(--text2);margin:0 0 10px">Plus simple pour les membres : Nkap. crée leur compte et envoie à chacun <strong>son propre mot de passe provisoire</strong> par e-mail. À la première connexion, l\'application lui demande de choisir le sien. Vous ne voyez jamais ces mots de passe.</p>';
    if(cibles.length)h+='<button type="button" class="btn btn-primary" onclick="dmCreerAcces()">🔑 Créer les accès de '+cibles.length+' membre(s)</button>';
    else h+='<div style="font-size:13px;color:var(--text3)">Aucun accès à créer : tous les membres avec un e-mail ont déjà un compte.</div>';
    if(jamais.length){
      h+='<div style="font-size:13px;margin:14px 0 6px"><strong>Compte créé, jamais connecté ('+jamais.length+')</strong> — pas reçu l\'e-mail ? Renvoyez un mot de passe :</div>'+
        '<div style="display:flex;flex-wrap:wrap;gap:6px">'+jamais.map(function(m){
          var nom=m.prenom+" "+m.nom;
          return '<button type="button" class="btn btn-s btn-sm" onclick="apRenvoyer(\''+escJs(m.email)+'\',\''+escJs(nom)+'\',rDemarrage)">🔁 '+esc(nom)+'</button>';
        }).join("")+'</div>';
    }
    h+='<div id="dm-ap-msg" style="display:none;margin-top:10px"></div></div>';
    z.innerHTML=h;
  });
}
function dmCreerAcces(){
  var c=window._apCibles||[];if(!c.length)return;
  if(!confirm("Créer l'accès de "+c.length+" membre(s) ?\n\n"+c.map(function(m){return "• "+m.prenom+" "+m.nom+" — "+m.email;}).join("\n")+
    "\n\nChacun recevra par e-mail son identifiant et son propre mot de passe provisoire."))return;
  var msg=function(t,ty){_dmMsg("dm-ap-msg",t,ty);};
  apCreerAcces(c,msg).then(function(b){
    rDemarrage();
    setTimeout(function(){_dmMsg("dm-ap-msg",apBilanTexte(b),b.erreur||b.annule?"w":"s");},600);
  },function(e){msg("Création impossible : "+esc(e.message),"e");});
}

// ── Configuration → Accès membres : état réel de chaque accès ────────────────
chargeAccesMembres=function(){
  if(!CA)return;
  Promise.all([sb.from("utilisateurs").select("*").eq("association_id",CA.id).eq("role","membre"),apEtats(),apPeutGerer()]).then(function(rs){
    var utilisateurs=(rs[0].data||[]).filter(function(u){return !u.support_jusqu_a;}),etats=rs[1],peut=rs[2];
    var el=E("acces-liste");if(!el)return;
    if(!utilisateurs.length){el.innerHTML='<div class="empty" style="padding:20px 0">Aucun membre avec accès pour l\'instant</div>';return;}
    var html='<div style="display:flex;flex-direction:column;border:1px solid var(--border);border-radius:10px;overflow:hidden">';
    utilisateurs.forEach(function(u,i){
      var e=(u.email||"").toLowerCase().trim();
      var m=MC.find(function(x){return (x.email||"").toLowerCase().trim()===e;});
      var nom=(m?(m.prenom+" "+m.nom):((u.prenom||"")+" "+(u.nom||""))).trim();
      var s=etats[e]||{etat:u.auth_user_id?"connecte":"invite"};
      var badge=s.etat==="connecte"?'<span class="badge badge-green" style="font-size:11px">Connecté</span>':
        s.etat==="jamais"?'<span class="badge badge-yellow" style="font-size:11px">Jamais connecté</span>':
        '<span class="badge badge-blue" style="font-size:11px">Invité</span>';
      var act="";
      if(peut&&s.etat==="invite"&&m&&m.statut==="actif")act='<button class="btn btn-s btn-sm" onclick="apCreerUn(\''+escJs(e)+'\')">🔑 Créer l\'accès</button>';
      if(peut&&s.etat==="jamais"&&s.provisoire)act='<button class="btn btn-s btn-sm" onclick="apRenvoyer(\''+escJs(e)+'\',\''+escJs(nom)+'\',chargeAccesMembres)">🔁 Renvoyer un mot de passe</button>';
      if(u.auth_user_id)act+=' <button onclick="revoquerAcces(\''+escJs(u.auth_user_id)+'\',\''+escJs(nom)+'\')" style="background:none;border:1px solid rgba(244,100,95,.4);color:var(--red);border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer;white-space:nowrap">Révoquer</button>';
      html+='<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 16px;'+(i?"border-top:1px solid var(--border);":"")+'background:var(--bg2)">'+
        '<div style="width:36px;height:36px;border-radius:50%;background:var(--accent);color:var(--on-accent);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;flex-shrink:0">'+esc(nom.slice(0,2).toUpperCase()||"??")+'</div>'+
        '<div style="flex:1;min-width:140px"><div style="font-size:14px;font-weight:600;color:var(--text)">'+esc(nom)+'</div><div style="font-size:12px;color:var(--text3)">'+esc(u.email)+'</div></div>'+
        badge+'<div style="display:flex;gap:6px;flex-wrap:wrap">'+act+'</div></div>';
    });
    el.innerHTML=html+'</div>';
  });
};
function apCreerUn(email){
  var m=MC.find(function(x){return (x.email||"").toLowerCase().trim()===email;});
  if(!m)return;
  if(!confirm("Créer l'accès de "+m.prenom+" "+m.nom+" ?\n\nIl recevra par e-mail son identifiant et son propre mot de passe provisoire."))return;
  apCreerAcces([{prenom:m.prenom,nom:m.nom,email:email,_invite:true}],function(){}).then(function(b){
    if(b.cree)toastOk("✅ Accès créé : "+m.prenom+" a reçu son mot de passe provisoire par e-mail.");
    else if(b.deja_compte)toastOk("✅ "+m.prenom+" a déjà un compte Nkap. : il a reçu un e-mail « Rejoindre l'association » (même mot de passe que d'habitude).");
    else toastErr(apBilanTexte(b).replace(/<br>/g," ").replace(/<[^>]+>/g,""));
    chargeAccesMembres();
  },function(e){toastErr(e.message);});
}
