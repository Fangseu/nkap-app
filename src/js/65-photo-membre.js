// ================================================================
// PHOTO DE PROFIL CHANGÉE PAR LE MEMBRE (22/12/2026)
// Le membre touche son avatar (carte profil de l'espace membre) : choisir / retirer sa photo.
// L'image est recadrée en carré et réduite (512 px, JPEG) dans le navigateur, déposée dans
// membres-photos/membres/<id fiche>.jpg puis enregistrée par la fonction changer_ma_photo.
// La base n'autorise que la fiche du compte connecté (sql/2026-12-22_photo_membre.sql).
// ================================================================
function _mbInitiales(m){return ((m&&m.prenom||"").slice(0,1)+((m&&m.nom)||"").slice(0,1)).toUpperCase()||"?";}
function _mbPhotoOk(u){return /^https:\/\//i.test(String(u||""));}

// Avatar de la carte profil (appelé par renderMembrePortal)
function mbAvatarProfilHTML(m){
  var photo=_mbPhotoOk(m&&m.photo_url)?'<img src="'+esc(m.photo_url)+'" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%" onerror="this.remove()">':"";
  return '<div id="mb-prof-avatar" onclick="mbPhotoMenu()" title="Changer ma photo" style="position:relative;cursor:pointer;width:54px;height:54px;font-size:17px;background:var(--accent);color:var(--on-accent);display:flex;align-items:center;justify-content:center;border-radius:50%;font-weight:700;flex-shrink:0">'+
    (photo||esc(_mbInitiales(m)))+
    '<span style="position:absolute;right:-3px;bottom:-3px;width:22px;height:22px;border-radius:50%;background:var(--card);border:1px solid var(--border);display:flex;align-items:center;justify-content:center;font-size:11px;box-shadow:var(--shadow)">📷</span>'+
  '</div>';
}

// Photo aussi dans le rond de l'en-tête (en image de fond : le bonnet des fêtes reste en place)
function _mbPhotoEntete(){
  var el=E("mb-avatar"),m=window._mbM;if(!el)return;
  if(m&&_mbPhotoOk(m.photo_url)){
    el.style.backgroundImage='url("'+String(m.photo_url).replace(/["\\]/g,"")+'")';
    el.style.backgroundSize="cover";el.style.backgroundPosition="center";el.style.color="transparent";
  }else{
    el.style.backgroundImage="";el.style.color="";
  }
}

function mbPhotoMenu(){
  var m=window._mbM;if(!m)return;
  if(window._DEMO_MODE){toast("Mode démo : la photo n'est pas enregistrée");return;}
  var ancien=E("mb-photo-menu");if(ancien)ancien.remove();
  var a=_mbPhotoOk(m.photo_url);
  var ov=document.createElement("div");ov.id="mb-photo-menu";
  ov.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px";
  ov.innerHTML='<div style="background:var(--card);border-radius:16px;padding:22px;max-width:340px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.25);text-align:center">'+
    '<div id="mb-photo-apercu" style="width:96px;height:96px;margin:0 auto 12px;border-radius:50%;overflow:hidden;background:var(--accent);color:var(--on-accent);display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:700">'+
      (a?'<img src="'+esc(m.photo_url)+'" alt="" style="width:100%;height:100%;object-fit:cover">':esc(_mbInitiales(m)))+'</div>'+
    '<div style="font-weight:700;font-size:16px;margin-bottom:4px">Ma photo de profil</div>'+
    '<div style="font-size:12px;color:var(--text3);margin-bottom:16px">Visible par les membres et le bureau de votre association.</div>'+
    '<input type="file" id="mb-photo-input" accept="image/*" style="display:none">'+
    '<button id="mb-photo-choisir" class="btn btn-primary" style="width:100%;margin-bottom:8px">📷 '+(a?"Changer ma photo":"Ajouter une photo")+'</button>'+
    (a?'<button id="mb-photo-retirer" class="btn btn-secondary" style="width:100%;margin-bottom:8px">🗑 Retirer ma photo</button>':'')+
    '<button id="mb-photo-annuler" class="btn btn-secondary" style="width:100%">Annuler</button>'+
    '<div id="mb-photo-msg" style="font-size:12px;color:var(--text2);margin-top:10px;min-height:16px"></div>'+
  '</div>';
  document.body.appendChild(ov);
  var fermer=function(){ov.remove();};
  ov.addEventListener("click",function(e){if(e.target===ov)fermer();});
  E("mb-photo-annuler").onclick=fermer;
  E("mb-photo-choisir").onclick=function(){E("mb-photo-input").click();};
  E("mb-photo-input").onchange=function(){var f=this.files&&this.files[0];if(f)_mbPhotoEnvoyer(f,fermer);};
  var r=E("mb-photo-retirer");if(r)r.onclick=function(){_mbPhotoRetirer(fermer);};
}

function _mbPhotoBoutons(on){
  ["mb-photo-choisir","mb-photo-retirer","mb-photo-annuler"].forEach(function(id){var b=E(id);if(b)b.disabled=!on;});
}
function _mbPhotoMsg(t,err){var el=E("mb-photo-msg");if(el){el.textContent=t||"";el.style.color=err?"var(--red)":"var(--text2)";}}

// Recadre au centre en carré et réduit à 512 px (JPEG) ; remet droite une photo de téléphone
function _mbPhotoReduire(file){
  var COTE=512;
  function dessiner(src,w,h){
    var c=Math.min(w,h),cv=document.createElement("canvas");cv.width=cv.height=Math.min(COTE,c);
    var ctx=cv.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,cv.width,cv.height);
    ctx.drawImage(src,(w-c)/2,(h-c)/2,c,c,0,0,cv.width,cv.height);
    return new Promise(function(ok,ko){cv.toBlob(function(b){b?ok(b):ko(new Error("conversion"));},"image/jpeg",0.85);});
  }
  if(window.createImageBitmap){
    return createImageBitmap(file,{imageOrientation:"from-image"}).then(function(bm){return dessiner(bm,bm.width,bm.height);})
      .catch(function(){return _mbPhotoReduireImg(file,dessiner);});
  }
  return _mbPhotoReduireImg(file,dessiner);
}
function _mbPhotoReduireImg(file,dessiner){
  return new Promise(function(ok,ko){
    var url=URL.createObjectURL(file),im=new Image();
    im.onload=function(){URL.revokeObjectURL(url);dessiner(im,im.naturalWidth,im.naturalHeight).then(ok,ko);};
    im.onerror=function(){URL.revokeObjectURL(url);ko(new Error("format"));};
    im.src=url;
  });
}

function _mbPhotoChemin(url){
  var p=String(url||"").split("?")[0].split("/membres-photos/")[1];
  return p?decodeURIComponent(p):null;
}

function _mbPhotoEnvoyer(file,fermer){
  var m=window._mbM,mid=window._mbMid;if(!m||!mid)return;
  if(!/^image\//i.test(file.type||"")&&!/\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name||"")){_mbPhotoMsg("Choisissez une image (photo JPEG ou PNG).",true);return;}
  if(file.size>25*1024*1024){_mbPhotoMsg("Image trop lourde (25 Mo maximum).",true);return;}
  _mbPhotoBoutons(false);_mbPhotoMsg("⏳ Préparation de la photo…");
  _mbPhotoReduire(file).then(function(blob){
    _mbPhotoMsg("⏳ Envoi…");
    var chemin="membres/"+mid+".jpg";
    return sb.storage.from("membres-photos").upload(chemin,blob,{upsert:true,contentType:"image/jpeg",cacheControl:"3600"}).then(function(r){
      if(r.error)throw new Error(r.error.message);
      var url=sb.storage.from("membres-photos").getPublicUrl(chemin).data.publicUrl+"?t="+Date.now();
      return sb.rpc("changer_ma_photo",{p_membre:mid,p_url:url}).then(function(rr){
        if(rr.error)throw new Error(rr.error.message);
        // une ancienne photo déposée par le bureau sous une autre extension (.png…) n'est plus utile
        var ancien=_mbPhotoChemin(m.photo_url);
        if(ancien&&ancien!==chemin)sb.storage.from("membres-photos").remove([ancien]).then(function(){},function(){});
        return url;
      });
    });
  }).then(function(url){
    m.photo_url=url;_mbPhotoMaj();
    toastOk("📷 Photo enregistrée");fermer();
  }).catch(function(e){
    _mbPhotoBoutons(true);
    var msg=String(e&&e.message||e);
    _mbPhotoMsg(msg==="format"?"Ce format de photo n'est pas lu par votre navigateur : choisissez une photo JPEG ou PNG.":"Photo non enregistrée : "+msg,true);
  });
}

function _mbPhotoRetirer(fermer){
  var m=window._mbM,mid=window._mbMid;if(!m||!mid)return;
  if(!confirm("Retirer votre photo de profil ?"))return;
  _mbPhotoBoutons(false);_mbPhotoMsg("⏳ Suppression…");
  var chemin=_mbPhotoChemin(m.photo_url);
  sb.rpc("changer_ma_photo",{p_membre:mid,p_url:null}).then(function(r){
    if(r.error)throw new Error(r.error.message);
    if(chemin)sb.storage.from("membres-photos").remove([chemin]).then(function(){},function(){});
    m.photo_url=null;_mbPhotoMaj();
    toastOk("Photo retirée");fermer();
  }).catch(function(e){_mbPhotoBoutons(true);_mbPhotoMsg("Suppression impossible : "+(e&&e.message||e),true);});
}

// Met à jour les avatars affichés (carte profil + en-tête) et la liste des membres en mémoire
function _mbPhotoMaj(){
  var m=window._mbM;
  var av=E("mb-prof-avatar");
  if(av){var tmp=document.createElement("div");tmp.innerHTML=mbAvatarProfilHTML(m);av.parentNode.replaceChild(tmp.firstChild,av);}
  _mbPhotoEntete();
  [window._mbPortalMembres,window.MC].forEach(function(L){
    (L||[]).forEach(function(x){if(x&&x.id===m.id)x.photo_url=m.photo_url;});
  });
}

if(typeof renderMembrePortal==="function"){
  var _photoRenderOrig=renderMembrePortal;
  renderMembrePortal=function(){
    var r=_photoRenderOrig.apply(this,arguments);
    try{_mbPhotoEntete();}catch(e){}
    return r;
  };
}
