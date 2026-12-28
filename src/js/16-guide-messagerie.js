// ================================================================
// GUIDE VIDÉO — tutoriels filmés sur l'association démo (fichiers videos/guide/<clé>.mp4 + .jpg)
// ================================================================
var GUIDE_VIDEOS=[
  {k:'m1',f:'membre',t:'Me connecter',d:'Email, mot de passe, mot de passe oublié'},
  {k:'m2',f:'membre',t:'Mon tableau de bord',d:'Mes comptes, la prochaine réunion, mes paiements'},
  {k:'m3',f:'membre',t:'Déclarer un paiement',d:'Prévenir le trésorier en quelques secondes'},
  {k:'m4',f:'membre',t:'Ma tontine',d:'Mon mois de gain et mes cotisations'},
  {k:'d1',f:'membre',t:'« Comment je paie ? »',d:'Laure et Serge en conversation',dlg:true},
  {k:'s1',f:'secretaire',t:'Enregistrer une réunion',d:'Lieu, appel, retards et absents'},
  {k:'s2',f:'secretaire',t:'Lancer un vote',d:'Question, majorité, date limite'},
  {k:'s4',f:'secretaire',t:'Lancer un cycle de tontine',d:'Parts, tirage, calendrier'},
  {k:'s5',f:'secretaire',t:'Créer un projet',d:'Participants, part de chacun, caisse dédiée'},
  {k:'d3',f:'secretaire',t:'« Tu as noté les retards ? »',d:'Jean-Paul et Mireille en conversation',dlg:true},
  {k:'t1',f:'tresorier',t:'Valider un paiement',d:'Les déclarations des membres'},
  {k:'t2',f:'tresorier',t:'La caisse et ses dépenses',d:'Journal, sorties, solde'},
  {k:'t3',f:'tresorier',t:"La caisse d'un projet",d:'Entrées et sorties du projet'},
  {k:'d2',f:'tresorier',t:'« J\'ai bien reçu ton paiement »',d:'Jean-Paul et Serge en conversation',dlg:true},
  {k:'p2',f:'president',t:'Relire et valider le PV',d:'Le procès-verbal de chaque réunion'}
];
var GUIDE_FONCTIONS={membre:'👤 Membre',secretaire:'🗂️ Secrétaire',tresorier:'💰 Trésorier',president:'👑 Président'};
// Liste de vidéos (lecture à la demande : rien n'est téléchargé avant d'appuyer sur ▶)
function guideHtml(fonctions){
  return fonctions.map(function(fn){
    var vids=GUIDE_VIDEOS.filter(function(v){return v.f===fn;});
    if(!vids.length)return '';
    return '<div style="margin-bottom:22px"><div style="font-weight:700;font-size:15px;color:var(--text);margin-bottom:10px">'+GUIDE_FONCTIONS[fn]+'</div>'+
      '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px">'+
      vids.map(function(v){
        return '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;overflow:hidden">'+
          '<video controls playsinline preload="none" poster="videos/guide/'+v.k+'.jpg" src="videos/guide/'+v.k+'.mp4" style="display:block;width:100%;aspect-ratio:9/16;background:#F6EFE3"></video>'+
          '<div style="padding:8px 10px"><div style="font-size:13px;font-weight:700;color:var(--text)">'+(v.dlg?'💬 ':'')+v.t+'</div>'+
          '<div style="font-size:11px;color:var(--text3);margin-top:2px">'+v.d+'</div></div></div>';
      }).join('')+'</div></div>';
  }).join('');
}
// Une seule vidéo à la fois
document.addEventListener('play',function(e){
  if(e.target&&e.target.tagName==='VIDEO')document.querySelectorAll('video').forEach(function(v){if(v!==e.target)v.pause();});
},true);
// Fenêtre « Comment ça marche ? » (écran de connexion) : vidéos des membres
function ouvrirGuideModal(){
  var old=E('guide-modal');if(old)old.remove();
  var m=document.createElement('div');m.id='guide-modal';
  m.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;overflow-y:auto;padding:20px 14px';
  m.innerHTML='<div style="background:var(--bg);border-radius:16px;max-width:720px;margin:0 auto;padding:20px">'+
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px">'+
    '<div style="font-size:18px;font-weight:700;color:var(--text)">🎬 Comment ça marche ?</div>'+
    '<button onclick="fermerGuideModal()" style="background:var(--bg3);border:1px solid var(--border);border-radius:8px;padding:6px 12px;cursor:pointer;color:var(--text2)">✕ Fermer</button></div>'+
    '<div style="font-size:13px;color:var(--text2);margin-bottom:16px">Des vidéos d’une minute pour bien démarrer avec Nkap.</div>'+
    guideHtml(['membre'])+'</div>';
  m.addEventListener('click',function(e){if(e.target===m)fermerGuideModal();});
  document.body.appendChild(m);
}
function fermerGuideModal(){var m=E('guide-modal');if(m){m.querySelectorAll('video').forEach(function(v){v.pause();});m.remove();}}
// Page « Guide vidéo » de l'espace bureau : les vidéos de sa fonction (+ membre) ; le président et l'administrateur voient tout
function rGuide(){
  var role=window._roleInBureau;
  var fns=(!role||role==='president'||window._isSuperAdmin)?['president','tresorier','secretaire','membre']:[role,'membre'];
  sH('guide-content','<div class="card" style="margin-bottom:16px"><div style="font-size:13px;color:var(--text2)">Des vidéos d’une minute, filmées dans l’application, pour chaque tâche'+(role&&role!=='president'?' de votre fonction':' du bureau et des membres')+'.</div></div>'+guideHtml(fns));
}

function switchMbTab(tabId,noSave){
  if(!noSave)window._mbActiveTab=tabId;
  document.querySelectorAll('.mb-tab-panel').forEach(function(p){p.style.display='none';});
  document.querySelectorAll('[id^="mbtb-"]').forEach(function(b){
    b.style.color='var(--text2)';b.style.borderBottomColor='transparent';
  });
  var panel=E('mbt-'+tabId);if(panel)panel.style.display='block';
  var btn=E('mbtb-'+tabId);
  if(btn){btn.style.color='var(--accent-ink)';btn.style.borderBottomColor='var(--accent)';}
  // Charger Vente Argent à la première ouverture de l'onglet
  if(tabId==='va'){
    var vz=E('mb-va-zone');
    if(vz&&!vz._vaLoaded){vz._vaLoaded=true;chargeVAZoneMembre(window._mbMid,window._mbAid,getSym());}
  }
  if(tabId==='messages')chatOuvrir('mb-chat-zone',window._mbAid);
}

