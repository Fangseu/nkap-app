// ================================================================
// VISUELS ANIMÉS (29/12/2026) — images et vidéos dans landing/visuels/
// Réglage par association : associations.apparence {banniere, tour, cartes}
// (sql/2026-12-29_apparence.sql), choisi dans Configuration → Association → Apparence.
//  1. Bannière en haut de l'Accueil de l'espace membre (aucune par défaut).
//  2. Scène plein écran « C'est ton tour » quand le bureau a versé un gain de
//     tontine pas encore confirmé (une fois par versement, localStorage).
//  3. Cartes de soutien : vidéo papier découpé ou luxe noir et or à la place du dessin.
//  4. Page d'accueil : la réunion animée avec les notifications synchronisées.
// Aucun texte n'est dans les images : noms, montants et titres sont écrits ici.
// ================================================================
var NK_VIS='landing/visuels/';
var NK_BANNIERES=[
  ['m_degrade','Dégradé'],['m_ndebele','Géométrique'],['m_verre','Verre 3D'],['m_ligne','Trait doré'],
  ['m_archi','Architecture'],['m_drone','Vue aérienne'],['m_kente3d','Kente 3D'],['m_nuit','Nuit dorée'],
  ['m_terrazzo','Terrazzo'],['m_plantes','Ombres de feuilles'],['m_isometrique','Place du village'],['m_aurore','Aurore'],
  ['b_salon','Salon de réunion'],['b_baobab','Baobab'],['b_marche','Marché'],['b_wax','Tissu wax'],
  ['b_ville','Ville de la diaspora'],['b_cote','Côte et pirogue'],['b_montagnes','Hautes terres'],['b_chefferie','Chefferie'],
  ['b_fleuve','Fleuve'],['b_nuit','Nuit étoilée'],['b_jardin','Jardin tropical'],['b_fete','Fête']];
