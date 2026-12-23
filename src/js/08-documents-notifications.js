// ================================================================
// MODULE DOCUMENTS
// ================================================================
function rDocuments(){
  var el=E("docs-content");if(!el)return;
  el.innerHTML='<div class="empty">Chargement…</div>';
  if(!CA)return;
  sb.from("documents").select("*").eq("association_id",CA.id).order("created_at",{ascending:false})
  .then(function(r){
    var docs=r.data||[];
    var h=
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;flex-wrap:wrap;gap:12px">'+
      '<div>'+
      '<div style="font-size:22px;font-weight:700;color:var(--text)">📁 Documents</div>'+
      '<div style="font-size:13px;color:var(--text2);margin-top:2px">Réglements, statuts, PV archivés et tout document de l\'association</div>'+
      '</div>'+
      '<button onclick="ouvrirUploadDoc()" class="btn btn-primary">+ Ajouter un document</button>'+
      '</div>'+
      '<div id="docs-msg" class="hidden" style="margin-bottom:14px"></div>';

    // Catégories
    var cats=["reglements","statuts","pv","contrats","autres"];
    var catLabels={"reglements":"📋 Règlements","statuts":"⚖️ Statuts","pv":"📄 PV de réunion","contrats":"📝 Contrats","autres":"📎 Autres"};
    var parCat={};
    cats.forEach(function(k){parCat[k]=[];});
    docs.forEach(function(d){parCat[d.categorie]?parCat[d.categorie].push(d):parCat["autres"].push(d);});

    if(!docs.length){
      h+='<div class="card" style="text-align:center;padding:48px 24px">'+
        '<div style="font-size:48px;margin-bottom:16px">📁</div>'+
        '<div style="font-size:16px;font-weight:600;color:var(--text);margin-bottom:8px">Aucun document</div>'+
        '<p style="color:var(--text2);font-size:13px;margin-bottom:20px">Déposez vos règlements, statuts, PV et autres documents importants.</p>'+
        '<button onclick="ouvrirUploadDoc()" class="btn btn-primary">+ Ajouter le premier document</button>'+
        '</div>';
    } else {
      cats.forEach(function(cat){
        var list=parCat[cat];if(!list.length)return;
        h+='<div style="margin-bottom:24px">'+
          '<div style="font-size:13px;font-weight:700;color:var(--accent-ink);text-transform:uppercase;letter-spacing:.5px;margin-bottom:10px">'+catLabels[cat]+'</div>'+
          '<div style="display:flex;flex-direction:column;gap:8px">';
        list.forEach(function(d){
          var ext=(d.nom_fichier||"").split(".").pop().toUpperCase();
          var extColors={"PDF":"rgba(244,100,95,.15)","DOC":"rgba(91,141,239,.15)","DOCX":"rgba(91,141,239,.15)","XLS":"rgba(62,207,142,.15)","XLSX":"rgba(62,207,142,.15)","PNG":"rgba(245,200,66,.15)","JPG":"rgba(245,200,66,.15)"};
          var bg=extColors[ext]||"rgba(245,200,66,.08)";
          var date=new Date(d.created_at).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"});
          h+='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:14px 16px;display:flex;align-items:center;gap:14px;flex-wrap:wrap">'+
            '<div style="width:44px;height:44px;border-radius:10px;background:'+bg+';display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:var(--accent-ink);flex-shrink:0">'+ext+'</div>'+
            '<div style="flex:1;min-width:0">'+
            '<div style="font-size:14px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(d.titre)+'</div>'+
            '<div style="font-size:12px;color:var(--text3);margin-top:2px">'+(d.description||"")+(d.description?" · ":"")+date+(d.taille?" · "+Math.round(d.taille/1024)+" Ko":"")+'</div>'+
            '</div>'+
            '<div style="display:flex;gap:6px;flex-shrink:0">'+
            (d.url?'<a href="'+d.url+'" target="_blank" style="background:var(--accent);color:#1a1400;border:none;border-radius:7px;padding:6px 14px;font-size:12px;font-weight:700;cursor:pointer;text-decoration:none;display:flex;align-items:center;gap:4px">⬇ Télécharger</a>':'')+ 
            '<button class="btn-suppr-doc" data-docid="'+d.id+'" style="background:none;border:1px solid rgba(244,100,95,.3);color:var(--red);border-radius:7px;padding:6px 10px;font-size:12px;cursor:pointer">🗑</button>'+
            '</div></div>';
        });
        h+='</div></div>';
      });
    }
    el.innerHTML=h;
    // Event delegation pour boutons supprimer
    el.addEventListener("click",function(e){
      var btn=e.target.closest(".btn-suppr-doc");
      if(btn)supprimerDoc(btn.dataset.docid);
    });
  });
}

