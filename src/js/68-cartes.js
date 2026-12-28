// ================================================================
// CARTES DE SOUTIEN ILLUSTRÉES (28/12/2026)
// Une vraie carte selon la circonstance (cartes_soutien.circonstance) :
// dessin + couleurs, enveloppe à ouvrir pour le bénéficiaire, mots manuscrits,
// « Mes cartes » dans le menu du membre, téléchargement en image.
// Remplace chatCarteNouvelle / chatCarteCreer / chatCarteVoir de 16.
// ================================================================
var NK_CARTES={
  deuil:{nom:'Deuil',titre:'Toutes nos condoléances',fond:'#F1F2F5',bord:'#d9dbe3',encre:'#3B3F5C',
    svg:'<rect width="260" height="200" fill="#E4E6EE"/><path d="M130 196C128 160 132 130 130 96" stroke="#5E7158" stroke-width="3" fill="none"/><path d="M130 150C112 140 100 142 92 132C108 128 122 134 130 146" fill="#7C8F72"/><path d="M131 128C148 118 160 120 168 110C152 106 138 114 131 124" fill="#7C8F72"/><g stroke="#9FA3B8" stroke-width="1.5"><path d="M130 98C112 80 100 58 104 34C118 50 128 72 130 98Z" fill="#fff"/><path d="M130 98C148 80 160 58 156 34C142 50 132 72 130 98Z" fill="#fff"/><path d="M130 98C116 86 92 84 76 92C92 104 114 106 130 98Z" fill="#F7F7FA"/><path d="M130 98C144 86 168 84 184 92C168 104 146 106 130 98Z" fill="#F7F7FA"/><path d="M130 98C126 76 126 54 130 30C134 54 134 76 130 98Z" fill="#fff"/></g><g fill="#C9A24A"><circle cx="126" cy="80" r="2"/><circle cx="134" cy="78" r="2"/><circle cx="130" cy="72" r="2"/></g>'},
  naissance:{nom:'Naissance',titre:'Bienvenue au bébé',fond:'#FDF3EE',bord:'#f0d9cc',encre:'#8A3E22',
    svg:'<rect width="260" height="200" fill="#F9E3D8"/><path d="M188 30A34 34 0 1 0 212 88A28 28 0 1 1 188 30Z" fill="#F4C76B"/><g fill="#fff"><path d="M60 40l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/><path d="M110 22l2 5 5 1-4 3 1 5-4-2-4 2 1-5-4-3 5-1Z"/><path d="M150 70l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1Z"/></g><path d="M60 128H200C200 162 174 180 130 180C86 180 60 162 60 128Z" fill="#9CC5D6"/><path d="M60 128C60 100 84 84 112 84V128Z" fill="#7FB0C4"/><path d="M66 128H194" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="92" cy="188" r="7" fill="#D98C6B"/><circle cx="168" cy="188" r="7" fill="#D98C6B"/>'},
  mariage:{nom:'Mariage',titre:'Tous nos vœux de bonheur',fond:'#FBF6EA',bord:'#eadfc2',encre:'#6E5418',
    svg:'<rect width="260" height="200" fill="#F4EBD3"/><g stroke="#7F9A6E" stroke-width="2" fill="none"><path d="M40 160C70 120 70 80 48 44"/><path d="M220 160C190 120 190 80 212 44"/></g><g fill="#9DB58B"><ellipse cx="58" cy="70" rx="10" ry="5" transform="rotate(-50 58 70)"/><ellipse cx="64" cy="104" rx="10" ry="5" transform="rotate(-70 64 104)"/><ellipse cx="58" cy="138" rx="10" ry="5" transform="rotate(-110 58 138)"/><ellipse cx="202" cy="70" rx="10" ry="5" transform="rotate(50 202 70)"/><ellipse cx="196" cy="104" rx="10" ry="5" transform="rotate(70 196 104)"/><ellipse cx="202" cy="138" rx="10" ry="5" transform="rotate(110 202 138)"/></g><circle cx="112" cy="110" r="32" fill="none" stroke="#C49A3A" stroke-width="9"/><circle cx="150" cy="110" r="32" fill="none" stroke="#DDB65A" stroke-width="9"/><path d="M150 64l6-10 6 10-6 6Z" fill="#fff" stroke="#C49A3A" stroke-width="1.5"/>'},
  maladie:{nom:'Maladie',titre:'Prompt rétablissement',fond:'#EFF6F1',bord:'#d3e6d9',encre:'#2C6440',
    svg:'<rect width="260" height="200" fill="#DCEEE3"/><circle cx="130" cy="150" r="58" fill="#F6D27A"/><g stroke="#F6D27A" stroke-width="5" stroke-linecap="round"><path d="M130 70V54"/><path d="M78 92L68 80"/><path d="M182 92L192 80"/><path d="M56 132H40"/><path d="M204 132H220"/></g><rect y="150" width="260" height="50" fill="#8DBF9C"/><path d="M130 150C130 132 130 120 130 106" stroke="#3F7A52" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M130 122C114 120 104 108 104 96C118 98 128 108 130 122Z" fill="#4E9464"/><path d="M130 114C146 112 156 100 156 88C142 90 132 100 130 114Z" fill="#5FA674"/>'},
  anniversaire:{nom:'Anniversaire',titre:'Joyeux anniversaire',fond:'#FFF5E2',bord:'#f1dfb6',encre:'#9B3A24',
    svg:'<rect width="260" height="200" fill="#FCE7BE"/><rect x="40" y="30" width="8" height="8" fill="#E0644A" transform="rotate(20 44 34)"/><rect x="210" y="44" width="8" height="8" fill="#3E7CB1" transform="rotate(-15 214 48)"/><circle cx="70" cy="70" r="4" fill="#3E7CB1"/><circle cx="196" cy="96" r="4" fill="#E0644A"/><circle cx="34" cy="120" r="4" fill="#5FA674"/><circle cx="226" cy="140" r="4" fill="#5FA674"/><rect x="70" y="120" width="120" height="60" rx="6" fill="#E0644A"/><path d="M70 136C90 146 110 128 130 138C150 148 170 130 190 138V126C190 122 188 120 184 120H76C72 120 70 122 70 126Z" fill="#FFF5E2"/><rect x="84" y="96" width="92" height="28" rx="5" fill="#F4C76B"/><g fill="#fff"><rect x="102" y="74" width="6" height="22"/><rect x="127" y="70" width="6" height="26"/><rect x="152" y="74" width="6" height="22"/></g><g fill="#F08A3C"><path d="M105 60C100 66 102 72 105 72C108 72 110 66 105 60Z"/><path d="M130 56C125 62 127 68 130 68C133 68 135 62 130 56Z"/><path d="M155 60C150 66 152 72 155 72C158 72 160 66 155 60Z"/></g><rect x="56" y="180" width="148" height="6" rx="3" fill="#C98F2E"/>'},
  reussite:{nom:'Réussite',titre:'Félicitations !',fond:'#EFF2FA',bord:'#d5dcef',encre:'#22325A',
    svg:'<rect width="260" height="200" fill="#DEE5F5"/><g fill="#C49A3A"><ellipse cx="78" cy="150" rx="12" ry="6" transform="rotate(-60 78 150)"/><ellipse cx="70" cy="124" rx="12" ry="6" transform="rotate(-80 70 124)"/><ellipse cx="72" cy="98" rx="12" ry="6" transform="rotate(-100 72 98)"/><ellipse cx="82" cy="74" rx="12" ry="6" transform="rotate(-120 82 74)"/><ellipse cx="182" cy="150" rx="12" ry="6" transform="rotate(60 182 150)"/><ellipse cx="190" cy="124" rx="12" ry="6" transform="rotate(80 190 124)"/><ellipse cx="188" cy="98" rx="12" ry="6" transform="rotate(100 188 98)"/><ellipse cx="178" cy="74" rx="12" ry="6" transform="rotate(120 178 74)"/></g><path d="M130 70L186 94L130 118L74 94Z" fill="#2B3E6B"/><path d="M100 106V132C100 142 160 142 160 132V106L130 118Z" fill="#22325A"/><path d="M186 94V128" stroke="#C49A3A" stroke-width="3"/><circle cx="186" cy="132" r="5" fill="#C49A3A"/><path d="M130 156l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2Z" fill="#F4C76B"/>'},
  merci:{nom:'Remerciement',titre:'Merci du fond du cœur',fond:'#F8EFF3',bord:'#ecd6df',encre:'#8A2B4C',
    svg:'<rect width="260" height="200" fill="#F1DDE5"/><path d="M130 172C84 140 62 116 62 88C62 66 78 52 96 52C110 52 122 60 130 74C138 60 150 52 164 52C182 52 198 66 198 88C198 116 176 140 130 172Z" fill="#B8456F"/><g fill="#fff"><circle cx="54" cy="150" r="9"/><circle cx="44" cy="142" r="6"/><circle cx="64" cy="140" r="6"/><circle cx="206" cy="46" r="9"/><circle cx="196" cy="38" r="6"/><circle cx="216" cy="36" r="6"/></g><circle cx="54" cy="146" r="3.5" fill="#F4C76B"/><circle cx="206" cy="42" r="3.5" fill="#F4C76B"/><path d="M100 84C104 76 112 72 120 74" stroke="#E7A0BA" stroke-width="5" fill="none" stroke-linecap="round"/>'},
  autre:{nom:'Autre',titre:'Avec toute notre amitié',fond:'#F6EFE3',bord:'#e5d8c3',encre:'#5A3A22',
    svg:'<defs><pattern id="nk-tissu-carte" width="24" height="12" patternUnits="userSpaceOnUse"><rect width="24" height="12" fill="#E2A93B"/><path d="M0 12L6 0L12 12Z" fill="#B5462E"/><path d="M12 12L18 0L24 12Z" fill="#2a2118"/></pattern></defs><rect width="260" height="200" fill="#EFE3CF"/><rect width="260" height="12" fill="url(#nk-tissu-carte)"/><rect y="188" width="260" height="12" fill="url(#nk-tissu-carte)"/><path d="M122 176C124 150 120 130 116 112H144C140 130 136 150 138 176Z" fill="#6E4A2E"/><path d="M118 116C104 108 90 112 78 104M142 116C156 108 170 112 182 104M130 112V96" stroke="#6E4A2E" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse cx="130" cy="74" rx="78" ry="36" fill="#5F8A4E"/><ellipse cx="84" cy="86" rx="30" ry="18" fill="#729C5F"/><ellipse cx="176" cy="86" rx="30" ry="18" fill="#729C5F"/><path d="M40 176H220" stroke="#B89A6E" stroke-width="3" stroke-linecap="round"/>'}
};
var NK_CARTES_ORDRE=['deuil','naissance','mariage','maladie','anniversaire','reussite','merci','autre'];
function nkCarteModele(k){return NK_CARTES[k]||NK_CARTES.autre;}
function nkCarteSvg(k,couper){
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 200" aria-hidden="true"'+(couper?' preserveAspectRatio="xMidYMid slice"':'')+' style="display:block;width:100%;height:auto">'+nkCarteModele(k).svg+'</svg>';
}
function _nkCartePolices(){
  if(E('nk-caveat'))return;
  var l=document.createElement('link');l.id='nk-caveat';l.rel='stylesheet';
  l.href='https://fonts.googleapis.com/css2?family=Caveat:wght@500;600&display=swap';
  document.head.appendChild(l);
}
function _nkCarteCss(){
  if(E('nk-carte-css'))return;
  var s=document.createElement('style');s.id='nk-carte-css';
  s.textContent=
    '.nk-carte-ov{position:fixed;inset:0;z-index:4000;background:rgba(42,33,24,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:18px 14px;box-sizing:border-box;overflow-y:auto}'+
    '.nk-carte{width:100%;max-width:420px;border-radius:12px;overflow:hidden;display:flex;flex-direction:column;max-height:calc(100vh - 110px)}'+
    '.nk-carte>svg{flex-shrink:0;height:min(30vh,240px)!important}'+
    '.nk-carte-tete{padding:14px 18px 6px;text-align:center}'+
    '.nk-carte-tete h3{margin:0;font-family:var(--nk-serif,Georgia,serif);font-size:25px;font-weight:500;line-height:1.15}'+
    '.nk-carte-tete div{font-size:13px;margin-top:4px;opacity:.85}'+
    '.nk-carte-mots{overflow-y:auto;padding:8px 20px 16px;display:flex;flex-direction:column;gap:12px;font-family:Caveat,cursive;color:#3a2a20}'+
    '.nk-carte-mot{padding-bottom:10px;border-bottom:1px solid rgba(0,0,0,.08)}.nk-carte-mot:last-child{border-bottom:none}'+
    '.nk-carte-mot p,.nk-carte-mot b{font-family:Caveat,cursive!important}'+
    '.nk-carte-mot p{margin:0;font-size:22px;line-height:1.15;white-space:pre-wrap;overflow-wrap:anywhere}'+
    '.nk-carte-mot b{display:block;text-align:right;font-size:19px;font-weight:600}'+
    '.nk-carte-btns{display:flex;gap:10px;width:100%;max-width:420px;margin-top:14px}'+
    '.nk-carte-btns button{height:48px;border-radius:24px;font:inherit;font-weight:700;font-size:15px;cursor:pointer}'+
    '.nk-carte-btns .p{flex:1;border:none;background:#E2A93B;color:#2a2118}'+
    '.nk-carte-btns .s{width:110px;border:1px solid #8a765e;background:transparent;color:#F6EFE3}'+
    '.nk-env{text-align:center;color:#F6EFE3;display:flex;flex-direction:column;align-items:center;gap:22px;max-width:340px}'+
    '.nk-env small{font-size:13px;letter-spacing:.08em;color:#E2A93B;font-weight:700}'+
    '.nk-env h3{margin:6px 0 0;font-family:var(--nk-serif,Georgia,serif);font-size:26px;font-weight:500;color:#F6EFE3}'+
    '.nk-env .pli{position:relative;width:300px;max-width:100%;animation:nkEnv 1.1s ease-out both}'+
    '.nk-env .pour{position:absolute;left:0;right:0;bottom:16px;font-family:Caveat,cursive;font-size:30px;color:#6e3a24}'+
    '.nk-env p{margin:0;font-size:15.5px;line-height:1.45;color:#e9dcc6}'+
    '.nk-env .p{width:100%;height:52px;border:none;border-radius:26px;background:#E2A93B;color:#2a2118;font:inherit;font-weight:700;font-size:16px;cursor:pointer}'+
    '.nk-env .s{background:none;border:none;color:#e9dcc6;font:inherit;font-size:14px;text-decoration:underline;cursor:pointer}'+
    '@keyframes nkEnv{from{transform:translateY(10px)}to{transform:translateY(0)}}'+
    '@media (prefers-reduced-motion:reduce){.nk-env .pli{animation:none}}'+
    '.nk-carte-choix{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:4px 0 12px}'+
    '.nk-carte-choix button{border:2px solid transparent;border-radius:8px;padding:0;overflow:hidden;background:none;cursor:pointer;text-align:center;font:inherit;font-size:11.5px;color:var(--text2)}'+
    '.nk-carte-choix button span{display:block;padding:3px 2px 4px}'+
    '.nk-carte-choix button.on{border-color:var(--accent);color:var(--accent-ink);font-weight:700}'+
    '.ch-carte-mini{float:left;width:58px;margin:2px 10px 4px 0;border-radius:5px;overflow:hidden}'+
    '.nk-mes-cartes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}'+
    '.nk-mes-cartes button{border:1px solid var(--border);border-radius:8px;overflow:hidden;background:var(--card);padding:0;cursor:pointer;text-align:left;font:inherit}'+
    '.nk-mes-cartes button div{padding:6px 8px;font-size:12.5px;color:var(--text)}.nk-mes-cartes small{display:block;color:var(--text3);font-size:11.5px}';
  document.head.appendChild(s);
}