var NK_TOURS=[['papier','Papier découpé'],['3d','3D'],['photo','Photo'],['cercle','Graphique']];
var NK_CARTES_STYLES=[['papier','Papier découpé'],['luxe','Luxe noir et or'],['dessin','Dessin simple']];
var NK_APP_DEF={banniere:'',tour:'papier',cartes:'papier'};
function _nkAppListe(k){return k==='banniere'?NK_BANNIERES:k==='tour'?NK_TOURS:NK_CARTES_STYLES;}
function nkApparence(k){
  var a=(window.CA&&CA.apparence&&typeof CA.apparence==='object')?CA.apparence:{};
  var v=a[k];
  if(v==null)return NK_APP_DEF[k];
  if(k==='banniere'&&v==='')return '';
  return _nkAppListe(k).some(function(x){return x[0]===v;})?v:NK_APP_DEF[k];
}
function _nkReduit(){try{return matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){return false;}}
function _nkVisCss(){
  if(E('nk-vis-css'))return;
  var s=document.createElement('style');s.id='nk-vis-css';
  s.textContent=
    // Bannière espace membre
    '#nk-ban{position:relative;height:150px;border-radius:8px;overflow:hidden;margin:0 0 14px;background:#2a2118 center/cover no-repeat}'+
    '#nk-ban::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 35%,rgba(0,0,0,.6))}'+
    '#nk-ban .nk-ban-asso{position:absolute;left:16px;right:16px;bottom:14px;z-index:1;display:flex;align-items:center;gap:12px;color:#fff}'+
    '#nk-ban .nk-ban-logo{width:44px;height:44px;border-radius:50%;flex-shrink:0;overflow:hidden;background:#fff;color:#1d1a16;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;border:2px solid rgba(255,255,255,.85)}'+
    '#nk-ban .nk-ban-logo img{width:100%;height:100%;object-fit:cover}'+
    '#nk-ban b{display:block;font-family:var(--nk-serif,Georgia,serif);font-size:21px;font-weight:600;line-height:1.15;text-shadow:0 1px 6px rgba(0,0,0,.45);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
    '#nk-ban span{font-size:12.5px;opacity:.9}'+
    '@media(min-width:900px){#nk-ban{height:190px}}'+
    // Scène « C'est ton tour »
    '#nk-tour{position:fixed;inset:0;z-index:4100;background:#120d08;color:#fff;display:flex;flex-direction:column;overflow:hidden}'+
    '#nk-tour video,#nk-tour .nk-tour-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}'+
    '#nk-tour .nk-tour-voile{position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,7,4,.55),rgba(10,7,4,0) 26%,rgba(10,7,4,0) 45%,rgba(10,7,4,.86) 78%)}'+
    '#nk-tour canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}'+
    '#nk-tour .nk-tour-h{position:relative;text-align:center;padding:calc(26px + env(safe-area-inset-top)) 18px 0;font-family:var(--nk-serif,Georgia,serif);font-size:clamp(26px,6vw,40px);font-weight:600;text-shadow:0 2px 12px rgba(0,0,0,.5)}'+
    '#nk-tour .nk-tour-bas{position:relative;margin-top:auto;padding:0 20px calc(22px + env(safe-area-inset-bottom));text-align:center;max-width:460px;width:100%;box-sizing:border-box;align-self:center}'+
    '#nk-tour .nk-tour-bas p{margin:0;font-size:15px;opacity:.92}'+
    '#nk-tour .nk-tour-m{font-family:var(--nk-serif,Georgia,serif);font-size:clamp(40px,11vw,60px);font-weight:600;line-height:1.1;margin:4px 0}'+
    '#nk-tour button{display:block;width:100%;height:50px;border-radius:25px;font:inherit;font-weight:700;font-size:16px;cursor:pointer;margin-top:12px}'+
    '#nk-tour .p{border:none;background:var(--accent);color:var(--on-accent)}'+
    '#nk-tour .s{border:1px solid rgba(255,255,255,.55);background:rgba(0,0,0,.25);color:#fff}'+
    // Cartes de soutien en vidéo
    '.nk-carte-vis{flex-shrink:0;height:min(44vh,380px);overflow:hidden;background:#1b1712}'+
    '.nk-carte-vis video,.nk-carte-vis img{display:block;width:100%;height:100%;object-fit:cover;object-position:center 35%}'+
    '.nk-carte.lux .nk-carte-tete{color:#E8C877!important}.nk-carte.lux .nk-carte-tete div{color:#d9ccb4}'+
    '.nk-carte.lux .nk-carte-mots{color:#efe6d6}.nk-carte.lux .nk-carte-mot{border-bottom-color:rgba(232,200,119,.18)}'+
    '.nk-vis-mini{display:block;width:100%;aspect-ratio:260/200;object-fit:cover;object-position:center 35%}'+
    // Choix dans Configuration
    '.nk-app-grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:8px;margin:6px 0 4px}'+
    '.nk-app-grille.port{grid-template-columns:repeat(auto-fill,minmax(84px,1fr))}'+
    '.nk-app-grille button{border:2px solid var(--border);border-radius:8px;padding:0;overflow:hidden;background:var(--card);cursor:pointer;text-align:left;font:inherit;font-size:12px;color:var(--text2)}'+
    '.nk-app-grille button.on{border-color:var(--accent);color:var(--accent-ink);font-weight:700}'+
    '.nk-app-grille img{display:block;width:100%;aspect-ratio:21/9;object-fit:cover}.nk-app-grille.port img{aspect-ratio:9/14}'+
    '.nk-app-grille span{display:block;padding:4px 6px}'+
    '.nk-app-aucune{display:flex;align-items:center;justify-content:center;aspect-ratio:21/9;background:var(--bg3);color:var(--text3)}'+
    '.nk-app-titre{font-size:13px;font-weight:700;margin:14px 0 2px;color:var(--text)}.nk-app-titre:first-child{margin-top:0}'+
    '.nk-app-note{font-size:12px;color:var(--text3)}';
  document.head.appendChild(s);
}

// ── 1. Bannière de l'espace membre ──
function _nkLogoHTML(){
  var nomA=(CA&&CA.nom)||'';
  var ini=nomA.split(/\s+/).filter(Boolean).slice(0,2).map(function(w){return w.charAt(0);}).join('').toUpperCase()||'?';
  var url=String((CA&&CA.logo_url)||'');
  var ok=/^data:image\//i.test(url)||/^https:\/\//i.test(url);
  return ok?'<img src="'+esc(url)+'" alt="" onerror="this.parentNode.textContent=\''+escJs(ini)+'\'">':esc(ini);
}
function nkBanniereMembre(){
  var panel=E('mbt-accueil');if(!panel||!window.CA)return;
  var k=nkApparence('banniere'),ex=E('nk-ban');
  if(!k){if(ex)ex.remove();return;}
  _nkVisCss();
  if(!ex){ex=document.createElement('div');ex.id='nk-ban';}
  if(panel.firstChild!==ex)panel.insertBefore(ex,panel.firstChild);
  ex.style.backgroundImage='url('+NK_VIS+'bannieres/'+k+'.webp)';
  ex.innerHTML='<div class="nk-ban-asso nk-garder-emoji"><div class="nk-ban-logo">'+_nkLogoHTML()+'</div><div style="min-width:0"><b>'+esc(CA.nom||'')+'</b><span>Espace membre</span></div></div>';
}