function ouvrirUploadDoc(){
  var old=E("doc-upload-modal");if(old)old.remove();
  var m=document.createElement("div");
  m.id="doc-upload-modal";
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px";
  m.innerHTML=
    '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:16px;padding:28px;max-width:480px;width:100%">'+
    '<div style="font-size:17px;font-weight:700;color:var(--text);margin-bottom:20px">📁 Ajouter un document</div>'+
    '<div id="doc-upload-msg" class="hidden" style="margin-bottom:12px"></div>'+
    '<div style="display:flex;flex-direction:column;gap:12px">'+
    '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Titre du document <span style="color:var(--red)">*</span></label>'+
    '<input id="doc-titre" type="text" placeholder="Ex: Règlement intérieur 2025" style="width:100%"></div>'+
    '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Catégorie</label>'+
    '<select id="doc-cat" style="width:100%">'+
    '<option value="reglements">📋 Règlement intérieur</option>'+
    '<option value="statuts">⚖️ Statuts de l\'association</option>'+
    '<option value="pv">📄 PV de réunion</option>'+
    '<option value="contrats">📝 Contrats</option>'+
    '<option value="autres">📎 Autres documents</option>'+
    '</select></div>'+
    '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Description (optionnel)</label>'+
    '<input id="doc-desc" type="text" placeholder="Ex: Approuvé en AG du 15/05/2025" style="width:100%"></div>'+
    '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Lien du document (URL) <span style="color:var(--red)">*</span></label>'+
    '<input id="doc-url" type="url" placeholder="https://drive.google.com/..." style="width:100%">'+
    '<div style="font-size:11px;color:var(--text3);margin-top:4px">Déposez votre fichier sur Google Drive, Dropbox ou tout autre service et collez le lien ici.</div>'+
    '</div>'+
    '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Nom du fichier</label>'+
    '<input id="doc-filename" type="text" placeholder="reglement_2025.pdf" style="width:100%"></div>'+
    '</div>'+
    '<div style="display:flex;gap:10px;margin-top:20px">'+
    '<button id="doc-submit-btn" onclick="soumettreDoc()" style="flex:1;background:var(--accent);color:#1a1400;border:none;border-radius:8px;padding:11px;font-size:14px;font-weight:700;cursor:pointer">✓ Enregistrer</button>'+
    '<button onclick="document.getElementById(\'doc-upload-modal\').remove()" style="background:none;border:1px solid var(--border);color:var(--text2);border-radius:8px;padding:11px 16px;font-size:13px;cursor:pointer">Annuler</button>'+
    '</div></div>';
  document.body.appendChild(m);
  m.addEventListener("click",function(e){if(e.target===m)m.remove();});
}

