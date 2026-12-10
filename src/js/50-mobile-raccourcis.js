
// ================================================================
// HABILLAGE MOBILE — bandeau dashboard & bottom nav & raccourcis
// ================================================================

// Catalogue complet des actions disponibles
var ACTIONS_CATALOGUE = [
  {id:'cotisations-nouvelle', label:'Cotisation', col:'dai-yellow', stroke:'var(--accent-ink)',
    svg:'<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>'},
  {id:'reunions-nouvelle', label:'Réunion', col:'dai-green', stroke:'var(--green)',
    svg:'<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>'},
  {id:'vente-pret-new', label:'Prêt VA', col:'dai-blue', stroke:'var(--blue)',
    svg:'<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'},
  {id:'alertes', label:'Alertes', col:'dai-red', stroke:'var(--red)',
    svg:'<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>'},
  {id:'dons-nouveau', label:'Enveloppe', col:'dai-purple', stroke:'#9b72e8',
    svg:'<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>'},
  {id:'fond-caisse-sortie', label:'Caisse', col:'dai-orange', stroke:'var(--accent2)',
    svg:'<path d="M2 9V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4"/><path d="M2 13v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6"/><circle cx="12" cy="10" r="2"/>'},
  {id:'membres', label:'Membres', col:'dai-green', stroke:'var(--green)',
    svg:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>'},
  {id:'comptabilite', label:'Compta', col:'dai-blue', stroke:'var(--blue)',
    svg:'<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>'},
  {id:'retards-nouveau', label:'Retard', col:'dai-red', stroke:'var(--red)',
    svg:'<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>'},
  {id:'amendes-nouvelle', label:'Amende', col:'dai-orange', stroke:'var(--accent2)',
    svg:'<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/>'},
  {id:'projets-nouveau', label:'Projet', col:'dai-purple', stroke:'#9b72e8',
    svg:'<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><line x1="12" y1="12" x2="12" y2="16"/><line x1="10" y1="14" x2="14" y2="14"/>'},
  {id:'adhesion-nouveau', label:'Adhésion', col:'dai-yellow', stroke:'var(--accent-ink)',
    svg:'<path d="M20 12V22H4V12"/><path d="M22 7H2v5h20V7z"/><path d="M12 22V7"/>'},
  {id:'tontine', label:'Tontine', col:'dai-green', stroke:'var(--green)',
    svg:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/><path d="M8 2l4 4 4-4"/>'},
  {id:'fond-caisse-journal', label:'Fond C.', col:'dai-blue', stroke:'var(--blue)',
    svg:'<path d="M2 9V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4"/><path d="M2 13v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6"/>'},
  {id:'fond-cotisation-journal', label:'Fond Cot.', col:'dai-orange', stroke:'var(--accent2)',
    svg:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'},
  {id:'dons-remboursements', label:'Remb. Env.', col:'dai-purple', stroke:'#9b72e8',
    svg:'<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.5"/>'},
  {id:'configuration', label:'Config', col:'dai-orange', stroke:'var(--accent2)',
    svg:'<circle cx="12" cy="12" r="3"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>'},
  {id:'mon-compte', label:'Compte', col:'dai-yellow', stroke:'var(--accent-ink)',
    svg:'<circle cx="12" cy="8" r="4"/><path d="M6 20v-2a6 6 0 0 1 12 0v2"/>'},
  {id:'reunions-liste', label:'Présences', col:'dai-green', stroke:'var(--green)',
    svg:'<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>'},
];

var ACTIONS_DEFAUT = ['cotisations-nouvelle','reunions-nouvelle','vente-pret-new','alertes','dons-nouveau','fond-caisse-sortie','membres','comptabilite'];

function getStorageKey(){
  var uid=(typeof CU!=='undefined'&&CU&&CU.id)?CU.id:'guest';
  return 'mboa-raccourcis-'+uid;
}
function chargerRaccourcis(){
  try{
    var raw=localStorage.getItem(getStorageKey());
    if(raw){var arr=JSON.parse(raw);if(Array.isArray(arr)&&arr.length>0)return arr;}
  }catch(e){}
  return ACTIONS_DEFAUT.slice();
}
function sauvegarderRaccourcis(ids){
  try{localStorage.setItem(getStorageKey(),JSON.stringify(ids));}catch(e){}
}

function getAction(id){
  return ACTIONS_CATALOGUE.find(function(a){return a.id===id;});
}

function rendreBoutonAction(a){
  return '<div class="dash-action-btn" onclick="G(\''+a.id+'\')" title="'+a.label+'">'
    +'<div class="dash-action-icon '+a.col+'">'
    +'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="'+a.stroke+'" stroke-width="2">'+a.svg+'</svg>'
    +'</div>'
    +'<div class="dash-action-label">'+a.label+'</div>'
    +'</div>';
}

function rendreDashActions(){
  var grid=document.getElementById('dash-quick-actions-grid');
  if(!grid)return;
  var ids=chargerRaccourcis();
  var html='';
  ids.forEach(function(id){
    var a=getAction(id);
    if(a)html+=rendreBoutonAction(a);
  });
  grid.innerHTML=html;
}

// ─── Modal de personnalisation ───────────────────────────────────
var _persoSelection=[];

function ouvrirPersonnalisation(){
  _persoSelection=chargerRaccourcis().slice();
  var modal=document.getElementById('modal-perso-actions');
  if(!modal)return;
  modal.style.display='flex';
  renderPersoGrid();
}
function fermerPersonnalisation(){
  var modal=document.getElementById('modal-perso-actions');
  if(modal)modal.style.display='none';
}
function renderPersoGrid(){
  var grid=document.getElementById('perso-actions-grid');
  if(!grid)return;
  var html='';
  ACTIONS_CATALOGUE.forEach(function(a){
    var sel=_persoSelection.indexOf(a.id)>=0;
    var idx=_persoSelection.indexOf(a.id);
    html+='<div onclick="togglePersoAction(\''+a.id+'\')" style="'
      +'display:flex;flex-direction:column;align-items:center;gap:5px;'
      +'background:'+(sel?'var(--accent-light)':'var(--bg3)')+';'
      +'border:1.5px solid '+(sel?'rgba(245,200,66,.5)':'var(--border)')+';'
      +'border-radius:11px;padding:10px 6px;cursor:pointer;position:relative;transition:all .15s;'
      +'" id="perso-item-'+a.id+'">'
      +(sel?'<div style="position:absolute;top:5px;right:5px;width:16px;height:16px;border-radius:50%;background:var(--accent);display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;color:var(--on-accent)">'+( idx+1)+'</div>':'')
      +'<div style="width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;" class="'+a.col+'">'
      +'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="'+a.stroke+'" stroke-width="2">'+a.svg+'</svg>'
      +'</div>'
      +'<div style="font-size:10px;color:'+(sel?'var(--accent-ink)':'var(--text2)')+';text-align:center;line-height:1.2">'+a.label+'</div>'
      +'</div>';
  });
  grid.innerHTML=html;
  majCompteurPerso();
}
function togglePersoAction(id){
  var idx=_persoSelection.indexOf(id);
  if(idx>=0){
    _persoSelection.splice(idx,1);
  } else {
    if(_persoSelection.length>=8){
      // Feedback visuel : flash rouge sur le compteur
      var lbl=document.getElementById('perso-count-label');
      if(lbl){lbl.style.color='var(--red)';lbl.textContent='Maximum 8 atteint !';setTimeout(function(){lbl.style.color='var(--accent-ink)';majCompteurPerso();},1500);}
      return;
    }
    _persoSelection.push(id);
  }
  renderPersoGrid();
}
function majCompteurPerso(){
  var lbl=document.getElementById('perso-count-label');
  if(lbl)lbl.textContent=_persoSelection.length+' / 8 sélectionné'+(parseInt(_persoSelection.length)>1?'s':'');
  lbl.style.color=_persoSelection.length>=8?'var(--green)':'var(--accent-ink)';
}
function sauvegarderPersonnalisation(){
  if(_persoSelection.length===0){alert('Sélectionnez au moins 1 action.');return;}
  sauvegarderRaccourcis(_persoSelection);
  rendreDashActions();
  fermerPersonnalisation();
}
function resetPersonnalisation(){
  _persoSelection=ACTIONS_DEFAUT.slice();
  renderPersoGrid();
}

// Fermer en cliquant l'arrière-plan
document.addEventListener('click',function(e){
  var modal=document.getElementById('modal-perso-actions');
  if(modal&&modal.style.display==='flex'&&e.target===modal)fermerPersonnalisation();
});

function updateDashBanner(){
  var nom=(typeof CA!=='undefined'&&CA&&CA.nom)||"Votre association";
  var el=document.getElementById('dash-asso-name');if(el)el.textContent=nom;
  // Mettre a jour le nom dans la sidebar aussi
  var sbNom=document.getElementById('sb-nom');if(sbNom)sbNom.textContent=nom;
  // Avatar : photo si logo_url, sinon initiales
  function setAvatar(avEl){
    if(!avEl)return;
    var logoUrl=(typeof CA!=='undefined'&&CA&&CA.logo_url)||"";
    if(logoUrl){
      avEl.innerHTML='<img src="'+logoUrl+'" style="width:100%;height:100%;object-fit:cover;border-radius:50%" onerror="this.style.display=\"none\"">'
        +'<span class="av-fallback" style="display:none">'+nom.slice(0,2).toUpperCase()+'</span>';
      avEl.style.cssText+=";padding:0;overflow:hidden";
    } else {
      avEl.textContent=nom.slice(0,2).toUpperCase();
    }
  }
  setAvatar(document.getElementById('dash-av-lg'));
  setAvatar(document.getElementById('sb-av'));
  var badgeEl=document.getElementById('badge-alertes');
  var dot=document.getElementById('dash-notif-dot');
  if(dot&&badgeEl)dot.style.display=(badgeEl.style.display!=='none'&&badgeEl.textContent!=='0')?'block':'none';
  var h=new Date().getHours();
  var sal=h<12?"Bonjour":h<17?"Bon après-midi":"Bonsoir";
  var greet=document.querySelector('.dash-greeting-text');
  if(greet)greet.textContent=sal+' 👋';
  rendreDashActions();
}
document.addEventListener('DOMContentLoaded',function(){
  rendreDashActions();
  setTimeout(updateDashBanner,800);
});
// ── Confirmation reset données (double confirmation) ──────────────
function confirmerResetData(){
  // Première confirmation
  var ok1=confirm(
    "⚠️ RÉINITIALISATION DES DONNÉES\n\n"+
    "Cette action va supprimer DÉFINITIVEMENT :\n"+
    "• Tous les membres\n"+
    "• Toutes les cotisations & adhésions\n"+
    "• Toutes les réunions & présences\n"+
    "• Tous les retards & amendes\n"+
    "• Toutes les enveloppes & prêts\n"+
    "• Toute la tontine\n"+
    "• Tous les documents\n\n"+
    "L'association et sa configuration seront conservées.\n\n"+
    "CETTE ACTION EST IRRÉVERSIBLE.\n\nContinuer ?"
  );
  if(!ok1)return;

  // Deuxième confirmation — saisir le nom de l'association
  var nomSaisi=prompt(
    "⚠️ CONFIRMATION FINALE\n\n"+
    "Pour confirmer, tapez exactement le nom de votre association :\n"+
    (CA?CA.nom:"votre association")
  );
  if(!nomSaisi)return;
  if(CA && nomSaisi.trim() !== CA.nom.trim()){
    toastErr("❌ Le nom ne correspond pas. Réinitialisation annulée.");
    return;
  }

  // Lancer la réinitialisation
  resetAllData();
}

// ── Confirmation suppression compte (double confirmation) ─────────
function confirmerSuppressionCompte(){
  // Première confirmation
  var ok1=confirm(
    "🚨 SUPPRESSION DE VOTRE COMPTE\n\n"+
    "Cette action va supprimer DÉFINITIVEMENT :\n"+
    "• Votre compte admin\n"+
    "• L'association et TOUTES ses données\n"+
    "• Tous les membres et leurs historiques\n"+
    "• Toutes les données financières\n\n"+
    "Vous ne pourrez plus vous connecter.\n"+
    "Aucune récupération possible.\n\n"+
    "CETTE ACTION EST IRRÉVERSIBLE.\n\nContinuer ?"
  );
  if(!ok1)return;

  // Deuxième confirmation — saisir l'email
  var emailSaisi=prompt(
    "🚨 CONFIRMATION FINALE\n\n"+
    "Pour confirmer la suppression de votre compte,\n"+
    "tapez exactement votre adresse email :\n"+
    (CU?CU.email:"votre email")
  );
  if(!emailSaisi)return;
  if(CU && emailSaisi.trim().toLowerCase() !== CU.email.trim().toLowerCase()){
    toastErr("❌ L'email ne correspond pas. Suppression annulée.");
    return;
  }

  // Demander le mot de passe pour confirmer
  var overlay=document.createElement('div');
  overlay.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
  overlay.innerHTML=
    '<div style="background:var(--bg2);border-radius:16px;padding:28px;max-width:380px;width:100%;border:2px solid var(--red)">'+
    '<div style="font-size:18px;font-weight:700;margin-bottom:6px;color:var(--red)">🚨 Suppression définitive</div>'+
    '<div style="font-size:13px;color:var(--text2);margin-bottom:18px;background:rgba(244,100,95,.08);border-radius:8px;padding:10px;border-left:3px solid var(--red)">'+
    'Entrez votre mot de passe pour confirmer la suppression irréversible de votre compte et toutes les données de l\'association.'+
    '</div>'+
    '<div class="form-group" style="margin-bottom:14px">'+
    '<label style="font-size:12px;color:var(--text2)">Mot de passe</label>'+
    '<input type="password" id="del-account-pwd" placeholder="••••••••" style="width:100%">'+
    '</div>'+
    '<div id="del-account-err" class="hidden" style="color:var(--red);font-size:12px;margin-bottom:10px"></div>'+
    '<div style="display:flex;gap:10px">'+
    '<button onclick="this.closest(\'div[style*=fixed]\').remove()" style="flex:1;background:var(--bg3);border:1px solid var(--border);color:var(--text2);border-radius:8px;padding:10px;font-size:13px;cursor:pointer">Annuler</button>'+
    '<button onclick="executerSuppressionCompte(this)" id="btn-del-account" style="flex:1;background:var(--red);color:#fff;border:none;border-radius:8px;padding:10px;font-size:13px;font-weight:700;cursor:pointer">🗑 Supprimer définitivement</button>'+
    '</div></div>';
  document.body.appendChild(overlay);
  overlay.addEventListener('click',function(e){if(e.target===overlay)overlay.remove();});
  setTimeout(function(){var i=document.getElementById('del-account-pwd');if(i)i.focus();},100);
}

async function executerSuppressionCompte(btn){
  var pwd=document.getElementById('del-account-pwd');
  var err=document.getElementById('del-account-err');
  if(!pwd||!pwd.value){if(err){err.textContent='Entrez votre mot de passe.';err.classList.remove('hidden');}return;}
  if(btn){btn.disabled=true;btn.textContent='Suppression…';}

  // Vérifier le mot de passe
  var r=await sb.auth.signInWithPassword({email:CU.email,password:pwd.value});
  if(r.error){
    if(err){err.textContent='❌ Mot de passe incorrect.';err.classList.remove('hidden');}
    if(btn){btn.disabled=false;btn.textContent='🗑 Supprimer définitivement';}
    pwd.value='';pwd.focus();
    return;
  }

  // Supprimer toutes les données de l'association
  if(CA){
    var tables=['tontine_echanges','tontine_distributions','tontine_cotisations',
      'tontine_tirage','tontine_membres','tontines','declarations_paiement',
      'documents','push_subscriptions','va_fond_interets','va_retraits','va_prets',
      'va_depots','adhesions','fonds_adhesion','virements_cotisation','sorties_caisse',
      'acomptes_projets','projets_participants','projets','remboursements',
      'prets_interets','prets','dons','amendes','retards','reunions','cotisations','membres','utilisateurs'];
    for(var i=0;i<tables.length;i++){
      await sb.from(tables[i]).delete().eq('association_id',CA.id);
    }
    await sb.from('associations').delete().eq('id',CA.id);
  }

  // Déconnecter et supprimer le compte auth
  await sb.auth.signOut();
  toastOk('✅ Votre compte et toutes les données ont été supprimés.');
  setTimeout(retourAccueil,1200);
}

function demanderMdpAdminPourCles(){
  var overlay=document.createElement('div');
  overlay.id='mdp-cles-overlay';
  overlay.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
  overlay.innerHTML=
    '<div style="background:var(--bg2);border-radius:16px;padding:28px;max-width:380px;width:100%;border:1px solid rgba(244,100,95,.3)">'+
    '<div style="font-size:18px;font-weight:700;margin-bottom:6px;color:var(--red)">🔑 Clés API</div>'+
    '<div style="font-size:13px;color:var(--text2);margin-bottom:18px">Confirmez votre mot de passe pour accéder aux clés Supabase.</div>'+
    '<div class="form-group" style="margin-bottom:14px">'+
    '<label style="font-size:12px;color:var(--text2)">Votre mot de passe</label>'+
    '<input type="password" id="mdp-cles-input" placeholder="••••••••" onkeydown="if(event.key===\'Enter\')validerMdpCles()" style="width:100%">'+
    '</div>'+
    '<div id="mdp-cles-err" class="hidden" style="color:var(--red);font-size:12px;margin-bottom:10px"></div>'+
    '<div style="display:flex;gap:10px;justify-content:flex-end">'+
    '<button onclick="document.getElementById(\'mdp-cles-overlay\').remove()" style="background:var(--bg3);border:1px solid var(--border);color:var(--text2);border-radius:8px;padding:8px 18px;font-size:13px;cursor:pointer">Annuler</button>'+
    '<button onclick="validerMdpCles()" id="btn-mdp-cles" style="background:var(--red);color:#fff;border:none;border-radius:8px;padding:8px 18px;font-size:13px;font-weight:600;cursor:pointer">Confirmer →</button>'+
    '</div></div>';
  document.body.appendChild(overlay);
  setTimeout(function(){var i=E('mdp-cles-input');if(i)i.focus();},100);
}

async function validerMdpCles(){
  var input=E('mdp-cles-input');
  var err=E('mdp-cles-err');
  var btn=E('btn-mdp-cles');
  var pwd=input?input.value:'';
  if(!pwd){if(err){err.textContent='Entrez votre mot de passe.';err.classList.remove('hidden');}return;}
  var email=CU&&CU.email;
  if(btn){btn.disabled=true;btn.textContent='Vérification…';}
  var r=await sb.auth.signInWithPassword({email:email,password:pwd});
  if(r.error){
    if(err){err.textContent='❌ Mot de passe incorrect.';err.classList.remove('hidden');}
    if(btn){btn.disabled=false;btn.textContent='Confirmer →';}
    if(input){input.value='';input.focus();}
    return;
  }
  // Mot de passe correct → afficher les clés
  var overlay=E('mdp-cles-overlay');if(overlay)overlay.remove();
  afficherClesAPI();
}

function afficherClesAPI(){
  var url=typeof SB_URL!=='undefined'?SB_URL:'Non disponible';
  var key=typeof SB_KEY!=='undefined'?SB_KEY:'Non disponible';

  var modal=document.createElement('div');
  modal.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
  modal.innerHTML=
    '<div style="background:var(--bg2);border-radius:16px;padding:28px;max-width:560px;width:100%;border:1px solid rgba(244,100,95,.3)">'+
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">'+
    '<div style="font-size:17px;font-weight:700;color:var(--red)">🔑 Clés API Supabase</div>'+
    '<button onclick="this.closest(\'div[style*=fixed]\').remove()" style="background:none;border:none;color:var(--text3);font-size:20px;cursor:pointer">✕</button>'+
    '</div>'+
    '<div style="background:rgba(244,100,95,.06);border:1px solid rgba(244,100,95,.2);border-radius:8px;padding:10px 14px;margin-bottom:6px;font-size:11px;color:var(--red)">'+
    '⚠️ Ne partagez jamais ces clés. Fermez cette fenêtre dès que vous avez noté les informations.'+
    '</div>'+
    '<div style="margin-bottom:14px">'+
    '<div style="font-size:11px;font-weight:600;color:var(--text2);text-transform:uppercase;letter-spacing:1px;margin-bottom:6px">Project URL</div>'+
    '<div style="display:flex;align-items:center;gap:8px">'+
    '<code id="api-url-val" style="flex:1;background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:8px 10px;font-size:12px;color:var(--green2);word-break:break-all;font-family:\'IBM Plex Mono\',monospace">'+esc(url)+'</code>'+
    '<button onclick="navigator.clipboard.writeText(\''+esc(url)+'\');this.textContent=\'✓\';setTimeout(function(){this.textContent=\'📋\';}.bind(this),1500)" style="background:var(--bg3);border:1px solid var(--border);border-radius:6px;padding:6px 10px;font-size:14px;cursor:pointer;flex-shrink:0">📋</button>'+
    '</div></div>'+
    '<div style="margin-bottom:20px">'+
    '<div style="font-size:11px;font-weight:600;color:var(--text2);text-transform:uppercase;letter-spacing:1px;margin-bottom:6px">Clé Anon (publique)</div>'+
    '<div style="display:flex;align-items:center;gap:8px">'+
    '<code id="api-key-val" style="flex:1;background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:8px 10px;font-size:11px;color:var(--green2);word-break:break-all;font-family:\'IBM Plex Mono\',monospace">'+esc(key.slice(0,40))+'…</code>'+
    '<button onclick="navigator.clipboard.writeText(\''+esc(key)+'\');this.textContent=\'✓\';setTimeout(function(){this.textContent=\'📋\';}.bind(this),1500)" style="background:var(--bg3);border:1px solid var(--border);border-radius:6px;padding:6px 10px;font-size:14px;cursor:pointer;flex-shrink:0">📋</button>'+
    '</div></div>'+
    '<button onclick="this.closest(\'div[style*=fixed]\').remove()" style="width:100%;background:var(--bg3);border:1px solid var(--border);color:var(--text2);border-radius:8px;padding:10px;font-size:13px;cursor:pointer">Fermer</button>'+
    '</div>';
  document.body.appendChild(modal);
  modal.addEventListener('click',function(e){if(e.target===modal)modal.remove();});
  // Fermeture automatique après 2 minutes
  setTimeout(function(){if(document.body.contains(modal))modal.remove();},120000);
}

function demanderMdpAdmin(){
  // Créer la modale de confirmation
  var overlay=document.createElement('div');
  overlay.id='mdp-admin-overlay';
  overlay.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
  overlay.innerHTML=
    '<div style="background:var(--bg2);border-radius:16px;padding:28px;max-width:380px;width:100%;border:1px solid rgba(244,100,95,.3)">'+
    '<div style="font-size:18px;font-weight:700;margin-bottom:6px;color:var(--red)">🔑 Zone protégée</div>'+
    '<div style="font-size:13px;color:var(--text2);margin-bottom:18px">Cette action modifie les clés de connexion Supabase.<br>Confirmez votre mot de passe pour continuer.</div>'+
    '<div class="form-group" style="margin-bottom:14px">'+
    '<label style="font-size:12px;color:var(--text2)">Votre mot de passe</label>'+
    '<div class="pwd-wrap">'+
    '<input type="password" id="mdp-admin-input" placeholder="••••••••" onkeydown="if(event.key===\'Enter\')validerMdpAdmin()" style="width:100%">'+
    '</div></div>'+
    '<div id="mdp-admin-err" class="hidden" style="color:var(--red);font-size:12px;margin-bottom:10px"></div>'+
    '<div style="display:flex;gap:10px;justify-content:flex-end">'+
    '<button onclick="document.getElementById(\'mdp-admin-overlay\').remove()" style="background:var(--bg3);border:1px solid var(--border);color:var(--text2);border-radius:8px;padding:8px 18px;font-size:13px;cursor:pointer">Annuler</button>'+
    '<button onclick="validerMdpAdmin()" style="background:var(--red);color:#fff;border:none;border-radius:8px;padding:8px 18px;font-size:13px;font-weight:600;cursor:pointer">Confirmer →</button>'+
    '</div></div>';
  document.body.appendChild(overlay);
  setTimeout(function(){var i=document.getElementById('mdp-admin-input');if(i)i.focus();},100);
}

async function validerMdpAdmin(){
  var input=document.getElementById('mdp-admin-input');
  var err=document.getElementById('mdp-admin-err');
  var pwd=input?input.value:'';
  if(!pwd){if(err){err.textContent='Entrez votre mot de passe.';err.classList.remove('hidden');}return;}
  // Vérifier le mot de passe via Supabase signInWithPassword
  var email=CU&&CU.email;
  if(!email){if(err){err.textContent='Impossible de récupérer votre email.';err.classList.remove('hidden');}return;}
  var btn=document.querySelector('#mdp-admin-overlay button:last-child');
  if(btn){btn.disabled=true;btn.textContent='Vérification…';}
  var r=await sb.auth.signInWithPassword({email:email,password:pwd});
  if(r.error){
    if(err){err.textContent='❌ Mot de passe incorrect.';err.classList.remove('hidden');}
    if(btn){btn.disabled=false;btn.textContent='Confirmer →';}
    input.value='';input.focus();
    return;
  }
  // Mot de passe correct → ouvrir l'écran de setup
  var overlay=document.getElementById('mdp-admin-overlay');
  if(overlay)overlay.remove();
  resetSU();
}


// ================================================================
function ouvrirEchangeMembre(slotId, tontId, moisCal, membreId, aid){
  // Déléguer à ouvrirEchange avec fromMembre=true
  ouvrirEchange(tontId, slotId, membreId, '', 'en_negociation', true);
}


// ── Actualiser l'espace membre : bouton 🔄 + automatiquement au retour sur l'app (> 2 min) ──
function _mbEspaceVisible(){var c=E("mb-content");return !!(window._mbAid&&c&&c.offsetParent!==null);}
function rafraichirEspaceMembre(){
  if(!_mbEspaceVisible()||window._mbRechargeEnCours)return;
  window._mbRechargeEnCours=true;
  var y=window.scrollY;
  Promise.resolve(chargeMembrePortal(window._mbM||{email:(CU&&CU.email)||""})).then(function(){
    window._mbRechargeEnCours=false;
    window.scrollTo(0,y);
  },function(){window._mbRechargeEnCours=false;});
}
document.addEventListener("visibilitychange",function(){
  if(document.visibilityState!=="visible"||!_mbEspaceVisible())return;
  if(Date.now()-(window._mbDernierChargement||0)>2*60*1000)rafraichirEspaceMembre();
});

async function annulerEchangeMembre(echangeId){
  if(!confirm('Annuler cette demande d\'échange ?'))return;
  await sb.from('tontine_echanges').delete().eq('id',echangeId);
  chargeMembrePortal(window._mbM||{email:(window._CU_EMAIL||'')});
}