// ================================================================
// MESSAGERIE : un fil de discussion par association (temps réel)
// Table « messages » : l'auteur, son nom et son rôle sont fixés par la base.
// Effacer : son propre message, ou tout message pour le bureau (RLS).
// ================================================================
var _chat={aid:null,chan:null,box:null,msgs:[],mod:false,reacs:[],ment:{},picker:null};
// Réglages de la Discussion (associations.regle_discussion, NULL = défauts : choix A, 28/12/2026)
var NK_DISC_DEFAUT={actif:true,reponses:true,reactions:true,mentions:true,wizz:'non',annonces:false,odj:false,soutien:false};
var NK_REACTIONS=['👍','🙏','👏','❤️','😂'];
function nkDisc(k){
  var r=(window.CA&&CA.regle_discussion)||{};
  return (r[k]===undefined||r[k]===null)?NK_DISC_DEFAUT[k]:r[k];
}
function _chatPeutWizz(){var w=nkDisc('wizz');return w==='tous'||(w==='bureau'&&_chat.mod);}
// Membres actifs (fiche) pour les mentions et les wizz : portail membre ou espace bureau
function _chatMembres(){
  var L=(_chat.box&&_chat.box.id==='mb-chat-zone')?(window._mbPortalMembres||[]):(window.MC||[]);
  return L.filter(function(m){return (m.statut||'actif')==='actif';});
}
function _chatMoi(){
  if(_chat.box&&_chat.box.id==='mb-chat-zone'&&window._mbMid)return window._mbMid;
  var e=String((CU&&CU.email)||'').toLowerCase();
  var m=(window.MC||[]).find(function(x){return String(x.email||'').toLowerCase()===e;});
  return m?m.id:null;
}
function _chatNomMembre(id){
  var m=(window._mbPortalMembres||[]).concat(window.MC||[]).find(function(x){return x.id===id;});
  return m?((m.prenom||'')+' '+(m.nom||'')).trim():'';
}
function _chatCss(){
  if(E('chat-css'))return;
  var s=document.createElement('style');s.id='chat-css';
  s.textContent=
    '.chat-wrap{position:relative;display:flex;flex-direction:column;height:min(68vh,640px);background:var(--card);border-radius:var(--radius);box-shadow:var(--shadow);overflow:hidden}'+
    // Style « Place du village » (28/12/2026) : fond sable, bande tissée, pastille et couleur par membre,
    // messages d'une même personne regroupés.
    '.chat-tissu{display:block;width:100%;height:10px;flex-shrink:0}'+
    '.chat-list{flex:1;overflow-y:auto;padding:12px 10px;display:flex;flex-direction:column;gap:3px;background:#F6EFE3}'+
    '.chat-day{align-self:center;display:flex;align-items:center;gap:10px;font-family:var(--nk-serif,serif);font-size:14px;color:#6e5b45;margin:12px 0 6px}'+
    '.chat-day::before,.chat-day::after{content:"";width:36px;height:1px;background:#cdbb9f}'+
    '.chat-row{display:flex;gap:8px;align-items:flex-end;align-self:flex-start;max-width:88%}'+
    '.chat-row.moi{align-self:flex-end}.chat-row.debut{margin-top:8px}'+
    '.chat-av{width:34px;height:34px;border-radius:50%;color:#fff;font-weight:700;font-size:12.5px;flex-shrink:0;display:flex;align-items:center;justify-content:center;background-size:cover;background-position:center}'+
    '.chat-av.vide{visibility:hidden}'+
    '.chat-msg{min-width:0;background:#fff;border:1px solid transparent;border-radius:16px 16px 16px 4px;padding:7px 12px}'+
    '.chat-msg.suite{border-top-left-radius:4px}'+
    '.chat-msg.moi{background:var(--accent);color:var(--on-accent);border-radius:16px 16px 4px 16px}'+
    '.chat-msg.moi.suite{border-top-right-radius:4px}'+
    '.chat-msg.pour-moi{border-color:var(--accent)}'+
    '.chat-aut{font-size:12.5px;font-weight:700;color:var(--accent-ink);margin-bottom:2px}'+
    '.chat-role{font-weight:600;color:#6e5b45;margin-left:4px}'+
    '.chat-txt{font-size:14.5px;line-height:1.38;color:var(--text);white-space:pre-wrap;overflow-wrap:anywhere}'+
    '.chat-msg.moi .chat-txt{color:var(--on-accent)}'+
    '.chat-ment{color:var(--accent-ink);font-weight:700;background:rgba(0,0,0,.05);border-radius:4px;padding:0 3px}'+
    '.chat-msg.moi .chat-ment{color:inherit;background:rgba(255,255,255,.22)}'+
    '.chat-meta{font-size:10.5px;color:#6e5b45;margin-top:3px;display:flex;gap:10px;justify-content:flex-end;align-items:center}'+
    '.chat-msg.moi .chat-meta,.chat-msg.moi .chat-rep,.chat-msg.moi .chat-del{color:var(--on-accent);opacity:.9}'+
    '.chat-msg.moi .chat-del{text-decoration:underline}'+
    '.chat-msg.moi .chat-cite{border-left-color:currentColor;background:rgba(255,255,255,.2);color:var(--on-accent)}'+
    '.chat-msg.moi .chat-cite b{color:inherit}'+
    '.chat-del{background:none;border:none;color:var(--red);cursor:pointer;font-size:11px;padding:0}'+
    '.chat-rep{background:none;border:none;color:var(--accent-ink);cursor:pointer;font-size:11px;padding:0;font-weight:600}'+
    '.chat-msg{cursor:pointer}.chat-msg.flash{outline:2px solid var(--accent);outline-offset:2px}'+
    '.chat-cite{border-left:3px solid var(--accent);background:rgba(0,0,0,.04);border-radius:6px;padding:4px 8px;margin:2px 0 5px;font-size:12px;color:var(--text2);overflow:hidden;cursor:pointer}'+
    '.chat-cite b{display:block;font-size:11px;color:var(--accent-ink)}'+
    '.chat-cite span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
    '.chat-cible{display:none;align-items:center;gap:8px;padding:8px 12px;border-top:1px solid var(--border);background:var(--bg3);font-size:12px;color:var(--text2)}'+
    '.chat-cible .chat-cite{flex:1;margin:0;background:var(--card);cursor:default}'+
    '.chat-cible button{background:none;border:none;font-size:18px;line-height:1;color:var(--text3);cursor:pointer;padding:0 4px}'+
    '.chat-reacs{display:flex;gap:4px;flex-wrap:wrap;margin-top:5px}'+
    '.chat-reac{border:1px solid var(--border);background:var(--card);border-radius:12px;padding:0 7px;font-size:12.5px;line-height:22px;color:var(--text2);cursor:pointer}'+
    '.chat-reac.on{border-color:var(--accent);background:var(--accent-light);color:var(--accent-ink);font-weight:600}'+
    '.chat-reac.plus{color:var(--text3)}'+
    '.chat-wizz{align-self:center;display:flex;align-items:center;gap:8px;margin:8px 0;max-width:88%;background:#fff;border:1px dashed #cdbb9f;border-radius:12px;padding:8px 14px;font-size:13px;color:#2a2118;text-align:left}'+
    '.chat-wizz svg{width:18px;height:18px;stroke:#B5462E;fill:none;stroke-width:1.8;stroke-linejoin:round;flex-shrink:0}'+
    '.chat-form{display:flex;gap:8px;padding:10px;border-top:1px solid #e5d8c3;background:#F6EFE3}'+
    '.chat-form textarea{flex:1;resize:none;height:46px;border:1px solid #cdbb9f;border-radius:23px;padding:12px 16px;font:inherit;font-size:14.5px;background:#fff;color:var(--text)}'+
    '.chat-form button{background:var(--accent);color:var(--on-accent);border:none;border-radius:23px;padding:0 18px;font-weight:700;cursor:pointer}'+
    '.chat-form .chat-wbtn{background:#fff;color:#B5462E;border:1px solid #cdbb9f;border-radius:50%;padding:0;width:46px;display:flex;align-items:center;justify-content:center}'+
    '.chat-wbtn svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linejoin:round}'+
    '.chat-sugg{position:absolute;left:10px;right:10px;bottom:68px;background:var(--card);border:1px solid var(--border);border-radius:8px;overflow:hidden;z-index:3;display:none}'+
    '.chat-sugg button{display:block;width:100%;text-align:left;border:none;background:none;padding:9px 12px;font:inherit;font-size:14px;color:var(--text);cursor:pointer}'+
    '.chat-sugg button:hover,.chat-sugg button.on{background:var(--bg3)}'+
    '.chat-feuille{position:absolute;inset:0;background:rgba(17,24,39,.35);z-index:5;display:flex;align-items:flex-end}'+
    '.chat-feuille>div{background:var(--card);width:100%;max-height:85%;overflow:auto;border-radius:12px 12px 0 0;padding:14px}'+
    '.chat-feuille h4{font-family:var(--nk-serif,inherit);font-size:18px;font-weight:600;margin:0 0 4px}'+
    '.chat-feuille .note{font-size:12px;color:var(--text3);margin-bottom:10px}'+
    '.chat-feuille .lst button{display:flex;justify-content:space-between;align-items:center;width:100%;border:1px solid var(--border);background:var(--card);border-radius:8px;padding:9px 12px;margin-bottom:6px;font:inherit;font-size:14px;color:var(--text);cursor:pointer;text-align:left}'+
    '.chat-feuille .lst button.groupe{border-color:var(--orange);color:var(--orange);font-weight:600}'+
    '.chat-feuille input[type=search]{width:100%;margin-bottom:8px}'+
    '.chat-badge{background:var(--red);color:#fff;border-radius:10px;font-size:9px;font-weight:700;padding:1px 5px;margin-left:4px}'+
    '.nk-wizz-tremble{animation:nkWizz .6s cubic-bezier(.36,.07,.19,.97) both}'+
    '@keyframes nkWizz{10%,90%{transform:translate3d(-2px,0,0)}20%,80%{transform:translate3d(4px,0,0)}30%,50%,70%{transform:translate3d(-8px,0,0)}40%,60%{transform:translate3d(8px,0,0)}}'+
    '@media (prefers-reduced-motion:reduce){.nk-wizz-tremble{animation:none}}';
  document.head.appendChild(s);
}
var NK_ECLAIR='<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>';
// Bande tissée en haut de la Discussion (motif géométrique, décor)
var NK_TISSU='<svg class="chat-tissu" aria-hidden="true" preserveAspectRatio="none"><defs><pattern id="nk-tissu" width="24" height="10" patternUnits="userSpaceOnUse">'+
  '<rect width="24" height="10" fill="#E2A93B"/><path d="M0 10 5 0 10 10Z" fill="#B5462E"/><path d="M12 10 17 0 22 10Z" fill="#2a2118"/><circle cx="11" cy="3.5" r="1.4" fill="#F6EFE3"/>'+
  '</pattern></defs><rect width="100%" height="10" fill="url(#nk-tissu)"/></svg>';
