function rMembres(){
  if(!CA)return;
  refreshCache().then(function(){
    return loadBureau();
  }).then(function(b){
    appliquerBureau(b);
    pSels();
    var ROLE_BADGES={
      president:'<span class="badge" style="background:rgba(91,141,239,.15);color:#5b8def;font-size:10px">🎖️ Président</span>',
      tresorier:'<span class="badge" style="background:rgba(62,207,142,.15);color:var(--green);font-size:10px">💰 Trésorier</span>',
      secretaire:'<span class="badge" style="background:rgba(155,114,232,.15);color:#9b72e8;font-size:10px">📋 Secrétaire</span>',
      commissaire:'<span class="badge" style="background:rgba(240,160,60,.15);color:var(--orange);font-size:10px">🔍 Commissaire aux comptes</span>',
      censeur:'<span class="badge" style="background:rgba(150,150,150,.15);color:var(--text2);font-size:10px">⚖️ Censeur</span>'
    };
    var h=MC.length?MC.map(function(m){
      var _telHtml=m.tel?'<span style="cursor:pointer;font-family:monospace" title="Cliquer pour révéler" data-revealed="0" onclick="toggleTel(this,\''+escJs(m.tel)+'\')">'+maskTel(m.tel)+'</span>':"--";
      var roleBadge=ROLE_BADGES[m.role_bureau]||(m.role_bureau_txt?'<span class="badge" style="background:rgba(26,158,122,.12);color:var(--accent-ink);font-size:10px">📌 '+esc(m.role_bureau_txt)+'</span>':'<span style="font-size:11px;color:var(--text3)">—</span>');
      return "<tr><td>"+mChip(m.id)+"</td><td>"+_telHtml+"</td><td>"+(m.email||"--")+"</td>"+
        '<td><span class="badge '+(m.statut==="actif"?"badge-green":"badge-gray")+'">'+(m.statut==="actif"?"Actif":"Inactif")+"</span></td>"+
        '<td>'+roleBadge+'</td>'+
        '<td style="font-weight:500">'+fmt(FC[m.id]||0)+' '+getSym()+'</td>'+
        '<td style="display:flex;gap:5px"><button class="btn btn-s btn-sm" onclick="editM(\''+m.id+'\')">Modifier</button><button class="btn btn-d btn-sm" onclick="delM(\''+m.id+'\')">Suppr.</button></td></tr>';
    }).join(''):'<tr><td colspan="7"><div class="empty">Aucun membre</div></td></tr>';
    sH("m-tbody",h);
  });
}
// ── Photo de profil membre ────────────────────────────────────────
function previewPhoto(input){
  if(!input.files||!input.files[0])return;
  var file=input.files[0];
  if(file.size>2*1024*1024){alert('La photo ne doit pas dépasser 2 Mo.');input.value='';return;}
  var reader=new FileReader();
  reader.onload=function(e){
    var prev=E('mm-photo-preview');
    if(prev){prev.innerHTML='<img src="'+e.target.result+'" style="width:100%;height:100%;object-fit:cover">';}
    var del=E('mm-photo-del');if(del)del.style.display='inline';
  };
  reader.readAsDataURL(file);
}

function supprimerPhoto(){ resetPhotoForm(); }

async function uploadPhoto(membreId){
  var input=E('mm-photo-input');
  if(!input||!input.files||!input.files[0])return window._mmPhotoUrl||null;
  var file=input.files[0];
  var ext=file.name.split('.').pop().toLowerCase();
  var path='membres/'+membreId+'.'+ext;
  // Supprimer l'ancienne photo si elle existe
  await sb.storage.from('membres-photos').remove([path]);
  var r=await sb.storage.from('membres-photos').upload(path,file,{upsert:true,contentType:file.type});
  if(r.error){console.error('Upload photo erreur:',r.error.message);return null;}
  var urlData=sb.storage.from('membres-photos').getPublicUrl(path);
  return urlData.data.publicUrl+'?t='+Date.now();
}