// ── Création : choisir la circonstance (le titre se remplit) ──
var _nkCarteChoix='autre';
function chatCarteNouvelle(){
  _nkCarteCss();_nkCarteChoix='';
  var L=_chatMembres().slice().sort(function(a,b){return ((a.prenom||'')+(a.nom||'')).localeCompare((b.prenom||'')+(b.nom||''),'fr');});
  _chatFeuille('<h4>Carte de soutien</h4><div class="note">Chaque membre peut y laisser un mot. Le bénéficiaire ne voit rien tant que vous n’avez pas remis la carte : c’est une surprise.</div>'+
    '<label for="chat-carte-pour">Pour</label><select id="chat-carte-pour"><option value="">Choisir le membre…</option>'+L.map(function(m){return '<option value="'+m.id+'">'+esc(((m.prenom||'')+' '+(m.nom||'')).trim())+'</option>';}).join('')+'</select>'+
    '<div style="font-size:13px;font-weight:600;margin-top:2px">Circonstance</div>'+
    '<div class="nk-carte-choix" id="nk-carte-choix">'+NK_CARTES_ORDRE.map(function(k){
      return '<button type="button" data-k="'+k+'" onclick="chatCarteChoisir(\''+k+'\')" style="background:'+NK_CARTES[k].fond+'">'+nkCarteSvg(k)+'<span>'+esc(NK_CARTES[k].nom)+'</span></button>';
    }).join('')+'</div>'+
    '<label for="chat-carte-titre">Titre</label><input type="text" id="chat-carte-titre" maxlength="120" placeholder="Choisissez une circonstance ou écrivez un titre">'+
    '<button type="button" class="btn btn-primary" style="width:100%" onclick="chatCarteCreer()">Ouvrir la carte</button>'+
    '<button type="button" class="btn btn-secondary" style="width:100%;margin-top:6px" onclick="chatWizzFermer()">Annuler</button>');
}
function chatCarteChoisir(k){
  var t=E('chat-carte-titre'),ancien=_nkCarteChoix&&NK_CARTES[_nkCarteChoix]?NK_CARTES[_nkCarteChoix].titre:'';
  if(t&&(!t.value.trim()||t.value.trim()===ancien))t.value=NK_CARTES[k].titre;
  _nkCarteChoix=k;
  document.querySelectorAll('#nk-carte-choix button').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-k')===k);});
}
function chatCarteCreer(){
  var pour=(E('chat-carte-pour')||{}).value,titre=((E('chat-carte-titre')||{}).value||'').trim();
  if(!pour){toastErr('Choisissez le membre.');return;}
  if(!_nkCarteChoix){toastErr('Choisissez la circonstance.');return;}
  if(titre.length<3){toastErr('Donnez un titre à la carte.');return;}
  sb.from('cartes_soutien').insert({association_id:_chat.aid,beneficiaire_id:pour,titre:titre,circonstance:_nkCarteChoix}).then(function(r){
    if(r.error){toastErr(r.error.message);return;}
    chatWizzFermer();toast('Carte ouverte : les membres peuvent signer');_chatHautCharger();
  });
}