// Couleur propre à chaque membre (lisible sur blanc et avec du texte blanc dessus)
var NK_CHAT_COULEURS=['#B5462E','#2F6690','#7A4FA0','#9A5B0C','#2E7D4F','#B03A6F','#4A5D8F','#8A5A2B'];
function _chatCouleur(m){
  var k=String(m.auth_user_id||m.auteur_nom||''),h=0;
  for(var i=0;i<k.length;i++)h=(h*31+k.charCodeAt(i))|0;
  return NK_CHAT_COULEURS[Math.abs(h)%NK_CHAT_COULEURS.length];
}
function _chatInitiales(n){
  var p=String(n||'?').trim().split(/\s+/).filter(Boolean);
  return ((p[0]||'?').charAt(0)+(p.length>1?p[p.length-1].charAt(0):'')).toUpperCase();
}
function _chatAvatar(m){
  var n=String(m.auteur_nom||'').trim().toLowerCase();
  var f=n&&_chatMembres().find(function(x){return ((x.prenom||'')+' '+(x.nom||'')).trim().toLowerCase()===n;});
  var ph=f&&f.photo_url&&/^https:\/\/[^"'()\s]+$/.test(f.photo_url)?f.photo_url:'';
  return '<div class="chat-av" style="background-color:'+_chatCouleur(m)+(ph?';background-image:url(\''+ph+'\')':'')+'">'+(ph?'':esc(_chatInitiales(m.auteur_nom)))+'</div>';
}
function chatOuvrir(cid,aid){
  _chatCss();
  var box=E(cid);if(!box||!aid)return;
  if(nkDisc('actif')===false){
    if(_chat.chan){try{sb.removeChannel(_chat.chan);}catch(e){}_chat.chan=null;}
    box.innerHTML='<div class="card" style="text-align:center;color:var(--text2)">La Discussion est désactivée dans cette association.</div>';
    _chat.box=box;_chat.aid=null;return;
  }
  // Déjà ouvert sur ce même conteneur : on marque juste comme lu
  var regleVue=JSON.stringify((window.CA&&CA.regle_discussion)||null);
  if(_chat.aid===aid&&_chat.box===box&&_chat.chan&&E('chat-list')&&_chat.regleVue===regleVue){_chatRendre(true);_chatWizzRecus();_chatHautCharger();_chatMarquerLu(aid);return;}
  if(_chat.chan){try{sb.removeChannel(_chat.chan);}catch(e){}_chat.chan=null;}
  // Ouverte ailleurs avant (page admin ↔ espace membre) : on vide l'ancienne, sinon
  // deux #chat-list / #chat-input existent et c'est la copie cachée qui reçoit tout.
  if(_chat.box&&_chat.box!==box)_chat.box.innerHTML='';
  _chat.regleVue=regleVue;_chat.aid=aid;_chat.box=box;_chat.msgs=[];_chat.reacs=[];_chat.mod=false;_chat.rep=null;_chat.ment={};_chat.picker=null;
  box.innerHTML='<div class="chat-wrap">'+NK_TISSU+'<div id="chat-haut"></div><div class="chat-list" id="chat-list"><div class="chat-day">Chargement…</div></div>'+
    '<div class="chat-sugg" id="chat-sugg"></div>'+
    '<div class="chat-cible" id="chat-cible"></div>'+
    '<form class="chat-form" onsubmit="chatEnvoyer(event)">'+
    '<button type="button" class="chat-wbtn chat-pbtn" id="chat-plus" style="display:none" onclick="chatPlusOuvrir()" title="Ajouter : annonce, point, carte" aria-label="Ajouter">+</button>'+
    '<button type="button" class="chat-wbtn" id="chat-wbtn" style="display:none" onclick="chatWizzOuvrir()" title="Envoyer un wizz" aria-label="Envoyer un wizz">'+NK_ECLAIR+'</button>'+
    '<textarea id="chat-input" maxlength="2000" placeholder="'+(nkDisc('mentions')?'Écrire un message… (@ pour mentionner)':'Écrire un message…')+'" oninput="chatSaisie()" onkeydown="chatTouche(event)"></textarea>'+
    '<button type="submit">Envoyer</button></form></div>'+
    '<div style="font-size:11px;color:var(--text3);margin-top:6px">💬 Visible par tous les membres de l\'association. Chacun peut effacer ses messages ; le bureau peut effacer n\'importe quel message.'+
    (nkDisc('wizz')!=='non'?' <a href="#" id="chat-wizz-pref" onclick="chatWizzPref(event)" style="color:inherit;text-decoration:underline"></a>':'')+'</div>';
  _chatWizzPrefLire(aid);
  Promise.all([sb.rpc('is_admin_of',{target_association_id:aid}),sb.rpc('est_bureau_de',{target_association_id:aid})]).then(function(r){
    _chat.mod=!!((r[0]&&r[0].data)||(r[1]&&r[1].data));
    if(_chat.aid===aid){_chatRendre();var w=E('chat-wbtn');if(w)w.style.display=_chatPeutWizz()?'flex':'none';_chatHautCharger();}
  },function(){});
  var w0=E('chat-wbtn');if(w0)w0.style.display=_chatPeutWizz()?'flex':'none';
  sb.from('messages').select('*').eq('association_id',aid).order('created_at',{ascending:false}).limit(200).then(function(r){
    if(_chat.aid!==aid)return;
    var l=E('chat-list');
    if(r.error){if(l)l.innerHTML='<div class="chat-day">Messagerie indisponible pour le moment.</div>';return;}
    _chat.msgs=(r.data||[]).reverse();_chatRendre(true);_chatWizzRecus();_chatMarquerLu(aid);
    if(_chat.msgs.length&&nkDisc('reactions')){
      sb.from('message_reactions').select('id,message_id,auth_user_id,emoji').eq('association_id',aid).gte('created_at',_chat.msgs[0].created_at).then(function(q){
        if(_chat.aid!==aid||!q||q.error)return;_chat.reacs=q.data||[];_chatRendre();
      },function(){});
    }
  });
  _chat.chan=sb.channel('chat-'+aid)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:'association_id=eq.'+aid},function(p){
      var m=p.new;if(_chat.aid!==aid||!m)return;
      if(_chat.msgs.some(function(x){return x.id===m.id;}))return;
      _chat.msgs.push(m);_chatRendre(true);
      if(m.genre==='wizz'&&_chatPourMoi(m))nkWizzSecouer();
      if(m.genre==='annonce')_chatHautCharger();
      if(_chatVisible())_chatMarquerLu(aid);else chatNonLus(aid);
    })
    .on('postgres_changes',{event:'DELETE',schema:'public',table:'messages'},function(p){
      var id=p.old&&p.old.id;if(!id)return;
      var n=_chat.msgs.length;_chat.msgs=_chat.msgs.filter(function(x){return x.id!==id;});
      if(_chat.msgs.length!==n)_chatRendre();
    })
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'message_reactions',filter:'association_id=eq.'+aid},function(p){
      var x=p.new;if(_chat.aid!==aid||!x||_chat.reacs.some(function(y){return y.id===x.id;}))return;
      _chat.reacs=_chat.reacs.filter(function(y){return !(y._tmp&&y.message_id===x.message_id&&y.emoji===x.emoji&&y.auth_user_id===x.auth_user_id);});
      _chat.reacs.push(x);_chatRendre();
    })
    .on('postgres_changes',{event:'DELETE',schema:'public',table:'message_reactions'},function(p){
      var id=p.old&&p.old.id;if(!id)return;
      var n=_chat.reacs.length;_chat.reacs=_chat.reacs.filter(function(y){return y.id!==id;});
      if(_chat.reacs.length!==n)_chatRendre();
    })
    .subscribe();
}
function _chatVisible(){return !!(_chat.box&&_chat.box.offsetParent!==null&&document.visibilityState==='visible');}
function _chatPourMoi(m){var moi=_chatMoi();return !!(moi&&(m.cibles||[]).indexOf(moi)>=0);}
// Texte échappé, avec les @Prénom Nom des membres cités mis en valeur
function _chatTexte(m){
  var t=esc(m.contenu);
  (m.cibles||[]).map(_chatNomMembre).filter(Boolean).sort(function(a,b){return b.length-a.length;}).forEach(function(n){
    var e=esc('@'+n);t=t.split(e).join('<span class="chat-ment">'+e+'</span>');
  });
  return t;
}
function _chatReacsHTML(m){
  var L=_chat.reacs.filter(function(x){return x.message_id===m.id;});
  if(!nkDisc('reactions')&&!L.length)return '';
  var h='';
  NK_REACTIONS.forEach(function(e){
    var n=L.filter(function(x){return x.emoji===e;});if(!n.length)return;
    var mien=n.some(function(x){return CU&&x.auth_user_id===CU.id;});
    h+='<button type="button" class="chat-reac'+(mien?' on':'')+'" onclick="event.stopPropagation();chatReagir(\''+m.id+'\',\''+e+'\')">'+e+' '+n.length+'</button>';
  });
  if(nkDisc('reactions')){
    if(_chat.picker===m.id)NK_REACTIONS.forEach(function(e){h+='<button type="button" class="chat-reac plus" onclick="event.stopPropagation();chatReagir(\''+m.id+'\',\''+e+'\')" aria-label="Réagir '+e+'">'+e+'</button>';});
    else h+='<button type="button" class="chat-reac plus" onclick="event.stopPropagation();chatPicker(\''+m.id+'\')" title="Réagir" aria-label="Réagir">+</button>';
  }
  return '<div class="chat-reacs">'+h+'</div>';
}
function _chatRendre(scroll){
  var l=E('chat-list');if(!l)return;
  if(!_chat.msgs.length){l.innerHTML='<div class="chat-day">Aucun message pour l\'instant. Lance la discussion ! 👋</div>';return;}
  var enBas=l.scrollHeight-l.scrollTop-l.clientHeight<80,jour='',h='';
  var rep=nkDisc('reponses');
  // Regroupement : même auteur, même jour, moins de 5 min d'écart, messages ordinaires
  var L=_chat.msgs,suite=[];
  function _jr(m){return new Date(m.created_at).toDateString();}
  function _ord(m){return m&&m.genre!=='wizz'&&m.genre!=='annonce';}
  L.forEach(function(m,i){
    var p=L[i-1];
    suite[i]=!!(i&&_ord(m)&&_ord(p)&&p.auth_user_id===m.auth_user_id&&_jr(p)===_jr(m)&&(new Date(m.created_at)-new Date(p.created_at))<300000);
  });
  L.forEach(function(m,i){
    var d=new Date(m.created_at),j=d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
    if(j!==jour){jour=j;h+='<div class="chat-day">'+esc(j.charAt(0).toUpperCase()+j.slice(1))+'</div>';}
    var moi=!!(CU&&m.auth_user_id===CU.id);
    if(m.genre==='wizz'){
      var c=m.cibles||[],pm=_chatPourMoi(m);
      var qui=pm?(c.length>1?'à plusieurs membres, dont vous':'à vous'):(c.length>1?'à '+c.length+' membres':'à '+(_chatNomMembre(c[0])||'un membre'));
      h+='<div class="chat-wizz">'+NK_ECLAIR+'<span>'+(moi?'Vous avez':esc(m.auteur_nom||'Un membre')+' a')+' envoyé un wizz '+esc(qui)+' · '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})+'</span></div>';
      return;
    }
    var cite='';
    if(m.reponse_a){
      var o=_chat.msgs.find(function(x){return x.id===m.reponse_a;});
      cite=o?'<div class="chat-cite" onclick="event.stopPropagation();chatAllerA(\''+o.id+'\')"><b>'+esc(_chatNom(o))+'</b><span>'+esc(o.contenu)+'</span></div>'
            :'<div class="chat-cite"><span><i>Message effacé ou plus ancien</i></span></div>';
    }
    var su=suite[i],fin=!suite[i+1];
    h+='<div class="chat-row'+(moi?' moi':'')+(su?'':' debut')+'">'+
      (moi?'':(fin?_chatAvatar(m):'<div class="chat-av vide"></div>'))+
      '<div class="chat-msg'+(moi?' moi':'')+(su?' suite':'')+(m.genre==='annonce'?' annonce':'')+(!moi&&_chatPourMoi(m)?' pour-moi':'')+'" id="chat-m-'+m.id+'"'+(rep?' onclick="chatRepondre(\''+m.id+'\',event)"':'')+'>'+
      (moi||su?'':'<div class="chat-aut"'+(m.genre==='annonce'?'':' style="color:'+_chatCouleur(m)+'"')+'>'+esc(m.auteur_nom||'Membre')+(m.auteur_role&&m.auteur_role!=='membre'?'<span class="chat-role">· '+esc(m.auteur_role)+'</span>':'')+'</div>')+
      cite+(m.genre==='annonce'?'<div style="font-size:11px;font-weight:700;color:#a8650f">ANNONCE DU BUREAU</div>':'')+
      '<div class="chat-txt">'+_chatTexte(m)+'</div>'+
      _chatReacsHTML(m)+
      '<div class="chat-meta">'+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})+
      (rep?'<button type="button" class="chat-rep" onclick="event.stopPropagation();chatRepondre(\''+m.id+'\')">Répondre</button>':'')+
      (moi||_chat.mod?'<button type="button" class="chat-del" onclick="event.stopPropagation();chatEffacer(\''+m.id+'\')">Effacer</button>':'')+'</div></div></div>';
  });
  l.innerHTML=h;
  if(scroll||enBas)l.scrollTop=l.scrollHeight;
}
function _chatNom(m){return (CU&&m.auth_user_id===CU.id)?'Vous':(m.auteur_nom||'Membre');}
// Répondre à un message : bandeau au-dessus de la saisie (croix pour annuler)
function chatRepondre(id,ev){
  if(!nkDisc('reponses'))return;
  // Un toucher sert aussi à sélectionner du texte : on ne réagit pas à une sélection
  if(ev&&window.getSelection&&String(window.getSelection()).length)return;
  var m=_chat.msgs.find(function(x){return x.id===id;});if(!m||m.genre==='wizz')return;
  _chat.rep=id;
  var c=E('chat-cible');
  if(c){
    c.innerHTML='<div class="chat-cite"><b>Réponse à '+esc(_chatNom(m))+'</b><span>'+esc(m.contenu)+'</span></div>'+
      '<button type="button" onclick="chatAnnulerReponse()" title="Annuler la réponse" aria-label="Annuler la réponse">×</button>';
    c.style.display='flex';
  }
  var t=E('chat-input');if(t)t.focus();
}
function chatAnnulerReponse(){
  _chat.rep=null;var c=E('chat-cible');if(c){c.style.display='none';c.innerHTML='';}
}
function chatAllerA(id){
  var el=E('chat-m-'+id);if(!el)return;
  el.scrollIntoView({block:'center',behavior:'smooth'});
  el.classList.add('flash');setTimeout(function(){el.classList.remove('flash');},1600);
}
// ── Réactions ──
function chatPicker(id){_chat.picker=_chat.picker===id?null:id;_chatRendre();}
function chatReagir(mid,emoji){
  if(!CU||!_chat.aid)return;
  _chat.picker=null;
  var mien=_chat.reacs.find(function(x){return x.message_id===mid&&x.emoji===emoji&&x.auth_user_id===CU.id;});
  if(mien){
    _chat.reacs=_chat.reacs.filter(function(x){return x!==mien;});_chatRendre();
    if(mien._tmp)return;
    sb.from('message_reactions').delete().eq('id',mien.id).then(function(r){if(r&&r.error){toastErr('Réaction non retirée : '+r.error.message);}});
    return;
  }
  if(!nkDisc('reactions'))return;
  var tmp={id:'tmp-'+Date.now(),_tmp:true,message_id:mid,emoji:emoji,auth_user_id:CU.id};
  _chat.reacs.push(tmp);_chatRendre();
  sb.from('message_reactions').insert({association_id:_chat.aid,message_id:mid,emoji:emoji}).select('id,message_id,auth_user_id,emoji').single().then(function(r){
    _chat.reacs=_chat.reacs.filter(function(x){return x!==tmp;});
    if(r.error){if(!/duplicate|unique/i.test(r.error.message))toastErr('Réaction non enregistrée : '+r.error.message);_chatRendre();return;}
    if(!_chat.reacs.some(function(x){return x.id===r.data.id;}))_chat.reacs.push(r.data);
    _chatRendre();
  });
}
// ── @mention ──
function _sansAccent(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
function chatSaisie(){
  var t=E('chat-input'),bx=E('chat-sugg');if(!t||!bx)return;
  if(!nkDisc('mentions')){bx.style.display='none';return;}
  var av=t.value.slice(0,t.selectionStart||t.value.length);
  var mm=av.match(/(^|\s)@([^\s@]{0,20})$/);
  if(!mm){bx.style.display='none';return;}
  var q=_sansAccent(mm[2]),moi=_chatMoi();
  var L=_chatMembres().filter(function(m){
    if(m.id===moi)return false;
    var p=_sansAccent(m.prenom),n=_sansAccent(m.nom);
    return !q||p.indexOf(q)===0||n.indexOf(q)===0||(p+' '+n).indexOf(q)===0;
  }).slice(0,6);
  if(!L.length){bx.style.display='none';return;}
  bx.innerHTML=L.map(function(m,i){return '<button type="button"'+(i===0?' class="on"':'')+' onmousedown="event.preventDefault()" onclick="chatMentionner(\''+m.id+'\')">'+esc(((m.prenom||'')+' '+(m.nom||'')).trim())+'</button>';}).join('');
  bx.style.display='block';
}
function chatTouche(ev){
  var bx=E('chat-sugg');
  if(bx&&bx.style.display==='block'){
    if(ev.key==='Escape'){bx.style.display='none';return;}
    if(ev.key==='Enter'||ev.key==='Tab'){var b=bx.querySelector('button.on')||bx.querySelector('button');if(b){ev.preventDefault();b.click();return;}}
  }
  if(ev.key==='Enter'&&!ev.shiftKey)chatEnvoyer(ev);
}
function chatMentionner(id){
  var t=E('chat-input'),bx=E('chat-sugg');if(!t)return;
  var nom=_chatNomMembre(id);if(!nom)return;
  var pos=t.selectionStart||t.value.length,av=t.value.slice(0,pos),ap=t.value.slice(pos);
  av=av.replace(/@([^\s@]{0,20})$/,'@'+nom+' ');
  t.value=av+ap;_chat.ment[nom]=id;
  if(bx)bx.style.display='none';
  t.focus();try{t.setSelectionRange(av.length,av.length);}catch(e){}
}
function chatEnvoyer(ev){
  if(ev)ev.preventDefault();
  var t=E('chat-input');if(!t||!_chat.aid)return;
  var txt=(t.value||'').trim();if(!txt)return;
  t.disabled=true;
  var ligne={association_id:_chat.aid,contenu:txt};
  if(_chat.rep&&nkDisc('reponses'))ligne.reponse_a=_chat.rep;
  if(nkDisc('mentions')){
    var ids=Object.keys(_chat.ment).filter(function(n){return txt.indexOf('@'+n)>=0;}).map(function(n){return _chat.ment[n];});
    if(ids.length)ligne.cibles=ids.filter(function(x,i,a){return a.indexOf(x)===i;});
  }
  sb.from('messages').insert(ligne).select().single().then(function(r){
    t.disabled=false;
    if(r.error){toastErr('Message non envoyé : '+r.error.message);return;}
    t.value='';t.focus();chatAnnulerReponse();_chat.ment={};
    var bx=E('chat-sugg');if(bx)bx.style.display='none';
    if(r.data&&!_chat.msgs.some(function(x){return x.id===r.data.id;})){_chat.msgs.push(r.data);_chatRendre(true);}
    _chatMarquerLu(_chat.aid);
  });
}
// ── Wizz ──
function nkWizzSecouer(){
  var el=['screen-membre','screen-app'].map(E).find(function(x){return x&&x.style.display!=='none'&&x.offsetParent!==null;})||document.body;
  el.classList.remove('nk-wizz-tremble');void el.offsetWidth;el.classList.add('nk-wizz-tremble');
  setTimeout(function(){el.classList.remove('nk-wizz-tremble');},700);
  try{if(navigator.vibrate)navigator.vibrate([90,40,90,40,140]);}catch(e){}
}
// À l'ouverture : un wizz reçu depuis le dernier passage fait trembler une fois
function _chatWizzRecus(){
  if(!_chat.aid)return;
  var lu=lsGet('nkap-chat-lu-'+_chat.aid,'1970-01-01T00:00:00Z');
  if(_chat.msgs.some(function(m){return m.genre==='wizz'&&m.created_at>lu&&!(CU&&m.auth_user_id===CU.id)&&_chatPourMoi(m);}))setTimeout(nkWizzSecouer,400);
}
function _chatFeuille(html){
  var w=_chat.box&&_chat.box.querySelector('.chat-wrap');if(!w)return null;
  var f=w.querySelector('.chat-feuille');if(f)f.remove();
  f=document.createElement('div');f.className='chat-feuille';f.innerHTML='<div>'+html+'</div>';
  f.addEventListener('click',function(ev){if(ev.target===f)f.remove();});
  w.appendChild(f);return f;
}
function chatWizzFermer(){var f=_chat.box&&_chat.box.querySelector('.chat-feuille');if(f)f.remove();}
function chatWizzOuvrir(){
  if(!_chatPeutWizz())return;
  var moi=_chatMoi();
  var L=_chatMembres().filter(function(m){return m.id!==moi;}).sort(function(a,b){return ((a.prenom||'')+(a.nom||'')).localeCompare((b.prenom||'')+(b.nom||''),'fr');});
  var f=_chatFeuille('<h4>Envoyer un wizz</h4><div class="note">L’écran de la personne tremble. Un wizz toutes les 10 minutes à la même personne, 5 par jour au plus.</div>'+
    '<div class="lst" id="chat-wizz-groupe"></div>'+
    '<input type="search" id="chat-wizz-q" placeholder="Chercher un membre" oninput="chatWizzFiltrer()">'+
    '<div class="lst" id="chat-wizz-lst">'+L.map(function(m){var n=((m.prenom||'')+' '+(m.nom||'')).trim();return '<button type="button" data-n="'+esc(_sansAccent(n))+'" onclick="chatWizzEnvoyer([\''+m.id+'\'],\''+escJs(n)+'\')"><span>'+esc(n)+'</span>'+NK_ECLAIR.replace('<svg','<svg width="16" height="16" style="stroke:var(--orange);fill:none;stroke-width:1.8"')+'</button>';}).join('')+'</div>'+
    '<button type="button" class="btn btn-secondary" style="width:100%;margin-top:6px" onclick="chatWizzFermer()">Annuler</button>');
  if(f&&_chat.mod)_chatWizzGroupe();
}
function chatWizzFiltrer(){
  var q=_sansAccent((E('chat-wizz-q')||{}).value);
  document.querySelectorAll('#chat-wizz-lst button').forEach(function(b){b.style.display=!q||b.getAttribute('data-n').indexOf(q)>=0?'':'none';});
}
// Bureau : ceux qui n'ont pas répondu « Je viens / Je ne viens pas » à la prochaine réunion
function _chatWizzGroupe(){
  var aid=_chat.aid,t=td();
  sb.from('reunions').select('id,date_reunion,hote_membre_id,date_a_confirmer').eq('association_id',aid).gte('date_reunion',t).order('date_reunion').limit(5).then(function(r){
    var reu=((r&&r.data)||[]).filter(function(x){return !x.date_a_confirmer;})[0];
    if(!reu||_chat.aid!==aid)return;
    sb.from('reunion_reponses').select('membre_id').eq('association_id',aid).eq('reunion_id',reu.id).then(function(q){
      var ont=((q&&q.data)||[]).map(function(x){return x.membre_id;}),moi=_chatMoi();
      var ids=_chatMembres().filter(function(m){return ont.indexOf(m.id)<0&&m.id!==reu.hote_membre_id&&m.id!==moi;}).map(function(m){return m.id;});
      var g=E('chat-wizz-groupe');if(!g||!ids.length)return;
      window._chatWizzIds=ids;
      g.innerHTML='<button type="button" class="groupe" onclick="chatWizzEnvoyer(window._chatWizzIds,\''+ids.length+' membres\')"><span>Ceux qui n’ont pas répondu ('+ids.length+')<br><span style="font-size:12px;font-weight:400">Réunion du '+esc(fdD(reu.date_reunion))+'</span></span>'+NK_ECLAIR.replace('<svg','<svg width="16" height="16" style="stroke:currentColor;fill:none;stroke-width:1.8"')+'</button>';
    });
  });
}
function chatWizzEnvoyer(ids,qui){
  if(!_chat.aid||!ids||!ids.length)return;
  chatWizzFermer();
  sb.from('messages').insert({association_id:_chat.aid,contenu:'wizz',genre:'wizz',cibles:ids}).select().single().then(function(r){
    if(r.error){toastErr(r.error.message);return;}
    toast('Wizz envoyé à '+qui);
    if(r.data&&!_chat.msgs.some(function(x){return x.id===r.data.id;})){_chat.msgs.push(r.data);_chatRendre(true);}
  });
}
// Préférence : recevoir ou non les wizz (utilisateurs.wizz_refuse, par association)
function _chatWizzPrefLire(aid){
  var a=E('chat-wizz-pref');if(!a||!CU)return;
  sb.from('utilisateurs').select('wizz_refuse').eq('auth_user_id',CU.id).eq('association_id',aid).limit(1).then(function(r){
    var refuse=!!(r&&r.data&&r.data[0]&&r.data[0].wizz_refuse);
    _chat.wizzRefuse=refuse;a.textContent=refuse?'Recevoir à nouveau les wizz':'Ne plus recevoir de wizz';
  },function(){});
}
function chatWizzPref(ev){
  if(ev)ev.preventDefault();
  var aid=_chat.aid,v=!_chat.wizzRefuse;if(!aid)return;
  sb.rpc('regler_wizz',{p_assoc:aid,p_refuse:v}).then(function(r){
    if(r.error){toastErr(r.error.message);return;}
    toast(v?'Vous ne recevrez plus de wizz':'Vous recevez à nouveau les wizz');
    _chatWizzPrefLire(aid);
  });
}
// ── Configuration → Discussion ──
function chargerConfDiscussion(){
  var r=(window.CA&&CA.regle_discussion)||{};
  ['actif','reponses','reactions','mentions','annonces','odj','soutien'].forEach(function(k){var e=E('conf-disc-'+k);if(e)e.checked=nkDisc(k)===true;});
  var w=E('conf-disc-wizz');if(w)w.value=nkDisc('wizz');
  majConfDiscussion();
}
function majConfDiscussion(){
  var on=!!(E('conf-disc-actif')||{}).checked,z=E('conf-disc-options');
  if(z){z.style.opacity=on?'':'.45';z.querySelectorAll('input,select').forEach(function(x){x.disabled=!on;});}
}
function lireConfDiscussion(){
  if(!E('conf-disc-actif'))return undefined;
  var o={};
  ['actif','reponses','reactions','mentions','annonces','odj','soutien'].forEach(function(k){o[k]=!!(E('conf-disc-'+k)||{}).checked;});
  var w=(E('conf-disc-wizz')||{}).value;o.wizz=(w==='tous'||w==='bureau')?w:'non';
  return o;
}
// ══ Discussion, étape 2 (28/12/2026) : annonce officielle, points pour l'ordre du jour, carte de soutien ══
// Zone #chat-haut au-dessus du fil ; bouton « + » (#chat-plus) pour créer. Rechargée à l'ouverture et après chaque action.
var _chatH={annonce:null,lect:null,reu:null,props:[],sout:[],cartes:[],mots:[]};
function _chatHautCss(){
  if(E('chat-css2'))return;
  var s=document.createElement('style');s.id='chat-css2';
  s.textContent=
    '#chat-haut{max-height:45%;overflow-y:auto;flex-shrink:0;border-bottom:1px solid var(--border)}#chat-haut:empty{display:none}'+
    '.ch-annonce{background:#f5e8cf;padding:10px 14px;font-size:13.5px;color:#1e2a24}'+
    '.ch-k{font-size:11px;font-weight:700;color:#a8650f;margin-bottom:2px}'+
    '.ch-txt{white-space:pre-wrap;overflow-wrap:anywhere}'+
    '.ch-pied{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin-top:6px;font-size:12px;color:#4d5a52}'+
    '.ch-lien{background:none;border:none;padding:0;font:inherit;font-size:12px;font-weight:600;color:var(--accent-ink);text-decoration:underline;text-underline-offset:2px;cursor:pointer}'+
    '.ch-bloc{padding:10px 14px;background:var(--card);border-top:1px solid var(--border);font-size:13.5px}'+
    '.ch-bloc summary{cursor:pointer;font-weight:600;color:var(--text)}'+
    '.ch-ligne{display:flex;gap:10px;align-items:center;padding:7px 0;border-top:1px solid var(--border)}'+
    '.ch-ligne:first-of-type{margin-top:6px}'+
    '.ch-ligne .q{flex:1;min-width:0}.ch-ligne small{display:block;color:var(--text3);font-size:11.5px}'+
    '.ch-vote{min-width:44px;border:1px solid var(--border);border-radius:6px;background:var(--card);color:var(--text2);font-size:12px;line-height:1.15;padding:3px 0;cursor:pointer}'+
    '.ch-vote b{display:block;font-size:14px}.ch-vote.on{border-color:var(--accent);background:var(--accent-light);color:var(--accent-ink)}'+
    '.ch-statut{font-size:10.5px;font-weight:700;border-radius:4px;padding:1px 5px;margin-left:4px}'+
    '.ch-statut.retenu{background:#e4eee6;color:#2f7d4f}.ch-statut.ecarte{background:#f3e3e1;color:#b3362b}'+
    '.ch-carte{background:#fbf8f1;border-top:1px solid #ead8b4}'+
    '.ch-carte .ch-k{color:#a8650f}'+
    '.ch-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}'+
    '.ch-btn{border:1px solid var(--accent);background:var(--card);color:var(--accent-ink);border-radius:6px;padding:4px 10px;font-size:12.5px;font-weight:600;cursor:pointer}'+
    '.ch-btn.plein{background:var(--accent);color:var(--on-accent)}'+
    '.ch-form{display:flex;gap:6px;margin-top:8px}.ch-form input{flex:1;min-width:0;padding:7px 10px;font-size:13.5px}'+
    '.chat-msg.annonce{border-color:#ead8b4;background:#fbf8f1}.chat-msg.annonce .chat-aut{color:#a8650f}'+
    '.chat-form .chat-pbtn{background:#fff;color:#2a2118;border:1px solid #cdbb9f;border-radius:50%;padding:0;width:46px;font-size:22px;font-weight:400}'+
    '.chat-feuille textarea,.chat-feuille select,.chat-feuille input[type=text]{width:100%;margin-bottom:10px}'+
    '.ch-menu button{display:block;width:100%;text-align:left;border:1px solid var(--border);background:var(--card);border-radius:8px;padding:10px 12px;margin-bottom:6px;font:inherit;font-size:14px;color:var(--text);cursor:pointer}'+
    '.ch-menu button small{display:block;color:var(--text3);font-size:12px}'+
    '.ch-mot{border-top:1px solid #ead8b4;padding:8px 0;font-size:14px}.ch-mot b{display:block;font-size:12px;color:#a8650f}';
  document.head.appendChild(s);
}
function _chatHautActif(){return nkDisc('annonces')||nkDisc('odj')||nkDisc('soutien');}
function _chatPlusMaj(){
  var b=E('chat-plus');if(!b)return;
  var ok=(_chat.mod&&(nkDisc('annonces')||nkDisc('soutien')))||(nkDisc('odj')&&_chatH.reu);
  b.style.display=ok?'':'none';
}
function _chatHautCharger(){
  var aid=_chat.aid;if(!aid||!E('chat-haut'))return;
  _chatHautCss();
  var t=td(),jobs=[];
  jobs.push(nkDisc('annonces')?sb.from('messages').select('*').eq('association_id',aid).eq('genre','annonce').eq('epingle',true).order('created_at',{ascending:false}).limit(1):Promise.resolve({data:[]}));
  jobs.push(nkDisc('odj')?sb.from('reunions').select('id,date_reunion,date_a_confirmer').eq('association_id',aid).gte('date_reunion',t).order('date_reunion').limit(5):Promise.resolve({data:[]}));
  jobs.push(nkDisc('soutien')?sb.from('cartes_soutien').select('*').eq('association_id',aid).order('created_at',{ascending:false}).limit(20):Promise.resolve({data:[]}));
  Promise.all(jobs).then(function(r){
    if(_chat.aid!==aid)return;
    _chatH.annonce=((r[0]&&r[0].data)||[])[0]||null;
    _chatH.reu=((r[1]&&r[1].data)||[]).filter(function(x){return !x.date_a_confirmer;})[0]||null;
    var limite=new Date(Date.now()-7*86400000).toISOString();
    _chatH.cartes=((r[2]&&r[2].data)||[]).filter(function(c){return c.statut==='ouverte'||(c.remise_le&&c.remise_le>limite);});
    var suite=[];
    var a=_chatH.annonce;_chatH.lect=null;
    if(a){
      if(_chat.mod)suite.push(sb.rpc('annonce_lecteurs',{p_msg:a.id}).then(function(q){_chatH.lect=(q&&q.data)||null;},function(){}));
      if(CU&&a.auth_user_id!==CU.id&&_chatVisible())sb.from('message_lectures').insert({association_id:aid,message_id:a.id}).then(function(){},function(){});
    }
    _chatH.props=[];_chatH.sout=[];
    if(_chatH.reu)suite.push(sb.from('odj_propositions').select('*').eq('association_id',aid).eq('reunion_id',_chatH.reu.id).order('created_at').then(function(q){
      _chatH.props=(q&&q.data)||[];
      if(!_chatH.props.length)return;
      return sb.from('odj_soutiens').select('id,proposition_id,auth_user_id').eq('association_id',aid).in('proposition_id',_chatH.props.map(function(p){return p.id;})).then(function(s){_chatH.sout=(s&&s.data)||[];});
    }));
    _chatH.mots=[];
    if(_chatH.cartes.length)suite.push(sb.from('cartes_mots').select('id,carte_id,auth_user_id,auteur_nom,texte,created_at').eq('association_id',aid).in('carte_id',_chatH.cartes.map(function(c){return c.id;})).order('created_at').then(function(q){_chatH.mots=(q&&q.data)||[];}));
    return Promise.all(suite);
  }).then(function(){if(_chat.aid===aid){_chatHautRendre();_chatPlusMaj();}},function(){});
}
function _chatHautRendre(){
  var z=E('chat-haut');if(!z)return;
  var h='',moi=CU&&CU.id;
  // 1. Annonce épinglée
  var a=_chatH.annonce;
  if(a&&nkDisc('annonces')){
    var pied='<span>'+esc(a.auteur_nom||'Le bureau')+(a.auteur_role&&a.auteur_role!=='membre'?' ('+esc(a.auteur_role)+')':'')+' · '+esc(fdD(String(a.created_at).slice(0,10)))+'</span>';
    if(_chat.mod){
      var L=_chatH.lect||[],nLu=L.filter(function(x){return x.lu;}).length;
      pied+=(L.length?'<span>Lue par <b>'+nLu+'</b> sur '+L.length+'</span><button type="button" class="ch-lien" onclick="chatAnnonceLecteurs()">Voir</button>':'')+
        (L.length&&nLu<L.length?'<button type="button" class="ch-lien" onclick="chatAnnonceRelancer()">Relancer</button>':'')+
        '<button type="button" class="ch-lien" onclick="chatAnnonceDesepingler()">Désépingler</button>';
    }
    h+='<div class="ch-annonce"><div class="ch-k">ANNONCE DU BUREAU · épinglée</div><div class="ch-txt">'+esc(a.contenu)+'</div><div class="ch-pied">'+pied+'</div></div>';
  }
  // 2. Points pour l'ordre du jour
  if(nkDisc('odj')&&_chatH.reu){
    var P=_chatH.props.slice().map(function(p){var s=_chatH.sout.filter(function(x){return x.proposition_id===p.id;});p._n=s.length;p._mien=s.some(function(x){return x.auth_user_id===moi;});return p;})
      .sort(function(x,y){return y._n-x._n||(x.created_at<y.created_at?-1:1);});
    h+='<details class="ch-bloc"'+(window._chatOdjOuvert?' open':'')+' ontoggle="window._chatOdjOuvert=this.open"><summary>Points pour la réunion du '+esc(fdD(_chatH.reu.date_reunion))+' ('+P.length+')</summary>'+
      P.map(function(p){
        var b=_chat.mod?(p.statut!=='retenu'?'<button type="button" class="ch-lien" onclick="chatOdjStatut(\''+p.id+'\',\'retenu\')">Retenir</button> ':'')+(p.statut!=='ecarte'?'<button type="button" class="ch-lien" onclick="chatOdjStatut(\''+p.id+'\',\'ecarte\')">Écarter</button> ':''):'';
        var retirer=(p.auth_user_id===moi&&p.statut==='propose')||_chat.mod?'<button type="button" class="ch-lien" style="color:var(--red)" onclick="chatOdjRetirer(\''+p.id+'\')">Retirer</button>':'';
        return '<div class="ch-ligne"><div class="q">'+esc(p.texte)+(p.statut!=='propose'?'<span class="ch-statut '+p.statut+'">'+(p.statut==='retenu'?'retenu':'écarté')+'</span>':'')+
          '<small>proposé par '+esc(p.auth_user_id===moi?'vous':(p.auteur_nom||'un membre'))+(b||retirer?' · '+b+retirer:'')+'</small></div>'+
          '<button type="button" class="ch-vote'+(p._mien?' on':'')+'" onclick="chatOdjSoutenir(\''+p.id+'\')" title="Soutenir ce point"><b>'+p._n+'</b>+1</button></div>';
      }).join('')+
      '<form class="ch-form" onsubmit="chatOdjProposer(event)"><input type="text" id="chat-odj-txt" maxlength="200" placeholder="Proposer un point pour cette réunion"><button type="submit" class="ch-btn plein">Proposer</button></form></details>';
  }
  // 3. Cartes de soutien
  if(nkDisc('soutien'))_chatH.cartes.forEach(function(c){
    var M=_chatH.mots.filter(function(x){return x.carte_id===c.id;}),mien=M.find(function(x){return x.auth_user_id===moi;});
    var pour=_chatNomMembre(c.beneficiaire_id)||'un membre',jeSuisBenef=c.beneficiaire_id===_chatMoi();
    var btns='';
    if(c.statut==='ouverte'&&!jeSuisBenef)btns+='<button type="button" class="ch-btn plein" onclick="chatCarteMot(\''+c.id+'\')">'+(mien?'Modifier mon mot':'Laisser un mot')+'</button>';
    btns+='<button type="button" class="ch-btn" onclick="chatCarteVoir(\''+c.id+'\')">Voir la carte</button>';
    if(_chat.mod&&c.statut==='ouverte')btns+='<button type="button" class="ch-btn" onclick="chatCarteRemettre(\''+c.id+'\')">Remettre la carte</button>';
    h+='<div class="ch-bloc ch-carte">'+(typeof nkCarteSvg==='function'?(_nkCarteCss(),'<div class="ch-carte-mini">'+nkCarteSvg(c.circonstance)+'</div>'):'')+'<div class="ch-k">CARTE DE SOUTIEN'+(c.statut==='remise'?' · remise le '+esc(fdD(String(c.remise_le).slice(0,10))):'')+'</div>'+
      '<div style="font-weight:600">'+esc(c.titre)+'</div><div style="font-size:12px;color:var(--text3)">'+(jeSuisBenef?'Pour vous':'Pour '+esc(pour))+' · '+M.length+' mot'+(M.length>1?'s':'')+'</div>'+
      '<div class="ch-btns" style="clear:both">'+btns+'</div></div>';
  });
  z.innerHTML=h;
}
// ── Menu « + » ──
function chatPlusOuvrir(){
  var h='<h4>Ajouter à la discussion</h4><div class="ch-menu">';
  if(_chat.mod&&nkDisc('annonces'))h+='<button type="button" onclick="chatAnnonceNouvelle()">Annonce officielle<small>Épinglée en haut, avec les accusés de lecture.</small></button>';
  if(nkDisc('odj')&&_chatH.reu)h+='<button type="button" onclick="chatWizzFermer();window._chatOdjOuvert=true;_chatHautRendre();var i=E(\'chat-odj-txt\');if(i)i.focus();">Proposer un point<small>Pour l’ordre du jour de la réunion du '+esc(fdD(_chatH.reu.date_reunion))+'.</small></button>';
  if(_chat.mod&&nkDisc('soutien'))h+='<button type="button" onclick="chatCarteNouvelle()">Carte de soutien<small>Deuil, naissance, mariage… chacun laisse un mot, le bénéficiaire reçoit la carte.</small></button>';
  _chatFeuille(h+'</div><button type="button" class="btn btn-secondary" style="width:100%" onclick="chatWizzFermer()">Annuler</button>');
}
// ── Annonce ──
function chatAnnonceNouvelle(){
  _chatFeuille('<h4>Annonce officielle</h4><div class="note">Elle est épinglée en haut de la Discussion (elle remplace l’annonce précédente) et chaque membre reçoit une notification.</div>'+
    '<textarea id="chat-annonce-txt" rows="4" maxlength="2000" placeholder="Ex. La réunion de janvier est avancée au samedi 9, 17 h, chez Kofi."></textarea>'+
    '<button type="button" class="btn btn-primary" style="width:100%" onclick="chatAnnoncePublier()">Publier l’annonce</button>'+
    '<button type="button" class="btn btn-secondary" style="width:100%;margin-top:6px" onclick="chatWizzFermer()">Annuler</button>');
  setTimeout(function(){var t=E('chat-annonce-txt');if(t)t.focus();},50);
}
function chatAnnoncePublier(){
  var t=E('chat-annonce-txt'),v=(t&&t.value||'').trim();if(!v){toastErr('Écrivez le texte de l’annonce.');return;}
  sb.from('messages').insert({association_id:_chat.aid,contenu:v,genre:'annonce'}).select().single().then(function(r){
    if(r.error){toastErr(r.error.message);return;}
    chatWizzFermer();toast('Annonce publiée');
    if(r.data&&!_chat.msgs.some(function(x){return x.id===r.data.id;})){_chat.msgs.push(r.data);_chatRendre(true);}
    _chatHautCharger();
  });
}
function chatAnnonceLecteurs(){
  var L=_chatH.lect||[];
  var lu=L.filter(function(x){return x.lu;}),pas=L.filter(function(x){return !x.lu;});
  var li=function(x){return '<div style="padding:4px 0;border-top:1px solid var(--border);font-size:14px">'+esc(x.nom)+(x.a_un_compte?'':' <span style="font-size:11px;color:var(--text3)">(pas de compte)</span>')+'</div>';};
  _chatFeuille('<h4>Qui a lu l’annonce</h4>'+
    '<div style="font-weight:600;color:var(--green);margin-top:6px">Lue ('+lu.length+')</div>'+(lu.map(li).join('')||'<div class="note">Personne pour l’instant.</div>')+
    '<div style="font-weight:600;color:var(--text3);margin-top:12px">Pas encore lue ('+pas.length+')</div>'+(pas.map(li).join('')||'<div class="note">Tout le monde l’a lue.</div>')+
    '<button type="button" class="btn btn-secondary" style="width:100%;margin-top:12px" onclick="chatWizzFermer()">Fermer</button>');
}
function chatAnnonceRelancer(){
  var a=_chatH.annonce;if(!a)return;
  if(!confirm('Renvoyer une notification aux membres qui n’ont pas encore lu l’annonce ?'))return;
  sb.rpc('relancer_annonce',{p_msg:a.id}).then(function(r){if(r.error){toastErr(r.error.message);return;}toast('Relance envoyée');});
}
function chatAnnonceDesepingler(){
  var a=_chatH.annonce;if(!a||!confirm('Retirer cette annonce du haut de la Discussion ? Elle reste dans le fil.'))return;
  sb.rpc('desepingler_annonce',{p_msg:a.id}).then(function(r){if(r.error){toastErr(r.error.message);return;}_chatHautCharger();});
}
// ── Ordre du jour ──
function chatOdjProposer(ev){
  if(ev)ev.preventDefault();
  var i=E('chat-odj-txt'),v=(i&&i.value||'').trim();if(v.length<3){toastErr('Écrivez le point à proposer.');return;}
  if(!_chatH.reu)return;
  sb.from('odj_propositions').insert({association_id:_chat.aid,reunion_id:_chatH.reu.id,texte:v}).then(function(r){
    if(r.error){toastErr(r.error.message);return;}
    window._chatOdjOuvert=true;toast('Point proposé');_chatHautCharger();
  });
}
function chatOdjSoutenir(pid){
  var mien=_chatH.sout.find(function(x){return x.proposition_id===pid&&x.auth_user_id===(CU&&CU.id);});
  var q=mien?sb.from('odj_soutiens').delete().eq('id',mien.id):sb.from('odj_soutiens').insert({association_id:_chat.aid,proposition_id:pid});
  q.then(function(r){if(r&&r.error&&!/duplicate|unique/i.test(r.error.message)){toastErr(r.error.message);return;}_chatHautCharger();});
}
function chatOdjStatut(pid,st){
  sb.from('odj_propositions').update({statut:st}).eq('id',pid).select('id').then(function(r){
    if(r.error||!r.data||!r.data.length){toastErr('Modification refusée'+(r.error?' : '+r.error.message:''));return;}_chatHautCharger();
  });
}
function chatOdjRetirer(pid){
  if(!confirm('Retirer ce point ?'))return;
  sb.from('odj_propositions').delete().eq('id',pid).select('id').then(function(r){
    if(r.error||!r.data||!r.data.length){toastErr('Impossible de retirer ce point.');return;}_chatHautCharger();
  });
}
// ── Carte de soutien ──
function chatCarteNouvelle(){
  var L=_chatMembres().slice().sort(function(a,b){return ((a.prenom||'')+(a.nom||'')).localeCompare((b.prenom||'')+(b.nom||''),'fr');});
  _chatFeuille('<h4>Carte de soutien</h4><div class="note">Chaque membre peut y laisser un mot. Le bénéficiaire ne voit rien tant que vous n’avez pas remis la carte : c’est une surprise.</div>'+
    '<label for="chat-carte-pour">Pour</label><select id="chat-carte-pour"><option value="">Choisir le membre…</option>'+L.map(function(m){return '<option value="'+m.id+'">'+esc(((m.prenom||'')+' '+(m.nom||'')).trim())+'</option>';}).join('')+'</select>'+
    '<label for="chat-carte-titre">Titre</label><input type="text" id="chat-carte-titre" maxlength="120" placeholder="Ex. Félicitations pour la naissance de votre fille">'+
    '<button type="button" class="btn btn-primary" style="width:100%" onclick="chatCarteCreer()">Ouvrir la carte</button>'+
    '<button type="button" class="btn btn-secondary" style="width:100%;margin-top:6px" onclick="chatWizzFermer()">Annuler</button>');
}
function chatCarteCreer(){
  var pour=(E('chat-carte-pour')||{}).value,titre=((E('chat-carte-titre')||{}).value||'').trim();
  if(!pour){toastErr('Choisissez le membre.');return;}
  if(titre.length<3){toastErr('Donnez un titre à la carte.');return;}
  sb.from('cartes_soutien').insert({association_id:_chat.aid,beneficiaire_id:pour,titre:titre}).then(function(r){
    if(r.error){toastErr(r.error.message);return;}
    chatWizzFermer();toast('Carte ouverte : les membres sont prévenus');_chatHautCharger();
  });
}
function chatCarteMot(cid){
  var mien=_chatH.mots.find(function(x){return x.carte_id===cid&&x.auth_user_id===(CU&&CU.id);});
  var c=_chatH.cartes.find(function(x){return x.id===cid;});if(!c)return;
  _chatFeuille('<h4>Un mot pour '+esc(_chatNomMembre(c.beneficiaire_id)||'le bénéficiaire')+'</h4><div class="note">'+esc(c.titre)+'</div>'+
    '<textarea id="chat-mot-txt" rows="4" maxlength="300" placeholder="Votre message…">'+esc(mien?mien.texte:'')+'</textarea>'+
    '<button type="button" class="btn btn-primary" style="width:100%" onclick="chatCarteSigner(\''+cid+'\')">'+(mien?'Enregistrer':'Signer la carte')+'</button>'+
    (mien?'<button type="button" class="btn btn-secondary" style="width:100%;margin-top:6px;color:var(--red)" onclick="chatCarteRetirerMot(\''+mien.id+'\')">Retirer mon mot</button>':'')+
    '<button type="button" class="btn btn-secondary" style="width:100%;margin-top:6px" onclick="chatWizzFermer()">Annuler</button>');
  setTimeout(function(){var t=E('chat-mot-txt');if(t)t.focus();},50);
}
function chatCarteSigner(cid){
  var v=((E('chat-mot-txt')||{}).value||'').trim();if(!v){toastErr('Écrivez votre mot.');return;}
  var mien=_chatH.mots.find(function(x){return x.carte_id===cid&&x.auth_user_id===(CU&&CU.id);});
  var q=mien?sb.from('cartes_mots').update({texte:v}).eq('id',mien.id):sb.from('cartes_mots').insert({association_id:_chat.aid,carte_id:cid,texte:v});
  q.then(function(r){if(r.error){toastErr(r.error.message);return;}chatWizzFermer();toast('Merci, votre mot est sur la carte');_chatHautCharger();});
}
function chatCarteRetirerMot(id){
  sb.from('cartes_mots').delete().eq('id',id).then(function(r){if(r.error){toastErr(r.error.message);return;}chatWizzFermer();_chatHautCharger();});
}
function chatCarteVoir(cid){
  var c=_chatH.cartes.find(function(x){return x.id===cid;});if(!c)return;
  var M=_chatH.mots.filter(function(x){return x.carte_id===cid;});
  _chatFeuille('<div style="background:#fbf8f1;border:1px solid #ead8b4;border-radius:10px;padding:14px">'+
    '<div style="font-family:var(--nk-serif,inherit);font-size:20px;font-weight:600;text-align:center">'+esc(c.titre)+'</div>'+
    '<div style="text-align:center;font-size:12.5px;color:var(--text3);margin-bottom:8px">Pour '+esc(_chatNomMembre(c.beneficiaire_id)||'')+', de la part des membres de '+esc((CA&&CA.nom)||'l’association')+'</div>'+
    (M.map(function(x){return '<div class="ch-mot"><b>'+esc(x.auteur_nom||'Un membre')+'</b>'+esc(x.texte)+'</div>';}).join('')||'<div class="note" style="text-align:center">Pas encore de mot.</div>')+
    '</div><button type="button" class="btn btn-secondary" style="width:100%;margin-top:10px" onclick="chatWizzFermer()">Fermer</button>');
}
function chatCarteRemettre(cid){
  var M=_chatH.mots.filter(function(x){return x.carte_id===cid;});
  if(!confirm('Remettre la carte maintenant ? Le bénéficiaire la découvre avec ses '+M.length+' mot(s), et on ne peut plus en ajouter.'))return;
  sb.from('cartes_soutien').update({statut:'remise'}).eq('id',cid).select('id').then(function(r){
    if(r.error||!r.data||!r.data.length){toastErr('Remise refusée'+(r.error?' : '+r.error.message:''));return;}
    toast('Carte remise');_chatHautCharger();
  });
}

// Discussion coupée : plus d'entrée « Messagerie » ni d'onglet « Discussion »
function nkDiscAppliquer(){
  var off=nkDisc('actif')===false;
  document.querySelectorAll('.nav-item[onclick*="messagerie"]').forEach(function(n){n.style.display=off?'none':'';});
  var b=E('mbtb-messages');if(b)b.style.display=off?'none':'';
}
function chatEffacer(id){
  if(!confirm('Effacer ce message ?'))return;
  sb.from('messages').delete().eq('id',id).select('id').then(function(r){
    if(r.error||!r.data||!r.data.length){toastErr('Impossible d\'effacer ce message.');return;}
    _chat.msgs=_chat.msgs.filter(function(x){return x.id!==id;});_chatRendre();
  });
}
// Messages non lus : date du dernier passage gardée dans le navigateur, par association
function _chatMarquerLu(aid){lsSet('nkap-chat-lu-'+aid,new Date().toISOString());_chatBadge(0);}
function _chatBadge(n){
  ['chat-badge-mb','chat-badge-nav'].forEach(function(id){
    var b=E(id);if(b)b.innerHTML=n>0?'<span class="chat-badge">'+(n>99?'99+':n)+'</span>':'';
  });
}
function chatNonLus(aid){
  if(!aid||!CU||!window.sb||nkDisc('actif')===false)return;
  _chatCss();
  var lu=lsGet('nkap-chat-lu-'+aid,'1970-01-01T00:00:00Z');
  sb.from('messages').select('id',{count:'exact',head:true}).eq('association_id',aid).gt('created_at',lu).neq('auth_user_id',CU.id).then(function(r){
    if(!r.error)_chatBadge(r.count||0);
  },function(){});
}

function voterMembre(voteId,choix,mid,aid){
  sb.from('votes_reponses').insert({
    vote_id:voteId,association_id:aid,membre_id:mid,choix:choix
  }).then(function(r){
    if(r.error){
      // Contrainte d'unicité (vote_id, membre_id) → déjà voté
      toastErr(r.error.code==='23505'?'Vous avez déjà voté pour ce vote.':'Erreur : '+r.error.message);
      return;
    }
    toastOk('✅ Vote enregistré');
    chargeMembrePortal(CU);
  });
}

// chargeVAZoneMembre : voir 59-vente-argent-membres.js (onglet réorganisé le 19/12/2026)

function soumettreVADepot(mid,aid){
  var mt=+(E("mb-va-mt")||{}).value||0;
  var mois=(E("mb-va-mois")||{}).value||"";
  var date=(E("mb-va-date")||{}).value||td();
  var note=((E("mb-va-note")||{}).value||"").trim();
  var msgEl=E("mb-va-msg");
  var show=function(msg,ok){if(msgEl)msgEl.innerHTML='<div style="padding:8px 12px;border-radius:8px;font-size:13px;background:'+(ok?"rgba(26,158,122,.1)":"rgba(244,100,95,.1)")+';color:'+(ok?"var(--green)":"var(--red)")+'">'+msg+'</div>';};
  if(!mt||mt<=0){show("Montant invalide.");return;}
  if(!mois){show("Mois requis.");return;}
  var btn=E("mb-va-btn");if(btn){btn.disabled=true;btn.textContent="Envoi…";}
  sb.from("va_demandes_depot").insert({
    association_id:aid,
    membre_id:mid,
    montant:mt,
    mois:mois,
    date_depot:date,
    note:note||null,
    statut:"en_attente"
  }).then(function(r){
    if(btn){btn.disabled=false;btn.textContent="📤 Envoyer la demande à l'admin";}
    if(r.error){
      if(r.error.code==="42P01"){show("Table va_demandes_depot non créée. Voir SQL avec l'admin.");}
      else show("Erreur : "+r.error.message);
      return;
    }
    show("✅ Demande envoyée ! L'admin la confirmera prochainement.","ok");
    notifierEmailDemandeVADepot(mid,mt,(E("mb-va-mois")||{}).value||"",getSym());
    var f=E("mb-va-mt");if(f)f.value="";
    var fn=E("mb-va-note");if(fn)fn.value="";
    setTimeout(function(){chargeVAZoneMembre(mid,aid,getSym());},1000);
  });
}
function soumettreVARetrait(mid,aid,soldeMax){
  var mt=+(E('mb-va-ret-mt')||{}).value||0;
  var date=(E('mb-va-ret-date')||{}).value||td();
  var note=((E('mb-va-ret-note')||{}).value||"").trim();
  var msgEl=E('mb-va-ret-msg');
  var show=function(msg,ok){if(msgEl)msgEl.innerHTML='<div style="padding:8px 10px;border-radius:8px;font-size:12px;background:'+(ok?'rgba(26,158,122,.1)':'rgba(244,100,95,.1)')+';color:'+(ok?'var(--green)':'var(--red)')+'">'+msg+'</div>';};
  if(!mt||mt<=0){show("Montant invalide.");return;}
  if(mt>soldeMax){show("Montant supérieur à votre solde ("+fmt(soldeMax)+" ).");return;}
  var btn=E('mb-va-ret-btn');if(btn){btn.disabled=true;btn.textContent="Envoi…";}
  sb.from('va_demandes_retrait').insert({association_id:aid,membre_id:mid,montant:mt,date_retrait:date,note:note||null,statut:'en_attente'}).then(function(r){
    if(btn){btn.disabled=false;btn.textContent="📤 Envoyer la demande de retrait";}
    if(r.error){if(r.error.code==='42P01')show("Table va_demandes_retrait non créée. Voir SQL.");else show("Erreur : "+r.error.message);return;}
    show("✅ Demande envoyée ! L'admin effectuera le retrait.","ok");
    notifierEmailDemandeVARetrait(mid,mt,getSym());
    var f=E('mb-va-ret-mt');if(f)f.value="";
    setTimeout(function(){chargeVAZoneMembre(mid,aid,getSym());},1000);
  });
}

function validerVARetrait(demandeId,membreId,montant,dateRetrait){
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"EUR";
  var m=MC.find(function(x){return x.id===membreId;});
  var nom=m?m.prenom+" "+m.nom:"ce membre";
  if(!confirm("Confirmer le retrait Vente Argent ?\n\nMembre : "+nom+"\nMontant : "+fmt(montant)+" "+sym+"\nDate : "+fdD(dateRetrait)+"\n\nLe retrait sera enregistré à la date de la demande."))return;
  // Même principe que le dépôt : réserver la demande d'abord, puis enregistrer le retrait (annulation si échec)
  sb.from('va_demandes_retrait').update({statut:"confirme",date_confirmation:td()}).eq("id",demandeId).eq("statut","en_attente").select("id").then(function(rc){
    if(rc.error){toastErr("Erreur : "+rc.error.message);return;}
    if(!(rc.data||[]).length){toastWarn("Cette demande a déjà été traitée.");chargeDeclarations();return;}
    sb.from('va_retraits').insert({association_id:CA.id,membre_id:membreId,montant:montant,date_retrait:dateRetrait,motif:"Retrait demandé par le membre"}).then(function(r){
      if(r.error){
        sb.from('va_demandes_retrait').update({statut:"en_attente",date_confirmation:null}).eq("id",demandeId).then(function(){chargeDeclarations();});
        toastErr("Erreur retrait : "+r.error.message);return;
      }
      toastOk("Retrait de "+nom+" confirmé et enregistré dans Vente Argent !");
      notifierEmailVARetraitConfirme(membreId,montant,sym);
      notifierWAVARetrait(membreId,montant,sym);
      chargeDeclarations();
      rDash();
    });
  });
}

function rejeterVARetrait(demandeId){
  if(!confirm("Rejeter cette demande de retrait ?"))return;
  sb.from('va_demandes_retrait').update({statut:"rejete"}).eq("id",demandeId).then(function(){
    toastOk("Demande de retrait rejetée.");
    chargeDeclarations();
  });
}

function doLogoutMembre(){sb.auth.signOut().then(function(){retourAccueil();});}

