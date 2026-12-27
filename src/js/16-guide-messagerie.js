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
    '.chat-rep{background:none;border:none;color:var(--accent-ink);cursor:pointer;font-size:11px;padding:0;font-weight:600}'+
    '.chat-msg{cursor:pointer}.chat-msg.flash{outline:2px solid var(--accent);outline-offset:2px}'+
    '.chat-cite{border-left:3px solid var(--accent);background:rgba(0,0,0,.04);border-radius:6px;padding:4px 8px;margin:2px 0 5px;font-size:12px;color:var(--text2);overflow:hidden;cursor:pointer}'+
    '.chat-cite b{display:block;font-size:11px;color:var(--accent-ink)}'+
    '.chat-cite span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
    '.chat-cible{display:none;align-items:center;gap:8px;padding:8px 12px;border-top:1px solid var(--border);background:var(--bg3);font-size:12px;color:var(--text2)}'+
    '.chat-cible .chat-cite{flex:1;margin:0;background:var(--card);cursor:default}'+
    '.chat-cible button{background:none;border:none;font-size:18px;line-height:1;color:var(--text3);cursor:pointer;padding:0 4px}'+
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
  // Ouverte ailleurs avant (page admin ↔ espace membre) : on vide l'ancienne, sinon
  // deux #chat-list / #chat-input existent et c'est la copie cachée qui reçoit tout.
  if(_chat.box&&_chat.box!==box)_chat.box.innerHTML='';
  _chat.aid=aid;_chat.box=box;_chat.msgs=[];_chat.mod=false;_chat.rep=null;
  box.innerHTML='<div class="chat-wrap"><div class="chat-list" id="chat-list"><div class="chat-day">Chargement…</div></div>'+
    '<div class="chat-cible" id="chat-cible"></div>'+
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
    var cite='';
    if(m.reponse_a){
      var o=_chat.msgs.find(function(x){return x.id===m.reponse_a;});
      cite=o?'<div class="chat-cite" onclick="event.stopPropagation();chatAllerA(\''+o.id+'\')"><b>'+esc(_chatNom(o))+'</b><span>'+esc(o.contenu)+'</span></div>'
            :'<div class="chat-cite"><span><i>Message effacé ou plus ancien</i></span></div>';
    }
    h+='<div class="chat-msg'+(moi?' moi':'')+'" id="chat-m-'+m.id+'" onclick="chatRepondre(\''+m.id+'\',event)">'+
      (moi?'':'<div class="chat-aut">'+esc(m.auteur_nom||'Membre')+(m.auteur_role&&m.auteur_role!=='membre'?'<span class="chat-role">· '+esc(m.auteur_role)+'</span>':'')+'</div>')+
      cite+
      '<div class="chat-txt">'+esc(m.contenu)+'</div>'+
      '<div class="chat-meta">'+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})+
      '<button type="button" class="chat-rep" onclick="event.stopPropagation();chatRepondre(\''+m.id+'\')">Répondre</button>'+
      (moi||_chat.mod?'<button type="button" class="chat-del" onclick="event.stopPropagation();chatEffacer(\''+m.id+'\')">Effacer</button>':'')+'</div></div>';
  });
  l.innerHTML=h;
  if(scroll||enBas)l.scrollTop=l.scrollHeight;
}
function _chatNom(m){return (CU&&m.auth_user_id===CU.id)?'Vous':(m.auteur_nom||'Membre');}
// Répondre à un message : bandeau au-dessus de la saisie (croix pour annuler)
function chatRepondre(id,ev){
  // Un toucher sert aussi à sélectionner du texte : on ne réagit pas à une sélection
  if(ev&&window.getSelection&&String(window.getSelection()).length)return;
  var m=_chat.msgs.find(function(x){return x.id===id;});if(!m)return;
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
function chatEnvoyer(ev){
  if(ev)ev.preventDefault();
  var t=E('chat-input');if(!t||!_chat.aid)return;
  var txt=(t.value||'').trim();if(!txt)return;
  t.disabled=true;
  var ligne={association_id:_chat.aid,contenu:txt};
  if(_chat.rep)ligne.reponse_a=_chat.rep;
  sb.from('messages').insert(ligne).select().single().then(function(r){
    t.disabled=false;
    if(r.error){toastErr('Message non envoyé : '+r.error.message);return;}
    t.value='';t.focus();chatAnnulerReponse();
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