// ── Affichage de la carte (recto + mots) ──
function _nkCarteNomAsso(){return (window.CA&&CA.nom)||'l’association';}
function nkCarteHTML(c,mots,pourNom){
  var m=nkCarteModele(c.circonstance);
  return '<div class="nk-carte" style="background:'+m.fond+'">'+nkCarteSvg(c.circonstance,true)+
    '<div class="nk-carte-tete" style="color:'+m.encre+'"><h3>'+esc(c.titre)+'</h3><div>Pour '+esc(pourNom||'')+', de la part des membres de '+esc(_nkCarteNomAsso())+'</div></div>'+
    '<div class="nk-carte-mots">'+((mots||[]).map(function(x){
      return '<div class="nk-carte-mot"><p>'+esc(x.texte)+'</p><b style="color:'+_chatCouleur({auth_user_id:x.auth_user_id,auteur_nom:x.auteur_nom})+'">— '+esc(x.auteur_nom||'Un membre')+'</b></div>';
    }).join('')||'<div style="text-align:center;font-size:22px;opacity:.7">Pas encore de mot.</div>')+'</div></div>';
}
function _nkCarteOv(html){
  _nkCarteCss();_nkCartePolices();nkCarteFermer();
  var o=document.createElement('div');o.id='nk-carte-ov';o.className='nk-carte-ov nk-garder-emoji';
  o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');
  o.innerHTML=html;document.body.appendChild(o);
  o.addEventListener('click',function(e){if(e.target===o)nkCarteFermer();});
  return o;
}
function nkCarteFermer(){var o=E('nk-carte-ov');if(o)o.remove();}
var _nkCarteVue=null;
function nkCarteMontrer(c,mots,pourNom){
  _nkCarteVue={c:c,mots:mots||[],pour:pourNom||''};
  _nkCarteOv(nkCarteHTML(c,mots,pourNom)+
    '<div class="nk-carte-btns"><button type="button" class="p" onclick="nkCarteTelecharger()">Télécharger la carte</button><button type="button" class="s" onclick="nkCarteFermer()">Fermer</button></div>');
}
// L'enveloppe : le bénéficiaire ouvre sa carte
function nkCarteEnveloppe(c,mots,pourNom){
  try{localStorage.setItem('nk_carte_vue_'+c.id,'1');}catch(e){}
  var prenom=String(pourNom||'').trim().split(/\s+/)[0]||'';
  var n=(mots||[]).length;
  window._nkEnvCarte={c:c,mots:mots,pour:pourNom};
  _nkCarteOv('<div class="nk-env"><div><small>'+esc(String(_nkCarteNomAsso()).toUpperCase())+'</small><h3>Vous avez reçu une carte</h3></div>'+
    '<div class="pli"><svg viewBox="0 0 320 220" aria-hidden="true" style="display:block;width:100%;height:auto"><rect width="320" height="220" rx="8" fill="#F9E3D8"/><path d="M0 220L160 110L320 220Z" fill="#F3D2C2"/><path d="M0 0L160 128L320 0Z" fill="#EFC4B0"/><path d="M0 0L160 128L320 0" fill="none" stroke="#E2AE96" stroke-width="1.5"/><circle cx="160" cy="124" r="26" fill="#B5462E"/><circle cx="160" cy="124" r="20" fill="none" stroke="#D97A61" stroke-width="1.5"/>'+
      '<text x="160" y="131" text-anchor="middle" font-family="Georgia,serif" font-size="18" font-weight="700" fill="#F9E3D8">'+esc(_chatInitiales(_nkCarteNomAsso()))+'</text></svg>'+
      (prenom?'<div class="pour">Pour '+esc(prenom)+'</div>':'')+'</div>'+
    '<p>Les membres de '+esc(_nkCarteNomAsso())+' vous ont laissé <b style="color:#fff">'+(n>1?n+' mots':(n?'un mot':'une carte'))+'</b>.</p>'+
    '<button type="button" class="p" onclick="nkCarteOuvrirEnv()">Ouvrir ma carte</button>'+
    '<button type="button" class="s" onclick="nkCarteFermer()">Plus tard</button></div>');
}
function nkCarteOuvrirEnv(){var x=window._nkEnvCarte;if(x)nkCarteMontrer(x.c,x.mots,x.pour);}