// ── 2. Scène « C'est ton tour » ──
function _nkTourVu(id){try{return !!localStorage.getItem('nk_tour_vu_'+id);}catch(e){return true;}}
function _nkTourCandidat(){
  var d=window._mbData;if(!d||!d.tDistribs)return null;
  return d.tDistribs.filter(function(x){return x.statut==='verse'&&x.confirme_par_beneficiaire===false&&!_nkTourVu(x.id);})
    .sort(function(a,b){return String(b.date_versement||'').localeCompare(String(a.date_versement||''));})[0]||null;
}
var _nkTourCle='';
function _nkTourPlanifier(){
  if(window._supportActif)return;
  var x=_nkTourCandidat();if(!x)return;
  var cle=x.id;if(_nkTourCle===cle)return;_nkTourCle=cle;
  (function essai(n){
    if(n>60||_nkTourVu(x.id))return;
    var s=E('screen-membre');
    if(E('nk-nouv')||E('nk-carte-ov')||E('nk-tour')||!s||s.style.display==='none'){setTimeout(function(){essai(n+1);},2000);return;}
    nkTourMontrer(x);
  })(0);
}
function nkTourMontrer(x){
  _nkVisCss();
  try{localStorage.setItem('nk_tour_vu_'+x.id,'1');}catch(e){}
  var st=nkApparence('tour'),d=window._mbData||{};
  var t=(d.tTirage||[]).concat(d.tCots||[]).find(function(r){return r.tontine_id===x.tontine_id&&r.tontines;});
  var nomT=t&&t.tontines?t.tontines.nom:'';
  var prenom=(typeof _nkMonNom==='function'?_nkMonNom():'').split(/\s+/)[0]||'';
  var red=_nkReduit();
  var o=document.createElement('div');o.id='nk-tour';o.className='nk-garder-emoji';
  o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-label','Gain de tontine versé');
  o.innerHTML=(red?'<img class="nk-tour-img" src="'+NK_VIS+'tour/'+st+'_hq.webp" alt="">'
      :'<video muted loop playsinline autoplay poster="'+NK_VIS+'tour/'+st+'_hq.webp" src="'+NK_VIS+'tour/'+st+'_anim.mp4"></video>')+
    '<div class="nk-tour-voile"></div><canvas></canvas>'+
    '<div class="nk-tour-h">C’est ton tour'+(prenom?', '+esc(prenom):'')+' !</div>'+
    '<div class="nk-tour-bas"><p>'+(nomT?'La tontine « '+esc(nomT)+' » te verse':'La tontine te verse')+'</p>'+
    '<div class="nk-tour-m">'+esc(fmtM(x.montant))+'</div>'+
    '<p>Versé le '+esc(fdD(x.date_versement))+'</p>'+
    '<button type="button" class="p" onclick="nkTourRecu(\''+escJs(x.id)+'\',this)">J’ai bien reçu</button>'+
    '<button type="button" class="s" onclick="nkTourFermer()">Plus tard</button></div>';
  document.body.appendChild(o);
  var v=o.querySelector('video');if(v){var pr=v.play();if(pr&&pr.catch)pr.catch(function(){});}
  if(!red)setTimeout(function(){_nkConfettis(o.querySelector('canvas'));},800);
  var b=o.querySelector('.p');if(b)b.focus();
}
function nkTourFermer(){var o=E('nk-tour');if(o){var v=o.querySelector('video');if(v)v.pause();o.remove();}}
function nkTourRecu(id,btn){
  if(window._DEMO_MODE){nkTourFermer();toastOk('Réception confirmée (démo)');return;}
  if(btn){btn.disabled=true;btn.textContent='Enregistrement…';}
  sb.from('tontine_distributions').update({confirme_par_beneficiaire:true,date_confirmation:new Date().toISOString()}).eq('id',id).select('id').then(function(r){
    if(r.error||!r.data||!r.data.length){
      if(btn){btn.disabled=false;btn.textContent='J’ai bien reçu';}
      toastErr('Non enregistré'+(r.error?' : '+r.error.message:''));return;
    }
    btn.textContent='Merci, réception confirmée';
    setTimeout(function(){nkTourFermer();if(typeof chargeMembrePortal==='function')chargeMembrePortal(CU);},1200);
  },function(){if(btn){btn.disabled=false;btn.textContent='J’ai bien reçu';}toastErr('Erreur réseau');});
}
function _nkConfettis(cv){
  if(!cv||!cv.getContext)return;
  var r=cv.getBoundingClientRect();cv.width=r.width;cv.height=r.height;
  var cx=cv.getContext('2d'),C=['#E8B54A','#F3D27A','#B5462E','#ffffff'];
  var P=[];for(var i=0;i<110;i++)P.push({x:r.width/2+(Math.random()-.5)*80,y:r.height*.35,vx:(Math.random()-.5)*9,vy:-Math.random()*9-3,a:Math.random()*6,c:C[i%4],s:Math.random()*5+3});
  var t=0;(function f(){
    if(!document.body.contains(cv))return;
    cx.clearRect(0,0,cv.width,cv.height);
    P.forEach(function(p){p.vy+=.22;p.x+=p.vx;p.y+=p.vy;p.a+=.1;cx.save();cx.translate(p.x,p.y);cx.rotate(p.a);cx.fillStyle=p.c;cx.fillRect(-p.s/2,-p.s/4,p.s,p.s/2);cx.restore();});
    if(++t<170)requestAnimationFrame(f);else cx.clearRect(0,0,cv.width,cv.height);
  })();
}

