// ================================================================
// Mot de passe provisoire (19/12/2026)
// Un compte créé pour un membre (script d'activation groupée) porte user_metadata.mdp_provisoire = true.
// À la première connexion, on bloque l'application tant que le membre n'a pas choisi son propre
// mot de passe ; le drapeau est retiré en même temps (sb.auth.updateUser).
// ================================================================
(function(){
  if(typeof chargeD!=="function")return;
  var _chargeD0=chargeD;
  chargeD=function(){
    var md=(typeof CU!=="undefined"&&CU&&CU.user_metadata)||{};
    if(md.mdp_provisoire===true){nkMdpProvisoire();return Promise.resolve();}
    return _chargeD0.apply(this,arguments);
  };
})();

function nkMdpProvisoire(){
  if(E("nk-mdp-prov"))return;
  try{showSS("auth");}catch(e){}
  var prenom=((CU&&CU.user_metadata&&CU.user_metadata.prenom)||"").trim();
  var d=document.createElement("div");
  d.id="nk-mdp-prov";
  d.style.cssText="position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.72);display:flex;align-items:center;justify-content:center;padding:18px";
  var ST="width:100%;padding:11px 12px;border-radius:9px;border:1px solid var(--border);background:var(--bg3);font-size:15px;box-sizing:border-box;margin-top:4px";
  d.innerHTML='<div style="background:var(--bg2);border-radius:16px;padding:24px 22px;max-width:400px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,.3)">'+
    '<div style="font-size:30px;text-align:center">🔐</div>'+
    '<div style="font-size:18px;font-weight:800;text-align:center;margin:6px 0 4px">'+(prenom?'Bienvenue '+esc(prenom)+' !':'Bienvenue !')+'</div>'+
    '<div style="font-size:13px;color:var(--text2);text-align:center;line-height:1.5;margin-bottom:16px">Vous êtes connecté avec un mot de passe provisoire. Choisissez maintenant <strong>votre propre mot de passe</strong> : vous l\'utiliserez pour toutes vos prochaines connexions.</div>'+
    '<label style="font-size:12px;color:var(--text2);font-weight:600">Nouveau mot de passe (8 caractères minimum)</label>'+
    '<input type="password" id="nk-mdp-1" autocomplete="new-password" style="'+ST+'">'+
    '<div style="height:10px"></div>'+
    '<label style="font-size:12px;color:var(--text2);font-weight:600">Confirmer le mot de passe</label>'+
    '<input type="password" id="nk-mdp-2" autocomplete="new-password" style="'+ST+'" onkeydown="if(event.key===\'Enter\')nkMdpProvisoireEnregistrer()">'+
    '<label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text3);margin-top:8px;cursor:pointer"><input type="checkbox" onchange="var t=this.checked?\'text\':\'password\';E(\'nk-mdp-1\').type=t;E(\'nk-mdp-2\').type=t;"> Afficher</label>'+
    '<div id="nk-mdp-msg" style="font-size:13px;margin-top:10px;min-height:18px"></div>'+
    '<button type="button" id="nk-mdp-btn" onclick="nkMdpProvisoireEnregistrer()" style="width:100%;margin-top:6px;background:var(--accent);color:var(--on-accent);border:none;border-radius:10px;padding:12px;font-size:15px;font-weight:800;cursor:pointer">Enregistrer et continuer</button>'+
    '<button type="button" onclick="nkMdpProvisoireQuitter()" style="width:100%;margin-top:8px;background:none;border:none;color:var(--text3);font-size:12px;cursor:pointer">Se déconnecter</button>'+
    '</div>';
  document.body.appendChild(d);
  setTimeout(function(){var i=E("nk-mdp-1");if(i)i.focus();},80);
}

function nkMdpProvisoireEnregistrer(){
  var p=(E("nk-mdp-1")||{}).value||"",c=(E("nk-mdp-2")||{}).value||"";
  var msg=E("nk-mdp-msg"),btn=E("nk-mdp-btn");
  var err=function(t){if(msg){msg.style.color="var(--red)";msg.textContent=t;}};
  if(p.length<8){err("Le mot de passe doit faire au moins 8 caractères.");return;}
  if(p!==c){err("Les deux mots de passe ne correspondent pas.");return;}
  if(btn){btn.disabled=true;btn.textContent="Enregistrement…";}
  sb.auth.updateUser({password:p,data:{mdp_provisoire:false}}).then(function(r){
    if(r.error){
      if(btn){btn.disabled=false;btn.textContent="Enregistrer et continuer";}
      err(/different|same/i.test(r.error.message)?"Choisissez un mot de passe différent du mot de passe provisoire.":"Erreur : "+r.error.message);
      return;
    }
    if(r.data&&r.data.user)CU=r.data.user;
    else if(CU){CU.user_metadata=Object.assign({},CU.user_metadata,{mdp_provisoire:false});}
    var d=E("nk-mdp-prov");if(d)d.remove();
    if(typeof toastOk==="function")toastOk("✅ Votre mot de passe est enregistré.");
    chargeD();
  });
}

function nkMdpProvisoireQuitter(){
  var d=E("nk-mdp-prov");if(d)d.remove();
  sb.auth.signOut().then(function(){location.reload();},function(){location.reload();});
}