// Depuis la Discussion (bloc « Carte de soutien »)
function chatCarteVoir(cid){
  var c=_chatH.cartes.find(function(x){return x.id===cid;});if(!c)return;
  var M=_chatH.mots.filter(function(x){return x.carte_id===cid;});
  var pour=_chatNomMembre(c.beneficiaire_id)||'';
  var vue=false;try{vue=!!localStorage.getItem('nk_carte_vue_'+c.id);}catch(e){}
  if(c.statut==='remise'&&c.beneficiaire_id===_chatMoi()&&!vue)nkCarteEnveloppe(c,M,pour);
  else nkCarteMontrer(c,M,pour);
}

// ── Télécharger en image (dessiné sur un canvas, sans service extérieur) ──
function _nkLignes(ctx,txt,larg){
  var res=[];String(txt||'').split('\n').forEach(function(par){
    var mots=par.split(/\s+/),l='';
    mots.forEach(function(w){var t=l?l+' '+w:w;if(ctx.measureText(t).width>larg&&l){res.push(l);l=w;}else l=t;});
    res.push(l);
  });
  return res;
}
function nkCarteTelecharger(){
  var v=_nkCarteVue;if(!v)return;
  var m=nkCarteModele(v.c.circonstance),W=1080,P=70,IH=Math.round(W*200/260);
  var serif=(getComputedStyle(document.documentElement).getPropertyValue('--nk-serif')||'Georgia,serif').trim();
  var polices=[document.fonts&&document.fonts.load('600 46px Caveat'),document.fonts&&document.fonts.load('500 64px Fraunces')].filter(Boolean);
  Promise.all(polices).catch(function(){}).then(function(){
    var img=new Image();
    img.onload=function(){
      var cv=document.createElement('canvas'),ctx=cv.getContext('2d');
      ctx.font='500 64px '+serif;var lt=_nkLignes(ctx,v.c.titre,W-2*P);
      ctx.font='30px "Source Sans 3",sans-serif';var ls=_nkLignes(ctx,'Pour '+v.pour+', de la part des membres de '+_nkCarteNomAsso(),W-2*P);
      ctx.font='500 46px Caveat,cursive';
      var blocs=v.mots.map(function(x){return _nkLignes(ctx,x.texte,W-2*P);});
      var H=IH+40+lt.length*74+ls.length*40+30;
      blocs.forEach(function(b){H+=b.length*52+50+34;});
      H+=60;
      cv.width=W;cv.height=H;
      ctx.fillStyle=m.fond;ctx.fillRect(0,0,W,H);
      ctx.drawImage(img,0,0,W,IH);
      var y=IH+40;ctx.textAlign='center';ctx.textBaseline='top';ctx.fillStyle=m.encre;
      ctx.font='500 64px '+serif;lt.forEach(function(l){ctx.fillText(l,W/2,y);y+=74;});
      ctx.font='30px "Source Sans 3",sans-serif';ctx.globalAlpha=.85;ls.forEach(function(l){ctx.fillText(l,W/2,y);y+=40;});ctx.globalAlpha=1;
      y+=30;
      v.mots.forEach(function(x,i){
        ctx.textAlign='left';ctx.fillStyle='#3a2a20';ctx.font='500 46px Caveat,cursive';
        blocs[i].forEach(function(l){ctx.fillText(l,P,y);y+=52;});
        ctx.textAlign='right';ctx.font='600 40px Caveat,cursive';ctx.fillStyle=_chatCouleur({auth_user_id:x.auth_user_id,auteur_nom:x.auteur_nom});
        ctx.fillText('— '+(x.auteur_nom||'Un membre'),W-P,y);y+=50;
        if(i<v.mots.length-1){ctx.fillStyle='rgba(0,0,0,.08)';ctx.fillRect(P,y+10,W-2*P,2);}
        y+=34;
      });
      cv.toBlob(function(blob){
        if(!blob){toastErr('Téléchargement impossible sur cet appareil.');return;}
        var nom='carte-'+(v.c.circonstance||'nkap')+'.png';
        try{
          var f=new File([blob],nom,{type:'image/png'});
          if(navigator.canShare&&navigator.canShare({files:[f]})&&/Android|iPhone|iPad/i.test(navigator.userAgent)){
            navigator.share({files:[f],title:v.c.titre}).catch(function(){});return;
          }
        }catch(e){}
        var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=nom;document.body.appendChild(a);a.click();
        setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},2000);
      },'image/png');
    };
    img.onerror=function(){toastErr('Téléchargement impossible sur cet appareil.');};
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 200" width="'+W+'" height="'+IH+'">'+m.svg+'</svg>');
  });
}