function soumettreDoc(){
  var titre=(E("doc-titre")||{}).value.trim();
  var cat=(E("doc-cat")||{}).value||"autres";
  var desc=(E("doc-desc")||{}).value.trim();
  var url=(E("doc-url")||{}).value.trim();
  var filename=(E("doc-filename")||{}).value.trim();
  var msgEl=E("doc-upload-msg");
  function showErr(t){if(msgEl){msgEl.className="al al-e";msgEl.textContent=t;msgEl.classList.remove("hidden");}}

  if(!titre){showErr("Le titre est requis");return;}
  if(!url){showErr("Le lien du document est requis");return;}

  var btn=E("doc-submit-btn");
  if(btn){btn.disabled=true;btn.textContent="Enregistrement…";}

  sb.from("documents").insert({
    association_id:CA.id,
    titre:titre,
    categorie:cat,
    description:desc||null,
    url:url,
    nom_fichier:filename||null,
    created_at:new Date().toISOString()
  }).then(function(r){
    if(btn){btn.disabled=false;btn.textContent="✓ Enregistrer";}
    if(r.error){showErr("Erreur : "+r.error.message);return;}
    var m=E("doc-upload-modal");if(m)m.remove();
    // Toast
    var toast=document.createElement("div");
    toast.style.cssText="position:fixed;top:24px;left:50%;transform:translateX(-50%);background:var(--green);color:#0a0a0a;padding:12px 24px;border-radius:10px;font-size:14px;font-weight:700;z-index:9999";
    toast.textContent="✓ Document ajouté avec succès";
    document.body.appendChild(toast);
    setTimeout(function(){toast.remove();},3000);
    rDocuments();
  });
}

function supprimerDoc(id){
  if(!confirm("Supprimer ce document ?"))return;
  sb.from("documents").delete().eq("id",id).eq("association_id",CA.id).then(function(){
    rDocuments();
  }).catch(sbErr("delete"));
}

// ================================================================
// NOTIFICATIONS WHATSAPP
// ================================================================
function envoyerWhatsApp(telephone, templateName, params, assocNom){
  if(!telephone)return;
  var supabaseUrl=typeof SB_URL!=='undefined'?SB_URL:'';
  var key=typeof SB_KEY!=="undefined"?SB_KEY:"";
  if(!supabaseUrl)return;
  fetch(supabaseUrl+'/functions/v1/send-whatsapp',{
    method:'POST',
    headers:{'Content-Type':'application/json','Authorization':'Bearer '+key,'apikey':key},
    body:JSON.stringify({telephone:telephone,template:templateName,params:[assocNom||'Nkap.'].concat(params||[]),langue:'fr_BE'})
  }).then(function(){}).catch(function(){});
}

// ================================================================
// NOTIFICATIONS EMAIL (Resend)
// ================================================================
function envoyerEmail(email, subject, template, data){
  if(!email)return;
  // Pas de Netlify functions en local → skip silencieux
  var h=location.hostname;
  if(h==='127.0.0.1'||h==='localhost'||h.endsWith('.local')){
    console.log('[EMAIL] Skip (local) →',template,'→',email);return;
  }
  sb.auth.getSession().then(function(s){
    var token=s&&s.data&&s.data.session&&s.data.session.access_token;
    if(!token){console.warn('[EMAIL] Pas de session active, envoi annulé →',template);return;}
    fetch('/.netlify/functions/send-email',{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
      body:JSON.stringify({to:email,subject:subject,template:template,data:data||{}})
    }).then(function(r){
      if(!r.ok){console.warn('[EMAIL] Fonction indisponible ('+r.status+') →',template);return;}
      r.json().then(function(d){
        if(d.success){console.log('[EMAIL] ✅ Envoyé à',email);}
        else{console.warn('[EMAIL] ❌',JSON.stringify(d));}
      }).catch(function(){console.warn('[EMAIL] Réponse non-JSON');});
    }).catch(function(e){console.error('[EMAIL] Erreur:',e.message);});
  });
}

function notifierEmailPaiement(membreId, type, montant, sym, pushCouvert){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.email)return;
  var dateStr=new Date().toLocaleDateString('fr-FR');
  envoyerEmail(mb.email,'✅ Paiement validé — '+CA.nom,'paiement_valide',
    {assoc:CA.nom,membre:mb.prenom+' '+mb.nom,montant:montant+' '+sym,type:type,date:dateStr,push_couvert:!!pushCouvert});
}

function notifierEmailRappelCotisation(membreId, mois, montant, sym){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.email)return;
  envoyerEmail(mb.email,'💳 Rappel cotisation — '+CA.nom,'rappel_cotisation',
    {assoc:CA.nom,membre:mb.prenom+' '+mb.nom,montant:montant+' '+sym,mois:mois});
}