// ── 3. Cartes de soutien : vidéo selon le style de l'association ──
var NK_CARTES_VIS=['naissance','mariage','deuil','anniversaire','reussite','maladie','merci','autre'];
function _nkCarteK(k){return NK_CARTES_VIS.indexOf(k)>=0?k:'autre';}
function _nkCartePrefixe(){return nkApparence('cartes')==='luxe'?'lx_':'';}
(function(){
  if(typeof nkCarteSvg!=='function'||typeof nkCarteHTML!=='function')return;
  var _svg=nkCarteSvg,_html=nkCarteHTML,_tel=nkCarteTelecharger;
  nkCarteSvg=function(k,couper){
    if(nkApparence('cartes')==='dessin')return _svg(k,couper);
    return '<img class="nk-vis-mini" src="'+NK_VIS+'cartes/'+_nkCartePrefixe()+_nkCarteK(k)+'_t.webp" alt="" loading="lazy">';
  };
  nkCarteHTML=function(c,mots,pourNom){
    if(nkApparence('cartes')==='dessin')return _html(c,mots,pourNom);
    _nkVisCss();
    var lux=nkApparence('cartes')==='luxe',k=_nkCarteK(c.circonstance),m=nkCarteModele(c.circonstance),p=_nkCartePrefixe();
    var vis=_nkReduit()?'<img src="'+NK_VIS+'cartes/'+p+k+'_hq.webp" alt="">'
      :'<video muted loop playsinline autoplay poster="'+NK_VIS+'cartes/'+p+k+'_hq.webp" src="'+NK_VIS+'cartes/'+p+k+'_anim.mp4"></video>';
    return '<div class="nk-carte'+(lux?' lux':'')+'" style="background:'+(lux?'#15120e':m.fond)+'"><div class="nk-carte-vis">'+vis+'</div>'+
      '<div class="nk-carte-tete" style="color:'+m.encre+'"><h3>'+esc(c.titre)+'</h3><div>Pour '+esc(pourNom||'')+', de la part des membres de '+esc(_nkCarteNomAsso())+'</div></div>'+
      '<div class="nk-carte-mots">'+((mots||[]).map(function(x){
        return '<div class="nk-carte-mot"><p>'+esc(x.texte)+'</p><b style="color:'+(lux?'#E8C877':_chatCouleur({auth_user_id:x.auth_user_id,auteur_nom:x.auteur_nom}))+'">— '+esc(x.auteur_nom||'Un membre')+'</b></div>';
      }).join('')||'<div style="text-align:center;font-size:22px;opacity:.7">Pas encore de mot.</div>')+'</div></div>';
  };
  // Téléchargement : même mise en page, l'illustration vient de l'image fixe de la carte
  nkCarteTelecharger=function(){
    if(nkApparence('cartes')==='dessin')return _tel();
    var v=_nkCarteVue;if(!v)return;
    var lux=nkApparence('cartes')==='luxe',m=nkCarteModele(v.c.circonstance);
    var fond=lux?'#15120e':m.fond,encre=lux?'#E8C877':m.encre,texte=lux?'#efe6d6':'#3a2a20';
    var W=1080,P=70,IH=1100;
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
        H+=60;cv.width=W;cv.height=H;
        ctx.fillStyle=fond;ctx.fillRect(0,0,W,H);
        // recadrage « cover » de l'image portrait dans W×IH
        var r=Math.max(W/img.width,IH/img.height),sw=W/r,sh=IH/r,sx=(img.width-sw)/2,sy=Math.max(0,(img.height-sh)*.35);
        ctx.drawImage(img,sx,sy,sw,sh,0,0,W,IH);
        var y=IH+40;ctx.textAlign='center';ctx.textBaseline='top';ctx.fillStyle=encre;
        ctx.font='500 64px '+serif;lt.forEach(function(l){ctx.fillText(l,W/2,y);y+=74;});
        ctx.font='30px "Source Sans 3",sans-serif';ctx.globalAlpha=.85;ls.forEach(function(l){ctx.fillText(l,W/2,y);y+=40;});ctx.globalAlpha=1;
        y+=30;
        v.mots.forEach(function(x,i){
          ctx.textAlign='left';ctx.fillStyle=texte;ctx.font='500 46px Caveat,cursive';
          blocs[i].forEach(function(l){ctx.fillText(l,P,y);y+=52;});
          ctx.textAlign='right';ctx.font='600 40px Caveat,cursive';ctx.fillStyle=lux?'#E8C877':_chatCouleur({auth_user_id:x.auth_user_id,auteur_nom:x.auteur_nom});
          ctx.fillText('— '+(x.auteur_nom||'Un membre'),W-P,y);y+=50;
          if(i<v.mots.length-1){ctx.fillStyle=lux?'rgba(232,200,119,.18)':'rgba(0,0,0,.08)';ctx.fillRect(P,y+10,W-2*P,2);}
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
      img.src=NK_VIS+'cartes/'+_nkCartePrefixe()+_nkCarteK(v.c.circonstance)+'_hq.webp';
    });
  };
})();