// ── Espace membre : enveloppe à l'arrivée + « Mes cartes » dans le menu ──
var _nkMesCartes={cle:'',t:0,L:[]};
function _nkMesCartesCharger(){
  var mid=window._mbMid,aid=window._mbAid;if(!mid||!aid||!window.sb||window._DEMO_MODE||window._supportActif)return;
  var cle=aid+'|'+mid;if(_nkMesCartes.cle===cle&&Date.now()-_nkMesCartes.t<120000)return;
  _nkMesCartes.cle=cle;_nkMesCartes.t=Date.now();
  sb.from('cartes_soutien').select('*').eq('association_id',aid).eq('beneficiaire_id',mid).eq('statut','remise').order('remise_le',{ascending:false}).limit(50).then(function(r){
    if(!r||r.error||_nkMesCartes.cle!==cle)return;
    _nkMesCartes.L=r.data||[];
    _nkMenuCartes();
    var limite=Date.now()-30*86400000;
    var nouv=_nkMesCartes.L.find(function(c){var vue=false;try{vue=!!localStorage.getItem('nk_carte_vue_'+c.id);}catch(e){}return !vue&&new Date(c.remise_le).getTime()>limite;});
    if(!nouv)return;
    // Attendre que la fenêtre « Quoi de neuf » soit fermée (au plus 2 minutes)
    (function essai(n){
      if(_nkMesCartes.cle!==cle||n>60)return;
      var s=E('screen-membre');
      if(E('nk-nouv')||E('nk-carte-ov')||(s&&s.style.display==='none')){setTimeout(function(){essai(n+1);},2000);return;}
      nkCarteDepuisPortail(nouv.id,true);
    })(0);
  },function(){});
}
function _nkMenuCartes(){
  var m=E('mb-menu');if(!m)return;
  var b=E('nk-menu-cartes');
  if(!_nkMesCartes.L.length){if(b)b.remove();return;}
  if(!b){
    b=document.createElement('button');b.id='nk-menu-cartes';b.className='nk-menu-it';
    b.onclick=function(){nkMbMenu();nkMesCartes();};
    m.insertBefore(b,m.firstChild);
  }
  b.textContent='Mes cartes ('+_nkMesCartes.L.length+')';
}
function _nkMonNom(){
  var f=(window._mbPortalMembres||[]).find(function(x){return x.id===window._mbMid;});
  return f?((f.prenom||'')+' '+(f.nom||'')).trim():'';
}
function nkCarteDepuisPortail(id,enveloppe){
  var c=_nkMesCartes.L.find(function(x){return x.id===id;});if(!c)return;
  sb.from('cartes_mots').select('id,carte_id,auth_user_id,auteur_nom,texte,created_at').eq('carte_id',id).order('created_at').then(function(q){
    var M=(q&&q.data)||[];
    if(enveloppe)nkCarteEnveloppe(c,M,_nkMonNom());else nkCarteMontrer(c,M,_nkMonNom());
  });
}
function nkMesCartes(){
  _nkCarteOv('<div style="width:100%;max-width:420px;background:var(--card);border-radius:12px;padding:16px;box-sizing:border-box">'+
    '<h4 style="margin:0 0 10px;font-family:var(--nk-serif,serif);font-size:20px;font-weight:600">Mes cartes</h4>'+
    '<div class="nk-mes-cartes">'+_nkMesCartes.L.map(function(c){
      return '<button type="button" onclick="nkCarteDepuisPortail(\''+c.id+'\')" style="background:'+nkCarteModele(c.circonstance).fond+'">'+nkCarteSvg(c.circonstance)+
        '<div>'+esc(c.titre)+'<small>'+esc(fdD(String(c.remise_le||'').slice(0,10)))+'</small></div></button>';
    }).join('')+'</div>'+
    '<button type="button" class="btn btn-secondary" style="width:100%;margin-top:12px" onclick="nkCarteFermer()">Fermer</button></div>');
}
(function(){
  if(typeof renderMembrePortal!=='function')return;
  var _orig=renderMembrePortal;
  renderMembrePortal=function(){
    var r=_orig.apply(this,arguments);
    try{setTimeout(_nkMesCartesCharger,2500);}catch(e){}
    return r;
  };
})();