function resetPhotoForm(){
  var prev=E('mm-photo-preview');if(prev)prev.innerHTML='👤';
  var inp=E('mm-photo-input');if(inp)inp.value='';
  var del=E('mm-photo-del');if(del)del.style.display='none';
  window._mmPhotoUrl=null;
}

function setPhotoPreview(url){
  var prev=E('mm-photo-preview');
  if(prev&&url){
    prev.innerHTML='<img src="'+url+'" style="width:100%;height:100%;object-fit:cover">';
    var del=E('mm-photo-del');if(del)del.style.display='inline';
    window._mmPhotoUrl=url;
  } else {
    if(prev)prev.innerHTML='👤';
    window._mmPhotoUrl=null;
  }
}

function openMM(){
  E("mm-titre").textContent="Nouveau membre";
  E("mm-id").value="";
  ["mm-prenom","mm-nom","mm-tel","mm-email","mm-note"].forEach(function(id){E(id).value="";});
  E("mm-date").value=td();
  E("mm-statut").value="actif";
  resetPhotoForm();
  openMO("modal-m");
}
function editM(id){
  var m=MC.find(function(x){return x.id===id;});if(!m)return;
  E("mm-titre").textContent="Modifier";E("mm-id").value=id;
  E("mm-prenom").value=m.prenom||"";E("mm-nom").value=m.nom||"";E("mm-tel").value=m.tel||"";
  E("mm-email").value=m.email||"";E("mm-date").value=m.date_adhesion||"";E("mm-statut").value=m.statut||"actif";E("mm-note").value=m.note||"";
  // Afficher la photo existante
  resetPhotoForm();
  if(m.photo_url)setPhotoPreview(m.photo_url);
  openMO("modal-m");
}
function saveMembre(){
  if(!isAdmin()){console.warn("[Nkap] Accès refusé: saveMembre");return;}
  var prenom=gV("mm-prenom"),nom=gV("mm-nom");
  if(!prenom||!nom){alert("Prenom et nom requis.");return;}
  var id=E("mm-id").value;
  var email=gV("mm-email").toLowerCase().replace(/\s+/g,"");
  if(email&&!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)){alert("L'email « "+email+" » n'est pas valide (exemple : prenom.nom@gmail.com).");return;}
  var data={prenom:prenom,nom:nom,tel:gV("mm-tel")||null,email:email||null,date_adhesion:E("mm-date").value||null,statut:E("mm-statut").value,note:gV("mm-note")||null};
  var btn=document.querySelector('#modal-m .btn-primary');
  if(btn){btn.disabled=true;btn.textContent='Enregistrement...';}

  function finalize(membreId){
    uploadPhoto(membreId).then(function(photoUrl){
      var updateData=Object.assign({},data);
      if(photoUrl)updateData.photo_url=photoUrl;
      else if(window._mmPhotoUrl===null&&id)updateData.photo_url=null; // suppression photo
      var p2=sb.from("membres").update(updateData).eq("id",membreId);
      p2.then(function(){
        if(btn){btn.disabled=false;btn.textContent='Enregistrer';}
        closeMO("modal-m");
        resetPhotoForm();
        refreshCache(true).then(function(){
          rMembres();
          // Réunions à venir chez ce membre : rafraîchir le lieu (nom/adresse modifiés)
          var lh=lieuHote(membreId);
          if(lh)sb.from("reunions").update({lieu:lh}).eq("association_id",CA.id).eq("hote_membre_id",membreId).gte("date_reunion",td()).then(function(){});
        });
      });
    });
  }

  if(id){
    finalize(id);
  } else {
    sb.from("membres").insert(Object.assign({},data,{association_id:CA.id})).select().single().then(function(r){
      if(r.error){
        if(btn){btn.disabled=false;btn.textContent='Enregistrer';}
        toastErr('Erreur: '+r.error.message);return;
      }
      var newId=r.data.id;
      var _emailBienvenue=gV("mm-email")||null;
      var _prenomBienvenue=gV("mm-prenom")||'';
      sb.from("fonds_adhesion").insert({association_id:CA.id,membre_id:newId,solde:0}).then(function(){
        // Email de bienvenue
        if(_emailBienvenue){
          envoyerEmail(_emailBienvenue,'👋 Bienvenue dans '+esc(CA.nom)+' — Nkap.','bienvenue',
            {assoc:CA.nom,prenom:_prenomBienvenue});
        }
        finalize(newId);
      });
    });
  }
}
function delM(id){if(!confirm("Supprimer ce membre?"))return;sb.from("membres").delete().eq("id",id).then(function(){refreshCache(true).then(rMembres);}).catch(sbErr("delete"));}
function rCots(){
  if(!CA)return;
  var fm=(E("cot-fm")||{}).value||"",fs=(E("cot-fs")||{}).value||"";
  var q=sb.from("cotisations").select("*").eq("association_id",CA.id).limit(500).order("mois",{ascending:false});
  if(fm)q=q.eq("membre_id",fm);if(fs)q=q.eq("statut",fs);
  q.then(function(r){
    var data=r.data||[];
    var tot=data.filter(function(c){return c.statut==="paye";}).reduce(function(s,c){return s+(+c.montant);},0);
    var te=E("cot-total");if(te)te.textContent="Total percu: "+fmt(tot)+' '+getSym();
    var h=data.length?data.map(function(c){
      return "<tr><td>"+mChip(c.membre_id)+"</td><td>"+(c.mois||"--")+"</td><td>"+fmt(c.montant)+' '+getSym()+'</td>'+
        "<td>"+fdD(c.date_paiement)+"</td>"+
        '<td><span class="badge '+(c.statut==="paye"?"badge-green":"badge-red")+'">'+(c.statut==="paye"?"Paye":"Impaye")+"</span></td>"+
        '<td><button class="btn btn-d btn-sm" onclick="delCot(\''+c.id+'\')">Suppr.</button></td></tr>';
    }).join(''):'<tr><td colspan="6"><div class="empty">Aucune cotisation</div></td></tr>';
    sH("cot-tbody",h);
  });
}
function addCot(){
  if(!CA||!isAdmin())return;
  var btn=document.querySelector('#page-cotisations-nouvelle .btn-primary')||document.querySelector('[onclick="addCot()"]')||document.querySelector('[onclick="addCotisation()"]');
  if(btn){if(btn.disabled)return;btn.disabled=true;btn.textContent='Enregistrement...';}
  var d={association_id:CA.id,membre_id:gV("cot-m"),mois:E("cot-mo").value,montant:+E("cot-mt").value,date_paiement:E("cot-dt").value||null,statut:E("cot-st").value,note:gV("cot-note")||null};
  if(!d.membre_id||!d.mois||!d.montant){
    alert("Membre, mois et montant requis.");
    if(btn){btn.disabled=false;btn.textContent='Enregistrer';}
    return;
  }
  sb.from("cotisations").insert(d).then(function(){
    if(btn){btn.disabled=false;btn.textContent='Enregistrer';}
    // Réinitialiser le formulaire
    if(E("cot-m"))E("cot-m").value="";
    if(E("cot-mt"))E("cot-mt").value="";
    if(E("cot-note"))E("cot-note").value="";
    rCots();
    (function(){var _p=E("page-cotisations");if(_p){var _t=_p.querySelectorAll(".tab");if(_t.length)_t[0].click();}})();
  }).catch(function(err){
    if(btn){btn.disabled=false;btn.textContent='Enregistrer';}
    alert("Erreur: "+(err&&err.message?err.message:err));
  });
}
function delCot(id){if(!confirm("Supprimer?"))return;sb.from("cotisations").delete().eq("id",id).then(rCots);}