function notifierEmailReunion(titre, date, heure, lieu){
  if(!CA||!MC.length)return;
  MC.forEach(function(mb){
    if(mb.email)
      envoyerEmail(mb.email,'📅 Réunion — '+esc(CA.nom)+' — '+date,'rappel_reunion',
        {assoc:CA.nom,date:date,heure:heure||'',lieu:lieu||''});
  });
}

function notifierEmailTontine(membreId, mois, gain, sym){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.email)return;
  envoyerEmail(mb.email,'🎰 Votre tour de tontine — '+CA.nom,'tour_tontine',
    {assoc:CA.nom,membre:mb.prenom+' '+mb.nom,mois:mois,gain:gain+' '+sym});
}

function notifierEmailSanction(membreId, typeSanction, montant, motif, sym){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.email)return;
  var dateStr=new Date().toLocaleDateString('fr-FR');
  envoyerEmail(mb.email,'⚠️ '+typeSanction+' enregistré(e) — '+CA.nom,'sanction',
    {assoc:CA.nom,membre:mb.prenom+' '+mb.nom,type_sanction:typeSanction,
     montant:montant+' '+sym,motif:motif||'',date:dateStr});
}

function notifierEmailGainVerse(membreId, montant, sym){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.email)return;
  var dateStr=new Date().toLocaleDateString('fr-FR');
  envoyerEmail(mb.email,'💰 Gain tontine versé — '+CA.nom,'gain_verse',
    {assoc:CA.nom,membre:mb.prenom+' '+mb.nom,montant:montant+' '+sym,date:dateStr,push_couvert:true});
}

function notifierEmailEchangeRecu(membreAccepteurId, nomDemandeur, moisDem, moisAcc, raison){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreAccepteurId;});
  if(!mb||!mb.email)return;
  envoyerEmail(mb.email,'🔀 Demande d\'échange de tour — '+CA.nom,'echange_recu',
    {assoc:CA.nom,demandeur:nomDemandeur,mois_demandeur:moisDem,
     mois_accepteur:moisAcc,raison:raison||''});
}

// Changement de tour fait par le bureau : chaque membre reçoit son ancien et son nouveau mois
// (e-mail sauté par send-email si le membre a les notifications push : la base envoie la notification)
function notifierEmailTourChange(membreId, ancienMois, nouveauMois, raison, nomTontine){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.email)return;
  envoyerEmail(mb.email,'🔀 Votre tour de tontine a changé — '+CA.nom,'tour_change',
    {assoc:CA.nom,membre:mb.prenom+' '+mb.nom,ancien_mois:ancienMois,nouveau_mois:nouveauMois,raison:raison||'',tontine:nomTontine||''});
}

function notifierEmailEchangeAccepte(membreDemandeurId, nomAccepteur, nouveauMois){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreDemandeurId;});
  if(!mb||!mb.email)return;
  envoyerEmail(mb.email,'✅ Échange de tour accepté — '+CA.nom,'echange_accepte',
    {assoc:CA.nom,accepteur:nomAccepteur,nouveau_mois:nouveauMois});
}

// ── Notifications Vente Argent ─────────────────────────────────
function notifierEmailVADepotConfirme(membreId, montant, mois, sym){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.email)return;
  var dateStr=new Date().toLocaleDateString('fr-FR');
  envoyerEmail(mb.email,'💰 Dépôt Vente Argent confirmé — '+CA.nom,'paiement_valide',
    {assoc:CA.nom,membre:mb.prenom+' '+mb.nom,
     montant:montant+' '+sym,
     type:'Dépôt Vente Argent — mois '+mois,
     date:dateStr});
}

function notifierEmailVARetraitConfirme(membreId, montant, sym){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.email)return;
  var dateStr=new Date().toLocaleDateString('fr-FR');
  envoyerEmail(mb.email,'📤 Retrait Vente Argent effectué — '+CA.nom,'paiement_valide',
    {assoc:CA.nom,membre:mb.prenom+' '+mb.nom,
     montant:montant+' '+sym,
     type:'Retrait Vente Argent',
     date:dateStr});
}

