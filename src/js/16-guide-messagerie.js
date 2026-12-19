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
var _chat={aid:null,chan:null,box:null,msgs:[],mod:false};
function _chatCss(){
  if(E('chat-css'))return;
  var s=document.createElement('style');s.id='chat-css';
  s.textContent=
    '.chat-wrap{display:flex;flex-direction:column;height:min(68vh,640px);background:var(--card);border-radius:var(--radius);box-shadow:var(--shadow);overflow:hidden}'+
    '.chat-list{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px;background:var(--bg3)}'+
    '.chat-day{align-self:center;font-size:11px;color:var(--text3);background:var(--card);padding:2px 10px;border-radius:10px;margin:6px 0}'+
    '.chat-msg{max-width:80%;align-self:flex-start;background:var(--card);border:1px solid var(--border);border-radius:14px 14px 14px 4px;padding:8px 12px}'+
    '.chat-msg.moi{align-self:flex-end;background:var(--accent-light);border-color:rgba(26,158,122,.3);border-radius:14px 14px 4px 14px}'+
    '.chat-aut{font-size:11px;font-weight:700;color:var(--accent-ink);margin-bottom:2px}'+
    '.chat-role{font-weight:600;color:var(--text3);margin-left:4px}'+
    '.chat-txt{font-size:14px;color:var(--text);white-space:pre-wrap;overflow-wrap:anywhere}'+
    '.chat-meta{font-size:10px;color:var(--text3);margin-top:3px;display:flex;gap:10px;justify-content:flex-end;align-items:center}'+
    '.chat-del{background:none;border:none;color:var(--red);cursor:pointer;font-size:11px;padding:0}'+
    '.chat-form{display:flex;gap:8px;padding:10px;border-top:1px solid var(--border);background:var(--card)}'+
    '.chat-form textarea{flex:1;resize:none;height:46px;border:1px solid var(--border);border-radius:12px;padding:11px 12px;font:inherit;font-size:14px;background:var(--bg3);color:var(--text)}'+
    '.chat-form button{background:var(--accent);color:var(--on-accent);border:none;border-radius:12px;padding:0 18px;font-weight:700;cursor:pointer}'+
    '.chat-badge{background:var(--red);color:#fff;border-radius:10px;font-size:9px;font-weight:700;padding:1px 5px;margin-left:4px}';
  document.head.appendChild(s);
}
function chatOuvrir(cid,aid){
  _chatCss();
  var box=E(cid);if(!box||!aid)return;
  // Déjà ouvert sur ce même conteneur : on marque juste comme lu
  if(_chat.aid===aid&&_chat.box===box&&_chat.chan&&E('chat-list')){_chatRendre(true);_chatMarquerLu(aid);return;}
  if(_chat.chan){try{sb.removeChannel(_chat.chan);}catch(e){}_chat.chan=null;}
  _chat.aid=aid;_chat.box=box;_chat.msgs=[];_chat.mod=false;
  box.innerHTML='<div class="chat-wrap"><div class="chat-list" id="chat-list"><div class="chat-day">Chargement…</div></div>'+
    '<form class="chat-form" onsubmit="chatEnvoyer(event)">'+
    '<textarea id="chat-input" maxlength="2000" placeholder="Écrire un message…" onkeydown="if(event.key===\'Enter\'&&!event.shiftKey){chatEnvoyer(event);}"></textarea>'+
    '<button type="submit">Envoyer</button></form></div>'+
    '<div style="font-size:11px;color:var(--text3);margin-top:6px">💬 Visible par tous les membres de l\'association. Chacun peut effacer ses messages ; le bureau peut effacer n\'importe quel message.</div>';
  Promise.all([sb.rpc('is_admin_of',{target_association_id:aid}),sb.rpc('est_bureau_de',{target_association_id:aid})]).then(function(r){
    _chat.mod=!!((r[0]&&r[0].data)||(r[1]&&r[1].data));
    if(_chat.aid===aid)_chatRendre();
  },function(){});
  sb.from('messages').select('*').eq('association_id',aid).order('created_at',{ascending:false}).limit(200).then(function(r){
    if(_chat.aid!==aid)return;
    var l=E('chat-list');
    if(r.error){if(l)l.innerHTML='<div class="chat-day">Messagerie indisponible pour le moment.</div>';return;}
    _chat.msgs=(r.data||[]).reverse();_chatRendre(true);_chatMarquerLu(aid);
  });
  _chat.chan=sb.channel('chat-'+aid)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:'association_id=eq.'+aid},function(p){
      var m=p.new;if(_chat.aid!==aid||!m)return;
      if(_chat.msgs.some(function(x){return x.id===m.id;}))return;
      _chat.msgs.push(m);_chatRendre(true);
      if(_chatVisible())_chatMarquerLu(aid);else chatNonLus(aid);
    })
    .on('postgres_changes',{event:'DELETE',schema:'public',table:'messages'},function(p){
      var id=p.old&&p.old.id;if(!id)return;
      var n=_chat.msgs.length;_chat.msgs=_chat.msgs.filter(function(x){return x.id!==id;});
      if(_chat.msgs.length!==n)_chatRendre();
    })
    .subscribe();
}
function _chatVisible(){return !!(_chat.box&&_chat.box.offsetParent!==null&&document.visibilityState==='visible');}
function _chatRendre(scroll){
  var l=E('chat-list');if(!l)return;
  if(!_chat.msgs.length){l.innerHTML='<div class="chat-day">Aucun message pour l\'instant. Lance la discussion ! 👋</div>';return;}
  var enBas=l.scrollHeight-l.scrollTop-l.clientHeight<80,jour='',h='';
  _chat.msgs.forEach(function(m){
    var d=new Date(m.created_at),j=d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
    if(j!==jour){jour=j;h+='<div class="chat-day">'+esc(j)+'</div>';}
    var moi=!!(CU&&m.auth_user_id===CU.id);
    h+='<div class="chat-msg'+(moi?' moi':'')+'">'+
      (moi?'':'<div class="chat-aut">'+esc(m.auteur_nom||'Membre')+(m.auteur_role&&m.auteur_role!=='membre'?'<span class="chat-role">· '+esc(m.auteur_role)+'</span>':'')+'</div>')+
      '<div class="chat-txt">'+esc(m.contenu)+'</div>'+
      '<div class="chat-meta">'+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})+
      (moi||_chat.mod?'<button type="button" class="chat-del" onclick="chatEffacer(\''+m.id+'\')">Effacer</button>':'')+'</div></div>';
  });
  l.innerHTML=h;
  if(scroll||enBas)l.scrollTop=l.scrollHeight;
}
function chatEnvoyer(ev){
  if(ev)ev.preventDefault();
  var t=E('chat-input');if(!t||!_chat.aid)return;
  var txt=(t.value||'').trim();if(!txt)return;
  t.disabled=true;
  sb.from('messages').insert({association_id:_chat.aid,contenu:txt}).select().single().then(function(r){
    t.disabled=false;
    if(r.error){toastErr('Message non envoyé : '+r.error.message);return;}
    t.value='';t.focus();
    if(r.data&&!_chat.msgs.some(function(x){return x.id===r.data.id;})){_chat.msgs.push(r.data);_chatRendre(true);}
    _chatMarquerLu(_chat.aid);
  });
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
  if(!aid||!CU||!window.sb)return;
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

function chargeVAZoneMembre(mid,aid,sym){
  var zone=E("mb-va-zone");if(!zone)return;
  zone.innerHTML='<div style="text-align:center;padding:16px;color:var(--text3);font-size:13px">Chargement Vente Argent…</div>';
  var moisDef=new Date().toISOString().slice(0,7);
  var INP=function(id,type,val,ph,extra){return '<input type="'+type+'" id="'+id+'" '+(val?'value="'+val+'"':'')+(ph?'placeholder="'+ph+'"':'')+' '+(extra||'')+' style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid var(--border);background:var(--bg3);font-size:13px;margin-top:3px">';};
  var LBL=function(t){return '<label style="font-size:11px;color:var(--text3)">'+t+'</label>';};
  var SEC=function(t){return '<div style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">'+t+'</div>';};
  Promise.all([
    sb.from('va_depots').select('montant').eq('association_id',aid).eq('membre_id',mid),
    sb.from('va_retraits').select('montant').eq('association_id',aid).eq('membre_id',mid),
    sb.from('va_demandes_depot').select('*').eq('association_id',aid).eq('membre_id',mid).order('created_at',{ascending:false}),
    sb.from('va_demandes_retrait').select('*').eq('association_id',aid).eq('membre_id',mid).order('created_at',{ascending:false}),
    sb.from('va_interets_membres').select('*').eq('association_id',aid).eq('membre_id',mid).order('annee',{ascending:false})
  ]).then(function(rs){
    var deps=rs[0].data||[],rets=rs[1].data||[];
    var demandesDep=rs[2].error?[]:(rs[2].data||[]);
    var demandesRet=rs[3].error?[]:(rs[3].data||[]);
    var interets=rs[4].error?[]:(rs[4].data||[]);
    var totDep=deps.reduce(function(s,d){return s+(+d.montant);},0);
    var totRet=rets.reduce(function(s,r){return s+(+r.montant);},0);
    var solde=+(totDep-totRet).toFixed(2);
    var totInt=interets.reduce(function(s,f){return s+(+f.montant_interets);},0);
    var h='<div class="card" style="border:1.5px solid rgba(155,114,232,.35)">'+
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:16px"><div style="font-size:24px">💰</div>'+
      '<div><div style="font-weight:700;font-size:16px;color:#9b72e8">Vente Argent</div>'+
      '<div style="font-size:12px;color:var(--text3)">Fond commun · votre mise est reconduite chaque cycle automatiquement</div></div></div>'+
      '<div id="mb-va-caisse"></div><div style="font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px">👤 Ma part</div>'+
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:20px">'+
      '<div style="background:rgba(155,114,232,.08);border-radius:10px;padding:12px;text-align:center"><div style="font-size:10px;color:var(--text3);text-transform:uppercase">Dépôts</div><div style="font-size:17px;font-weight:700;color:#9b72e8;margin-top:3px">'+fmt(totDep)+' '+sym+'</div></div>'+
      '<div style="background:rgba(26,158,122,.08);border-radius:10px;padding:12px;text-align:center"><div style="font-size:10px;color:var(--text3);text-transform:uppercase">Intérêts gagnés</div><div style="font-size:17px;font-weight:700;color:var(--green);margin-top:3px">'+fmt(totInt)+' '+sym+'</div></div>'+
      '<div style="background:rgba(59,130,246,.08);border-radius:10px;padding:12px;text-align:center"><div style="font-size:10px;color:var(--text3);text-transform:uppercase">Solde net</div><div style="font-size:17px;font-weight:700;color:var(--blue);margin-top:3px">'+fmt(solde)+' '+sym+'</div></div>'+
      '</div>';
    if(interets.length){
      h+='<div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:18px">'+SEC('📈 Mes intérêts par cycle');
      interets.forEach(function(f){
        h+='<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid var(--border)">'+
          '<div><div style="font-size:13px;font-weight:600">Cycle '+f.annee+' <span style="font-weight:400;color:var(--text3);font-size:11px">'+f.cycle_start+' → '+f.cycle_end+'</span></div>'+
          '<div style="font-size:11px;color:var(--text3)">Déposé : '+fmt(f.montant_depose)+' '+sym+' · '+f.pct_points+'% des points · '+fdD(f.date_distribution)+'</div></div>'+
          '<div style="font-size:16px;font-weight:700;color:var(--green)">+ '+fmt(f.montant_interets)+' '+sym+'</div></div>';
      });
      h+='</div>';
    }
    if(demandesDep.length){
      h+='<div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:18px">'+SEC('📥 Mes demandes de dépôt');
      demandesDep.slice(0,5).forEach(function(d){
        var col=d.statut==='confirme'?'var(--green)':d.statut==='rejete'?'var(--red)':'#f59e0b';
        var lb=d.statut==='confirme'?'✅ Confirmé':d.statut==='rejete'?'❌ Rejeté':'⏳ En attente';
        h+='<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);font-size:12px">'+
          '<span><strong>'+fmt(d.montant)+' '+sym+'</strong> · '+d.mois+' · '+fdD(d.date_depot)+(d.note?' · <em>'+esc(d.note)+'</em>':'')+'</span>'+
          '<span style="color:'+col+';font-weight:600;font-size:11px">'+lb+'</span></div>';
      });
      h+='</div>';
    }
    h+='<div id="mb-va-vente"></div>';
    h+='<div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:20px">'+SEC('📤 Demander un dépôt')+
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">'+
      '<div>'+LBL('Montant *')+INP('mb-va-mt','number','','500','min="1" step="0.01"')+'</div>'+
      '<div>'+LBL('Mois *')+INP('mb-va-mois','month',moisDef,'','')+'</div>'+
      '<div>'+LBL('Date transaction *')+INP('mb-va-date','date',td(),'','')+'</div>'+
      '<div>'+LBL('Note')+INP('mb-va-note','text','','Mobile Money, virement…','')+'</div>'+
      '</div><div id="mb-va-msg" style="margin-bottom:6px"></div>'+
      '<button id="mb-va-btn" style="background:#9b72e8;color:#fff;border:none;border-radius:8px;padding:9px 18px;font-size:13px;font-weight:700;cursor:pointer;width:100%">📤 Envoyer la demande de dépôt</button></div>';
    if(demandesRet.length){
      h+='<div style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:18px">'+SEC('📤 Mes demandes de retrait');
      demandesRet.slice(0,5).forEach(function(d){
        var col=d.statut==='confirme'?'var(--green)':d.statut==='rejete'?'var(--red)':'#f59e0b';
        var lb=d.statut==='confirme'?'✅ Traité':d.statut==='rejete'?'❌ Rejeté':'⏳ En attente';
        h+='<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);font-size:12px">'+
          '<span><strong>'+fmt(d.montant)+' '+sym+'</strong> · '+fdD(d.date_retrait)+(d.note?' · <em>'+esc(d.note)+'</em>':'')+'</span>'+
          '<span style="color:'+col+';font-weight:600;font-size:11px">'+lb+'</span></div>';
      });
      h+='</div>';
    }
    h+='<div style="border-top:1px solid var(--border);padding-top:14px">'+SEC('📥 Demander un retrait');
    if(solde<=0){
      h+='<div style="font-size:12px;color:var(--text3);padding:10px;background:var(--bg3);border-radius:8px">Aucun solde disponible. Votre mise est reconduite automatiquement au prochain cycle tant que vous ne retirez pas.</div>';
    } else {
      h+='<div style="font-size:12px;color:var(--text2);margin-bottom:8px">Solde : <strong style="color:var(--blue)">'+fmt(solde)+' '+sym+'</strong> · Si vous ne retirez pas, votre mise est automatiquement reconduite au prochain cycle.</div>'+
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">'+
        '<div>'+LBL('Montant à retirer *')+INP('mb-va-ret-mt','number','',''+solde,'min="1" max="'+solde+'" step="0.01"')+'</div>'+
        '<div>'+LBL('Date souhaitée *')+INP('mb-va-ret-date','date',td(),'','')+'</div>'+
        '<div style="grid-column:1/-1">'+LBL('Motif')+INP('mb-va-ret-note','text','','Ex: besoin urgent, fin de cycle…','')+'</div>'+
        '</div><div id="mb-va-ret-msg" style="margin-bottom:6px"></div>'+
        '<button id="mb-va-ret-btn" style="background:var(--red);color:#fff;border:none;border-radius:8px;padding:9px 18px;font-size:13px;font-weight:700;cursor:pointer;width:100%">📤 Envoyer la demande de retrait</button>';
    }
    h+='</div></div>';
    zone.innerHTML=h;
    if(typeof vaZoneMembreExtra==="function")vaZoneMembreExtra(mid,aid,sym);
    var db=E('mb-va-btn');if(db)db.onclick=function(){soumettreVADepot(mid,aid);};
    var rb=E('mb-va-ret-btn');if(rb)rb.onclick=function(){soumettreVARetrait(mid,aid,solde);};
  }).catch(function(){
    zone.innerHTML='<div class="alert alert-warning" style="font-size:12px">Module Vente Argent non disponible.</div>';
  });
}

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

