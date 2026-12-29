// ================================================================
// CARTE DE SOUTIEN LIÉE À UNE ENVELOPPE (29/12/2026, sql/2026-12-29_carte_enveloppe.sql)
// Même événement, deux gestes : l'argent (enveloppe, trésorier/président) et le mot
// des membres (carte, bureau). À la création de l'enveloppe on choisit la circonstance
// et on peut ouvrir la carte en même temps (cartes_soutien.don_id). Au versement, la
// base remet la carte si au moins un membre a signé (trigger dons_remettre_carte) ;
// le bénéficiaire reçoit une seule notification et confirme l'enveloppe sous sa carte.
// Le montant n'est jamais écrit sur la carte (ni dans l'image téléchargée).
// ================================================================
var NK_CIRC_AVEC_CARTE=['naissance','deuil','mariage','maladie'];
function envCarteZone(){
  var z=E('don-carte-zone');if(!z)return;
  var c=gV('don-circ');
  if(!c){z.innerHTML='';return;}
  var actif=typeof nkDisc==='function'&&nkDisc('soutien')===true;
  if(!actif){
    z.innerHTML='<div style="font-size:12px;color:var(--text3)">Pour joindre une carte de soutien signée par les membres, activez les cartes de soutien dans Configuration → Discussion.</div>';
    return;
  }
  z.innerHTML='<label style="display:flex;gap:10px;align-items:flex-start;font-size:13.5px;cursor:pointer;text-transform:none;letter-spacing:0;font-weight:500;color:var(--text)">'+
    '<input type="checkbox" id="don-carte" style="margin-top:3px;width:auto"'+(NK_CIRC_AVEC_CARTE.indexOf(c)>=0?' checked':'')+'>'+
    '<span>Ouvrir aussi une carte de soutien<br><span style="font-size:12px;color:var(--text3)">Les membres y laissent un mot dans la Discussion. Elle sera remise avec l’enveloppe, au versement, si au moins un membre a signé.</span></span></label>';
}
function envCarteOuvrir(don,circ){
  if(!don||!don.id)return;
  var k=(circ&&typeof NK_CARTES!=='undefined'&&NK_CARTES[circ])?circ:'autre';
  sb.from('cartes_soutien').insert({association_id:CA.id,beneficiaire_id:don.beneficiaire_id,titre:NK_CARTES[k].titre,circonstance:k,don_id:don.id}).then(function(r){
    if(r.error){toastErr('Enveloppe enregistrée, mais la carte n’a pas pu être ouverte : '+r.error.message);return;}
    toast('Carte de soutien ouverte : les membres peuvent signer dans la Discussion');
  },function(){toastErr('Enveloppe enregistrée, mais la carte n’a pas pu être ouverte (réseau).');});
}

// Chez le bénéficiaire : sous sa carte, l'enveloppe à confirmer
function _envCarteCss(){
  if(E('nk-env-carte-css'))return;
  var s=document.createElement('style');s.id='nk-env-carte-css';
  s.textContent='.nk-carte-env{width:100%;max-width:420px;box-sizing:border-box;margin-top:12px;padding:12px 14px;border-radius:12px;background:rgba(255,255,255,.08);border:1px solid rgba(232,200,119,.35);color:#F6EFE3;font-size:14.5px;line-height:1.4;text-align:center}'+
    '.nk-carte-env b{color:#fff}.nk-carte-env button{margin-top:10px;width:100%;height:44px;border:none;border-radius:22px;background:#E2A93B;color:#2a2118;font:inherit;font-weight:700;font-size:15px;cursor:pointer}';
  document.head.appendChild(s);
}
function _envCarteBloc(c){
  if(!c||!c.don_id||!window._mbMid||c.beneficiaire_id!==window._mbMid||window._DEMO_MODE||!window.sb)return;
  sb.from('dons').select('id,montant,statut,confirme_par_beneficiaire').eq('id',c.don_id).maybeSingle().then(function(r){
    var d=r&&r.data,o=E('nk-carte-ov');
    if(!d||d.statut!=='verse'||!o||o.querySelector('.nk-carte-env'))return;
    var btns=o.querySelector('.nk-carte-btns');if(!btns)return;
    _envCarteCss();
    var b=document.createElement('div');b.className='nk-carte-env';
    b.innerHTML=d.confirme_par_beneficiaire===false
      ?'<div>Avec cette carte, les membres vous ont remis une enveloppe de <b>'+esc(fmtM(d.montant))+'</b>.</div><button type="button" onclick="envCarteRecu(\''+escJs(d.id)+'\',this)">J’ai bien reçu l’enveloppe</button>'
      :'<div>Enveloppe de <b>'+esc(fmtM(d.montant))+'</b> remise avec cette carte · réception confirmée.</div>';
    o.insertBefore(b,btns);
  },function(){});
}
function envCarteRecu(id,btn){
  if(btn){btn.disabled=true;btn.textContent='Enregistrement…';}
  sb.rpc('don_confirmer_reception',{p_id:id}).then(function(r){
    if(r.error){if(btn){btn.disabled=false;btn.textContent='J’ai bien reçu l’enveloppe';}toastErr(r.error.message);return;}
    var z=btn&&btn.parentNode;if(z)z.innerHTML='<div>Merci, la réception de l’enveloppe est confirmée.</div>';
    if(typeof chargeMembrePortal==='function'&&window.CU)setTimeout(function(){chargeMembrePortal(CU);},1500);
  },function(){if(btn){btn.disabled=false;btn.textContent='J’ai bien reçu l’enveloppe';}toastErr('Erreur réseau');});
}
(function(){
  if(typeof nkCarteMontrer!=='function')return;
  var _o=nkCarteMontrer;
  nkCarteMontrer=function(c){var r=_o.apply(this,arguments);try{_envCarteBloc(c);}catch(e){}return r;};
})();