function notifierEmailVAInterets(membreId, montant, sym, cycleStart, cycleEnd){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.email)return;
  var dateStr=new Date().toLocaleDateString('fr-FR');
  envoyerEmail(mb.email,'📈 Intérêts Vente Argent distribués — '+CA.nom,'gain_verse',
    {assoc:CA.nom,membre:mb.prenom+' '+mb.nom,
     montant:montant+' '+sym+' (cycle '+cycleStart+' → '+cycleEnd+')',
     date:dateStr});
}

function notifierEmailDemandeVADepot(membreId, montant, mois, sym){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.email)return;
  envoyerEmail(mb.email,'⏳ Demande de dépôt VA reçue — '+CA.nom,'paiement_valide',
    {assoc:CA.nom,membre:mb.prenom+' '+mb.nom,
     montant:montant+' '+sym,
     type:'Demande dépôt Vente Argent — mois '+mois+' en attente de validation',
     date:new Date().toLocaleDateString('fr-FR')});
}

function notifierEmailDemandeVARetrait(membreId, montant, sym){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.email)return;
  envoyerEmail(mb.email,'⏳ Demande de retrait VA reçue — '+CA.nom,'paiement_valide',
    {assoc:CA.nom,membre:mb.prenom+' '+mb.nom,
     montant:montant+' '+sym,
     type:'Demande de retrait Vente Argent en attente de validation',
     date:new Date().toLocaleDateString('fr-FR')});
}

// ── Notifications WhatsApp Vente Argent ────────────────────────
function notifierWAVADepot(membreId, montant, mois, sym){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.tel)return;
  envoyerWhatsApp(mb.tel,'paiement_valide',
    [montant+' '+sym, 'Dépôt Vente Argent mois '+mois], CA.nom);
}

function notifierWAVARetrait(membreId, montant, sym){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.tel)return;
  envoyerWhatsApp(mb.tel,'paiement_valide',
    [montant+' '+sym, 'Retrait Vente Argent'], CA.nom);
}

function notifierWAVAInterets(membreId, montant, sym, cycleStart, cycleEnd){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.tel)return;
  envoyerWhatsApp(mb.tel,'gain_verse',
    [montant+' '+sym, 'Intérêts Vente Argent cycle '+cycleStart+' → '+cycleEnd], CA.nom);
}

function notifierEmailRappelJ1(titre, date, heure, lieu){
  if(!CA||!MC.length)return;
  MC.forEach(function(mb){
    if(mb.email)
      envoyerEmail(mb.email,'⏰ Rappel — Réunion DEMAIN — '+CA.nom,'rappel_reunion_j1',
        {assoc:CA.nom,date:date,heure:heure||'',lieu:lieu||''});
  });
}

// Notifier validation paiement via WhatsApp
function notifierWAPaiement(membreId, type, montant, sym){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.tel)return;
  var types={
    cotisation:'cotisation',retard:'retard',amende:'amende',
    tontine_cotisation:'cotisation tontine',remboursement:'remboursement',pret_tontine:'remboursement de prêt tontine',va_remboursement:'remboursement Vente Argent'
  };
  envoyerWhatsApp(mb.tel,'paiement_valide',
    [montant+' '+sym, types[type]||type],
    CA.nom
  );
}

// Notifier rappel cotisation
function notifierWARappelCotisation(membreId, mois, montant, sym){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.tel)return;
  envoyerWhatsApp(mb.tel,'rappel_cotisation',[montant+' '+sym, mois],CA.nom);
}

// Notifier réunion à tous les membres
function notifierWAReunion(titre, date, lieu){
  if(!CA||!MC.length)return;
  MC.forEach(function(mb){
    if(mb.telephone)
      envoyerWhatsApp(mb.tel,'rappel_reunion',[date,lieu||''],CA.nom);
  });
}

// Notifier tour tontine
function notifierWATontine(membreId, mois, gain, sym){
  if(!CA)return;
  var mb=MC.find(function(x){return x.id===membreId;});
  if(!mb||!mb.tel)return;
  envoyerWhatsApp(mb.tel,'tour_tontine',[mois, gain+' '+sym],CA.nom);
}