// ── Configuration → Association → Apparence ──
function chargerConfApparence(){
  var z=E('cfg-app-corps');if(!z||!window.CA)return;
  _nkVisCss();
  var b=nkApparence('banniere'),t=nkApparence('tour'),c=nkApparence('cartes');
  function btn(cle,val,img,lib,on){
    return '<button type="button" class="'+(on?'on':'')+'" aria-pressed="'+on+'" onclick="nkApparenceChoisir(\''+cle+'\',\''+val+'\')">'+img+'<span>'+esc(lib)+'</span></button>';
  }
  z.innerHTML=
    '<div class="nk-app-titre">Bannière de l’espace membre</div><div class="nk-app-note">En haut de l’accueil de chaque membre, avec le logo et le nom de l’association.</div>'+
    '<div class="nk-app-grille">'+btn('banniere','','<div class="nk-app-aucune">Aucune</div>','Aucune',b==='')+
      NK_BANNIERES.map(function(x){return btn('banniere',x[0],'<img src="'+NK_VIS+'bannieres/'+x[0]+'_t.webp" alt="" loading="lazy">',x[1],b===x[0]);}).join('')+'</div>'+
    '<div class="nk-app-titre">Scène « C’est ton tour » (tontine)</div><div class="nk-app-note">S’affiche en plein écran chez le membre quand son gain est versé, avec « J’ai bien reçu ».</div>'+
    '<div class="nk-app-grille port">'+NK_TOURS.map(function(x){return btn('tour',x[0],'<img src="'+NK_VIS+'tour/'+x[0]+'_t.webp" alt="" loading="lazy">',x[1],t===x[0]);}).join('')+'</div>'+
    '<div class="nk-app-titre">Style des cartes de soutien</div>'+
    '<div class="nk-app-grille port">'+NK_CARTES_STYLES.map(function(x){
      var im=x[0]==='dessin'?'<div style="aspect-ratio:9/14;display:flex;align-items:center;background:'+NK_CARTES.mariage.fond+'">'+_nkSvgOrig('mariage')+'</div>'
        :'<img src="'+NK_VIS+'cartes/'+(x[0]==='luxe'?'lx_':'')+'mariage_t.webp" alt="" loading="lazy">';
      return btn('cartes',x[0],im,x[1],c===x[0]);
    }).join('')+'</div>'+
    '<div class="cfg-save-msg" id="cfg-app-msg" style="margin-top:6px"></div>';
}
function _nkSvgOrig(k){return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 200" aria-hidden="true" style="display:block;width:100%;height:auto">'+nkCarteModele(k).svg+'</svg>';}
function nkApparenceChoisir(cle,val){
  var msg=E('cfg-app-msg');
  if(typeof _estLectureSeule==='function'&&_estLectureSeule()){if(msg){msg.style.color='var(--red)';msg.textContent=typeof _msgLectureSeule==='function'?_msgLectureSeule():'Lecture seule';}return;}
  if(!_nkAppListe(cle).some(function(x){return x[0]===val;})&&!(cle==='banniere'&&val===''))return;
  var a={};var cur=(CA.apparence&&typeof CA.apparence==='object')?CA.apparence:{};
  Object.keys(cur).forEach(function(k){a[k]=cur[k];});a[cle]=val;
  if(msg){msg.style.color='var(--text3)';msg.textContent='Enregistrement…';}
  sb.from('associations').update({apparence:a}).eq('id',CA.id).select('id').then(function(r){
    if(r.error||!r.data||!r.data.length){if(msg){msg.style.color='var(--red)';msg.textContent='Non enregistré'+(r.error?' : '+r.error.message:' (droits insuffisants)');}return;}
    CA.apparence=a;chargerConfApparence();
    var m2=E('cfg-app-msg');if(m2){m2.style.color='var(--green)';m2.textContent='Enregistré : les membres le verront à leur prochaine ouverture.';}
  },function(){if(msg){msg.style.color='var(--red)';msg.textContent='Erreur réseau';}});
}
(function(){
  if(typeof chargerConfSauvegarde!=='function')return;
  var _o=chargerConfSauvegarde;
  chargerConfSauvegarde=function(){var r=_o.apply(this,arguments);try{chargerConfApparence();}catch(e){}return r;};
})();

// ── Branchement sur l'espace membre ──
(function(){
  if(typeof renderMembrePortal!=='function')return;
  var _orig=renderMembrePortal;
  renderMembrePortal=function(){
    var r=_orig.apply(this,arguments);
    try{nkBanniereMembre();}catch(e){}
    try{setTimeout(_nkTourPlanifier,3000);}catch(e){}
    return r;
  };
})();

// ── 4. Page d'accueil : la réunion animée ──
var NK_REU_NOTIFS=[
  [1.2,'#2F6690','11','Réunion ouverte','11 présents · 1 excusé'],
  [5.9,'#C77A1A','€','Cotisation déclarée','Aïcha · 30 € · décembre'],
  [10.3,'#2E7D4F','✓','Paiement validé','Par la trésorière · reçu envoyé'],
  [14.3,'#7A4FA0','PV','Procès-verbal prêt','Envoyé à tous les membres']];
function nkLandingReunion(){
  var v=E('lp-reu-vid'),box=E('lp-reu-notifs');if(!v||!box||v._nk)return;v._nk=1;
  var red=_nkReduit();
  box.innerHTML=NK_REU_NOTIFS.map(function(n){return '<div class="lp-nt"><div class="ic" style="background:'+n[1]+'">'+esc(n[2])+'</div><div><b>'+esc(n[3])+'</b><span>'+esc(n[4])+'</span></div></div>';}).join('');
  var nts=[].slice.call(box.children);
  function maj(){
    var t=v.currentTime,der=-1;
    nts.forEach(function(n,k){var on=red||(t>=NK_REU_NOTIFS[k][0]&&t<17.6);n.classList.toggle('on',on);if(on)der=k;});
    nts.forEach(function(n,k){n.classList.toggle('vieux',k<der);});
  }
  if(red){maj();return;}
  v.addEventListener('timeupdate',maj);
  function charger(){
    if(v.getAttribute('src'))return;
    v.src=NK_VIS+(window.innerWidth<=760?'reunion_loop_m.mp4':'reunion_loop.mp4');
    var p=v.play();if(p&&p.catch)p.catch(function(){});
  }
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){
      if(e.isIntersecting){charger();var p=v.play();if(p&&p.catch)p.catch(function(){});}else if(!v.paused)v.pause();
    });},{rootMargin:'200px'});
    io.observe(v);
  }else charger();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',nkLandingReunion);else nkLandingReunion();
