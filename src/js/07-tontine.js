// ================================================================
// MODULE TONTINE
// ================================================================

// ── Helpers ──────────────────────────────────────────────────────
function tMoisLabel(moisNum, moisDebut, anneeDebut){
  var d=new Date(anneeDebut, moisDebut-1+moisNum-1, 1);
  return (d.getFullYear()+"-"+(d.getMonth()<9?"0":"")+(d.getMonth()+1));
}
function tIsTrim(moisNum){ return moisNum===4||moisNum===8||moisNum===12; }
// nombre de parts lisible : 0.5 → « ½ », 1.5 → « 1½ », 2 → « 2 »
function fmtParts(n){n=Math.round((+n||0)*100)/100;var e=Math.floor(n),d=Math.round((n-e)*100)/100;var f=d===0.5?"½":(d?String(d).slice(1).replace(".",","):"");return ((e?String(e):"")+f)||"0";}
function txtParts(n){return fmtParts(n)+" part"+((+n||0)>1?"s":"");}
function tMoisStr(ym){ // "2025-01" → "Jan 2025"
  var p=ym.split("-");
  var m=["Jan","Fév","Mar","Avr","Mai","Jun","Jul","Aoû","Sep","Oct","Nov","Déc"][parseEntier(p[1],{fallback:1,min:1,max:12})-1]||'?';
  return m+" "+p[0];
}
function tStatutBadge(s){
  var map={brouillon:"badge-gray",en_negociation:"badge-yellow",verrouille:"badge-green",en_cours:"badge-blue",termine:"badge-gray"};
  var lbl={brouillon:"Brouillon",en_negociation:"Négociation",verrouille:"Verrouillé",en_cours:"En cours",termine:"Terminé"};
  return '<span class="badge '+(map[s]||"badge-gray")+'">'+(lbl[s]||s)+'</span>';
}
function tCotStatutBadge(s){
  var map={en_attente:"badge-yellow",partiel:"badge-yellow",valide:"badge-green",impaye:"badge-red"};
  var lbl={en_attente:"En attente",partiel:"Partiel",valide:"Validé",impaye:"Impayé"};
  return '<span class="badge '+(map[s]||"badge-gray")+'">'+(lbl[s]||s)+'</span>';
}

// ── Tirage au sort ────────────────────────────────────────────────
// Durée du cycle (duree_mois, 12 par défaut) : gain = part × durée ; pour 12 mois, résultat identique à avant.
function finsTrimestre(D){var f=[];for(var q=3;q<=D;q+=3)f.push(q);return f.length?f:[D];}
function genererTirage(tontineId,membres,montantPart,moisDebut,anneeDebut,methode,duree){
  var D=parseInt(duree)||12;
  // Construire le pool initial (1 entree par part par membre)
  function buildPool(){
    var p=[];
    var demis=[];
    membres.forEach(function(m){
      var np=+m.nb_parts||0,ent=Math.floor(np+1e-9);
      for(var i=0;i<ent;i++)p.push({membres:[m.membre_id],part:1});
      if(np-ent>0.25)demis.push(m.membre_id);
    });
    for(var h=demis.length-1;h>0;h--){var jh=Math.floor(Math.random()*(h+1));var th=demis[h];demis[h]=demis[jh];demis[jh]=th;}
    for(var dd=0;dd<demis.length;dd+=2)p.push(dd+1<demis.length?{membres:[demis[dd],demis[dd+1]],part:0.5}:{membres:[demis[dd]],part:0.5});
    // Melange Fisher-Yates
    for(var i=p.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var tmp=p[i];p[i]=p[j];p[j]=tmp;}
    return p;
  }
  var gainFixe=montantPart*D;
  var N=membres.reduce(function(s,m){return s+(+m.nb_parts||0);},0);
  var col=N*montantPart; // N*montantPart collecte chaque mois
  var slots=[],pool=buildPool(),fond=0;

  if(methode==='pot'){
    // Pot Mensuel (nouveau systeme, ex-"Gain Fixe") : gain fixe = part x 12.
    // Parts au-dela de 12 : l'excedent doit etre un multiple de 3 (verifie a
    // la creation du cycle, voir validerNouveauCycle). Chaque part excedentaire,
    // une par une, devient un gagnant trimestriel supplementaire, placee en
    // rotation continue sur les derniers mois de chaque trimestre (3, 6, 9, 12,
    // puis 3, 6, 9, 12...). Ex: excedent=3 -> mois 3,6,9 (1 chacun) ; excedent=6
    // -> mois 3,6 ont 2 bonus, mois 9,12 en ont 1 chacun.
    var excedent=Math.max(0,N-D);
    var moisFinTrimestre=finsTrimestre(D);
    var bonusParMois={};
    for(var u=0;u<excedent;u++){
      var moisT=moisFinTrimestre[u%moisFinTrimestre.length];
      bonusParMois[moisT]=(bonusParMois[moisT]||0)+1;
    }

    for(var mois=1;mois<=D;mois++){
      var ym=tMoisLabel(mois,moisDebut,anneeDebut);
      var dispo=col+fond;
      var nbBonusTrim=bonusParMois[mois]||0;
      // Nombre de gagnants FIXE par calendrier : 1 gagnant normal + les gagnants
      // trimestriels prevus ce mois-ci (jamais plus, jamais moins — sinon
      // certains membres gagneraient deux fois dans l'annee). Le fonds reste un
      // simple suivi comptable (comme le gain fixe classique) : il peut etre
      // negatif un temps, il se rembourse via les cotisations des mois suivants.
      var nbG=1+nbBonusTrim;
      fond=dispo-(nbG*gainFixe);
      var done={};
      for(var s=0;s<nbG;s++){
        // Si pool epuise, on repart d'un nouveau pool melange (nouveau tour)
        if(!pool.length) pool=buildPool();
        // Chercher premier membre pas encore gagnant CE mois
        var idx=-1;
        for(var k=0;k<pool.length;k++){if(!pool[k].membres.some(function(x){return done[x];})){idx=k;break;}}
        // Si tous deja gagnants ce mois, repart d'un nouveau pool
        if(idx===-1){pool=buildPool();idx=0;}
        var p=pool.splice(idx,1)[0];
        p.membres.forEach(function(x){done[x]=true;});
        var estTrim=s>0&&s<=nbBonusTrim; // le 1er gagnant du mois est "normal", les suivants (jusqu'aux bonus dus) sont trimestriels
        p.membres.forEach(function(x){slots.push({tontine_id:tontineId,association_id:CA.id,mois_num:mois,mois_calendrier:ym,membre_id:x,nb_parts_ce_mois:p.part,montant_gain:gainFixe*p.part,collecte_mois:col,surplus_fond:fond,est_mois_trim:estTrim});});
      }
    }
  } else {
    // Gain Fixe (systeme original) : gain fixe = part x 12, mais le nombre
    // de gagnants par mois depend des fonds disponibles (collecte + report),
    // pas d'un calendrier trimestriel. Le dernier mois solde le pool restant
    // pour garantir que tous les membres aient gagne en fin de cycle.
    var poolRestant=N;
    for(var mois2=1;mois2<=D;mois2++){
      var ym2=tMoisLabel(mois2,moisDebut,anneeDebut);
      var dispo2=col+fond;
      var nbG2=gainFixe>0?Math.floor(dispo2/gainFixe):0;
      if(nbG2>poolRestant)nbG2=poolRestant;
      if(mois2===D&&poolRestant>0)nbG2=poolRestant;
      fond=dispo2-(nbG2*gainFixe);
      poolRestant-=nbG2;
      var done2={};
      for(var s2=0;s2<nbG2;s2++){
        if(!pool.length) pool=buildPool();
        var idx2=-1;
        for(var k2=0;k2<pool.length;k2++){if(!pool[k2].membres.some(function(x){return done2[x];})){idx2=k2;break;}}
        if(idx2===-1){pool=buildPool();idx2=0;}
        var p2=pool.splice(idx2,1)[0];
        p2.membres.forEach(function(x){done2[x]=true;slots.push({tontine_id:tontineId,association_id:CA.id,mois_num:mois2,mois_calendrier:ym2,membre_id:x,nb_parts_ce_mois:p2.part,montant_gain:gainFixe*p2.part,collecte_mois:col,surplus_fond:fond,est_mois_trim:false});});
      }
      if(poolRestant<=0)break;
    }
  }
  return slots;
}

// ── Dashboard Tontine ─────────────────────────────────────────────
function rTontine(){
  if(!CA)return;
  var el=E("tontine-content");if(!el)return;
  el.innerHTML='<div class="empty">Chargement…</div>';
  sb.from("tontines").select("*").eq("association_id",CA.id).order("created_at",{ascending:false}).then(function(r){
    var tontines=r.data||[];
    var sym=(CA&&CA.devise)?({EUR:"€",USD:"$",GBP:"£",XAF:"FCFA",XOF:"CFA"}[CA.devise]||CA.devise):"€";
    var h='<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px">'+
      '<div><div style="font-family:\'DM Serif Display\',serif;font-size:22px;color:var(--text)">🎰 Tontine</div>'+
      '<div style="font-size:13px;color:var(--text2)">Gestion des cycles de tontine</div></div>'+
      '<button onclick="ouvrirNouveauCycle()" class="btn btn-primary">+ Nouveau cycle</button>'+
      '</div>';

    if(!tontines.length){
      h+='<div class="card" style="text-align:center;padding:48px 24px">'+
        '<div style="font-size:48px;margin-bottom:16px">🎰</div>'+
        '<div style="font-size:18px;font-weight:600;margin-bottom:8px;color:var(--text)">Aucun cycle de tontine</div>'+
        '<p style="color:var(--text2);font-size:14px;margin-bottom:24px">Créez votre premier cycle pour commencer la gestion de votre tontine.</p>'+
        '<button onclick="ouvrirNouveauCycle()" class="btn btn-primary">Créer un cycle</button>'+
        '</div>';
    } else {
      h+='<div style="display:flex;flex-direction:column;gap:14px">';
      tontines.forEach(function(t){
        var moisLabels=["","Jan","Fév","Mar","Avr","Mai","Jun","Jul","Aoû","Sep","Oct","Nov","Déc"];
        h+='<div class="card" style="cursor:pointer" onclick="window._tontineId=\''+t.id+'\';G(\'tontine-calendrier\')">'+
          '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">'+
          '<div>'+
          '<div style="font-size:16px;font-weight:700;color:var(--text);margin-bottom:4px">'+esc(t.nom)+' '+tStatutBadge(t.statut)+'</div>'+
          '<div style="font-size:13px;color:var(--text2)">'+
          'Début : '+moisLabels[t.mois_debut]+' '+t.annee_debut+
          ' · Montant/part : '+t.montant_part+' '+sym+
          (t.methode_calcul==="enchere"?' · 🔨 Enchères · '+t.duree_mois+' séances':' · '+t.duree_mois+' mois')+
          '</div>'+
          '</div>'+
          '<div style="display:flex;gap:8px">'+
          (t.statut==="brouillon"&&t.methode_calcul==="enchere"?'<button onclick="event.stopPropagation();demarrerEnchere(\''+t.id+'\',this)" class="btn btn-primary btn-sm">🔨 Démarrer le cycle</button>':'')+
          (t.statut==="brouillon"&&t.methode_calcul!=="enchere"?'<button onclick="event.stopPropagation();lancerTirage(\''+t.id+'\',this)" class="btn btn-primary btn-sm">🎲 Lancer le tirage</button>':'')+
          (t.statut==="brouillon"&&t.methode_calcul!=="enchere"?'<button onclick="event.stopPropagation();ouvrirTirageManuel(\''+t.id+'\')" class="btn btn-secondary btn-sm" title="L\'association a déjà fait son tirage : saisir l\'ordre des bénéficiaires">✍️ Saisir un tirage déjà fait</button>':'')+
          (t.statut==="brouillon"?'<button onclick="event.stopPropagation();supprimerCycleBrouillon(\''+t.id+'\')" class="btn btn-danger btn-sm">🗑 Supprimer</button>':'')+
          (t.statut==="en_negociation"?'<button onclick="event.stopPropagation();window._tontineId=\''+t.id+'\';supprimerTirage(\''+t.id+'\')" class="btn btn-danger btn-sm">🗑 Suppr. tirage</button>':'')+
          (t.statut==="en_negociation"?'<button onclick="event.stopPropagation();verrouillerTirage(\''+t.id+'\',this)" class="btn btn-secondary btn-sm" style="border-color:var(--green);color:var(--green)">🔒 Verrouiller</button>':'')+
          '<button onclick="event.stopPropagation();window._tontineId=\''+t.id+'\';G(\'tontine-calendrier\')" class="btn btn-secondary btn-sm">📅 Calendrier</button>'+
          '<button onclick="event.stopPropagation();window._tontineId=\''+t.id+'\';G(\'tontine-cotisations\')" class="btn btn-secondary btn-sm">💳 Cotisations</button>'+
          '</div></div></div>';
      });
      h+='</div>';
    }

    el.innerHTML=h;
  });
}

function ouvrirNouveauCycle(){
  var modal=E("tontine-modal");
  if(!modal)return;
  modal.style.display="flex";
  if(E("t-nom"))E("t-nom").value="";
  if(E("t-part"))E("t-part").value="500";
  if(E("t-annee"))E("t-annee").value=new Date().getFullYear();
  var msgEl=E("tontine-modal-msg");
  if(msgEl)msgEl.classList.add("hidden");
  var valEl=E("t-validation");
  if(valEl)valEl.style.display="none";
  var listEl=E("t-membres-list");
  if(!listEl)return;
  // Tous les membres actifs ET inactifs
  var tous=MC;
  if(!tous.length){listEl.innerHTML='<div class="empty">Aucun membre</div>';return;}
  listEl.innerHTML='<div style="border:1px solid var(--border);border-radius:8px;overflow:hidden;max-height:280px;overflow-y:auto">'+
    tous.map(function(m,i){
      var inactif=m.statut!=="actif";
      return '<div style="display:flex;align-items:center;gap:10px;padding:10px 14px;'+(i>0?"border-top:1px solid var(--border)":"")+';background:var(--bg3);'+(inactif?"opacity:0.7":"")+'">'+
        avEl(m.id)+
        '<div style="flex:1;font-size:13px;font-weight:500;color:var(--text)">'+esc(m.prenom)+' '+esc(m.nom)+(inactif?' <span style="font-size:10px;color:var(--text3)">(inactif)</span>':'')+'</div>'+
        '<div style="display:flex;align-items:center;gap:4px">'+
        '<label style="font-size:11px;color:var(--text3);margin-right:2px">Parts :</label>'+
        '<button type="button" onclick="stepPartMembre(\''+m.id+'\',-0.5)" style="width:24px;height:24px;line-height:1;border:1px solid var(--border);border-radius:4px;background:var(--bg2);color:var(--text);cursor:pointer;font-size:14px">−</button>'+
        '<input type="number" id="t-part-'+m.id+'" min="0" step="0.5" value="'+(inactif?'0':'1')+'" oninput="verifierPariteTontine()" title="Demi-part : 0,5" '+
        'style="width:44px;text-align:center;padding:4px 4px;font-size:13px">'+
        '<button type="button" onclick="stepPartMembre(\''+m.id+'\',0.5)" style="width:24px;height:24px;line-height:1;border:1px solid var(--border);border-radius:4px;background:var(--bg2);color:var(--text);cursor:pointer;font-size:14px">+</button>'+
        '</div></div>';
    }).join("")+
    '</div>'+
    '<button onclick="verifierPariteTontine()" style="margin-top:8px;background:none;border:1px solid var(--border);border-radius:6px;padding:6px 12px;font-size:12px;color:var(--text2);cursor:pointer;font-family:\'DM Sans\',sans-serif">🔍 Vérifier la parité</button>';
  verifierPariteTontine();
}

function stepPartMembre(membreId,delta){
  var el=E('t-part-'+membreId);
  if(!el)return;
  var v=Math.round(((parseFloat(String(el.value).replace(",","."))||0)+delta)*2)/2;
  if(v<0)v=0;
  el.value=v;
  verifierPariteTontine();
}

function onMethodeChange(){
  var m1=document.getElementById('t-methode-1');
  var m2=document.getElementById('t-methode-2');
  var lbl1=document.getElementById('lbl-m1');
  var lbl2=document.getElementById('lbl-m2');
  var m3=document.getElementById('t-methode-3');
  var isPot=(m2&&m2.checked),isEnch=(m3&&m3.checked);
  [[lbl1,!isPot&&!isEnch],[lbl2,isPot],[document.getElementById('lbl-m3'),isEnch]].forEach(function(x){
    if(x[0]){x[0].style.borderColor=x[1]?'var(--accent)':'var(--border)';x[0].style.background=x[1]?'var(--accent-light)':'var(--bg3)';}
  });
  var reg=E('t-enchere-reglages');if(reg)reg.style.display=isEnch?'block':'none';
  // Enchères : une séance par part → la durée se calcule toute seule
  var du=E('t-duree');if(du){du.disabled=!!isEnch;du.title=isEnch?'Enchères : une séance par part (calculé automatiquement)':'';}
  verifierPariteTontine();
}
function verifierPariteTontine(){
  var N=0;
  MC.forEach(function(m){var el=E('t-part-'+m.id);if(el)N+=Math.round((parseFloat(String(el.value).replace(",","."))||0)*2)/2;});
  var el=E('t-validation');if(!el)return;
  if(N===0){el.style.display='none';return;}
  el.style.display='block';
  var mp=parseMontant((E('t-part')||{}).value);
  var duree=parseEntier((E("t-duree")||{}).value,{fallback:12,min:1,max:60});
  var methodeEl=document.querySelector('input[name="t-methode"]:checked');
  var methode=methodeEl?methodeEl.value:'fixe';
  var sym2=(typeof CA!=='undefined'&&CA&&CA.devise)?({EUR:'€',USD:'$',GBP:'£',XAF:'FCFA',XOF:'CFA'}[CA.devise]||CA.devise):'€';
  var col=N*mp;
  if(N<2){el.style.background='rgba(244,100,95,.08)';el.style.borderLeft='3px solid var(--red)';
    el.innerHTML='<strong style="color:var(--red)">❌ Minimum 2 parts requises</strong>';return;}
  if(methode==='enchere'){
    if(!Number.isInteger(N)){el.style.background='rgba(244,100,95,.08)';el.style.borderLeft='3px solid var(--red)';
      el.innerHTML='<strong style="color:var(--red)">❌ Enchères : pas de demi-part</strong><br><span style="font-size:12px">Chaque part remporte une séance entière : le total doit être un nombre entier ('+fmtParts(N)+' actuellement).</span>';return;}
    var du=E('t-duree');if(du)du.value=N;
    el.style.background='rgba(62,207,142,.08)';el.style.borderLeft='3px solid var(--green)';
    el.innerHTML='<strong style="color:var(--green)">✅ '+N+' parts · Enchères</strong><br>'
      +'<span style="font-size:12px">Pot de chaque séance : <strong style="color:var(--accent-ink)">'+fmt(col)+' '+sym2+'</strong> · '+N+' séances (une par part) · '
      +'le gagnant reçoit le pot moins sa prime d\'enchère ; les primes sont réparties en fin de cycle au prorata des parts.</span>';
    return;
  }
  if(!Number.isInteger(N)){el.style.background='rgba(245,200,66,.08)';el.style.borderLeft='3px solid var(--accent)';
    el.innerHTML='<strong style="color:var(--accent-ink)">⚠️ '+fmtParts(N)+' parts : le total n\'est pas un nombre entier</strong><br><span style="font-size:12px">Au tirage automatique, les demi-parts gagnent deux par deux : une demi-part restera seule. Ajoutez ou retirez une demi-part, ou saisissez le tirage vous-même (« Saisir un tirage déjà fait »).</span>';return;}
  if(methode==='pot'){
    // Pot Mensuel (nouveau systeme) : gain fixe = part x 12, comme Gain Fixe,
    // mais l'excedent au-dela de 12 parts (multiple de 3 obligatoire) genere
    // un gagnant bonus supplementaire aux mois de fin de trimestre (3,6,9,12).
    var gainPot=mp*duree;
    var excedentPot=Math.max(0,N-duree);
    var p2=document.getElementById('m2-preview');
    if(p2)p2.textContent=(gainPot>=1000?(gainPot/1000).toFixed(0)+'k':gainPot)+' '+getSym();
    if(excedentPot>0&&excedentPot%3!==0){
      el.style.background='rgba(244,100,95,.08)';el.style.borderLeft='3px solid var(--red)';
      var cibleBasse=duree+Math.floor(excedentPot/3)*3,cibleHaute=cibleBasse+3;
      el.innerHTML='<strong style="color:var(--red)">&#x274C; Pot Mensuel : au-delà de '+duree+' parts (la durée), l\'excédent doit être un multiple de 3</strong><br>'
        +'<span style="font-size:12px">Actuellement '+N+' parts, soit '+excedentPot+' en trop (non multiple de 3). '
        +'<button onclick="ajusterParts('+cibleBasse+')" style="background:var(--accent);color:#1a1400;border:none;border-radius:4px;padding:3px 10px;font-size:11px;cursor:pointer;margin-left:4px">Ramener à '+cibleBasse+'</button> '
        +'<button onclick="ajusterParts('+cibleHaute+')" style="background:var(--accent);color:#1a1400;border:none;border-radius:4px;padding:3px 10px;font-size:11px;cursor:pointer;margin-left:4px">Monter à '+cibleHaute+'</button></span>';
    } else {
      var moisFinTrimestrePreview=finsTrimestre(duree);
      var bonusParMoisPreview={};
      for(var up=0;up<excedentPot;up++){bonusParMoisPreview[moisFinTrimestrePreview[up%moisFinTrimestrePreview.length]]=(bonusParMoisPreview[moisFinTrimestrePreview[up%moisFinTrimestrePreview.length]]||0)+1;}
      var bonusTxt=moisFinTrimestrePreview.filter(function(mo){return bonusParMoisPreview[mo];}).map(function(mo){return 'mois '+mo+' (+'+bonusParMoisPreview[mo]+')';}).join(', ');
      el.style.background='rgba(62,207,142,.08)';el.style.borderLeft='3px solid var(--green)';
      el.innerHTML='<strong style="color:var(--green)">&#x2705; '+N+' parts · Pot Mensuel</strong><br>'
        +'<span style="font-size:12px">Gain/gagnant : <strong style="color:var(--accent-ink)">'+gainPot+' '+getSym()+'</strong>'
        +' · 1 gagnant/mois'+(excedentPot>0?' + bonus trimestriel : '+bonusTxt:' (aucun bonus, '+N+' ≤ '+duree+' parts)')+'</span>';
    }
  } else {
    var gainFixe=mp*duree;
    var fond=0,pool=N,sim=[];
    for(var m=1;m<=duree;m++){
      var dispo=col+fond;
      var g=gainFixe>0?Math.floor(dispo/gainFixe):0;
      if(g>pool)g=pool;
      if(m===duree&&pool>0)g=pool;
      fond=dispo-(g*gainFixe);sim.push(g);pool-=g;
      if(pool<=0)break;
    }
    var prev=sim.slice(0,8).map(function(g,i){return 'M'+(i+1)+': <strong>'+g+'</strong>';}).join(' · ');
    if(sim.length>8)prev+=' · ...';
    el.style.background='rgba(62,207,142,.08)';el.style.borderLeft='3px solid var(--green)';
    el.innerHTML='<strong style="color:var(--green)">✅ '+N+' parts · Gain Fixe</strong><br>'
      +'<span style="font-size:12px">Gain/gagnant : <strong style="color:var(--accent-ink)">'+gainFixe+' '+getSym()+'</strong>'
      +' · Collecte/mois : <strong>'+col+' '+getSym()+'</strong> · '+duree+' mois<br>Simulation : '+prev+'</span>';
    var p1=document.getElementById('m1-preview');
    if(p1)p1.textContent=(gainFixe>=1000?(gainFixe/1000).toFixed(0)+'k':gainFixe)+' '+getSym();
  }
}



function ajusterParts(cible){
  var membres=MC.filter(function(m){return E("t-part-"+m.id);});
  var actuel=0;
  membres.forEach(function(m){var el=E("t-part-"+m.id);if(el)actuel+=parseFloat(String(el.value).replace(",","."))||0;});
  var diff=cible-actuel;
  if(diff>0){
    var el=E("t-part-"+membres[0].id);if(el)el.value=(parseFloat(String(el.value).replace(",","."))||0)+diff;
  } else if(diff<0){
    for(var i=membres.length-1;i>=0&&diff<0;i--){
      var el2=E("t-part-"+membres[i].id);
      var v=parseFloat(String(el2.value).replace(",","."))||0;
      var red=Math.min(v,Math.abs(diff));
      el2.value=v-red;diff+=red;
    }
  }
  verifierPariteTontine();
}

function validerNouveauCycle(){
  if(window._tontineCreation)return;
  var nom=(E("t-nom")||{}).value.trim();
  var part=parseMontant((E("t-part")||{}).value)||500;
  var mois=parseEntier((E("t-mois")||{}).value,{fallback:10,min:1,max:12});
  var annee=parseEntier((E("t-annee")||{}).value,{fallback:new Date().getFullYear(),min:2020,max:2050});
  var msgEl=E("tontine-modal-msg");
  function showErr(t){if(msgEl){msgEl.className="al al-e";msgEl.textContent=t;msgEl.classList.remove("hidden");}else toast(t,"error");}
  if(!nom){showErr("Nom du cycle requis");return;}

  var membresData=[];
  MC.forEach(function(m){
    var el=E("t-part-"+m.id);
    var n=Math.round((parseFloat(String((el||{}).value||"").replace(",","."))||0)*2)/2;   // demi-parts acceptées
    if(n>0)membresData.push({membre_id:m.id,nb_parts:n});
  });
  var N=membresData.reduce(function(s,m){return s+m.nb_parts;},0);
  if(N===0){showErr("Attribuez au moins 1 part à un membre");return;}
  if(N<2){showErr("Attribuez au moins 2 parts");return;}
  var dureeCheck=parseEntier((E("t-duree")||{}).value,{fallback:12,min:1,max:60});
  var methodeCheck=(document.querySelector('input[name="t-methode"]:checked')||{}).value||"fixe";
  if(methodeCheck==='pot'&&Number.isInteger(N)&&N>dureeCheck&&(N-dureeCheck)%3!==0){
    showErr("Pot Mensuel : au-delà de "+dureeCheck+" parts (la durée du cycle), l'excédent doit être un multiple de 3 (actuellement "+N+" parts, soit "+(N-dureeCheck)+" en trop). Ajustez le nombre de parts.");return;
  }
  var regleEnchere=null;
  if(methodeCheck==='enchere'){
    if(!Number.isInteger(N)){showErr("Enchères : pas de demi-part, chaque part remporte une séance entière.");return;}
    if(N>60){showErr("Enchères : 60 parts au maximum (une séance par part).");return;}
    var pm=parseMontant((E("t-ench-min")||{}).value)||0, pas=parseMontant((E("t-ench-pas")||{}).value)||0;
    var tauxTxt=String((E("t-ench-taux")||{}).value||"").replace(",",".").trim(), taux=tauxTxt===""?0:parseFloat(tauxTxt);
    if(!(pm>0)){showErr("Indiquez la prime d'enchère minimum : elle s'applique à chaque séance.");return;}
    if(isNaN(taux)||taux<0||taux>100){showErr("Intérêt des prêts : entre 0 et 100 %.");return;}
    if(pm>=N*part){showErr("La prime d'enchère minimum doit être inférieure au pot ("+fmt(N*part)+").");return;}
    regleEnchere={prime_min:pm,pas:pas>0?pas:null,taux_pret:taux};
  }

  // Désactiver le bouton
  window._tontineCreation=true;
  var btn=E("tontine-modal").querySelector(".btn-primary");
  if(btn){btn.disabled=true;btn.textContent="Création…";}

  var duree=parseEntier((E("t-duree")||{}).value,{fallback:12,min:1,max:60});
  var methode=(document.querySelector('input[name="t-methode"]:checked')||{}).value||"fixe";
  if(methode==='enchere')duree=N;
  sb.from("tontines").insert({
    association_id:CA.id,
    nom:nom,montant_part:part,mois_debut:mois,annee_debut:annee,
    duree_mois:duree,statut:"brouillon",
    methode_calcul:methode,regle_enchere:regleEnchere
  }).select().single().then(function(r){
    window._tontineCreation=false;
    if(btn){btn.disabled=false;btn.textContent="Créer le cycle";}
    if(r.error){showErr(r.error.message);return;}
    var tId=r.data.id;
    var inserts=membresData.map(function(m){return {tontine_id:tId,association_id:CA.id,membre_id:m.membre_id,nb_parts:m.nb_parts};});
    sb.from("tontine_membres").insert(inserts).then(function(ri){
      if(ri&&ri.error){showErr("Membres: "+ri.error.message);return;}
      fermerTontineModal();
      rTontine();
    });
  });
}

function fermerTontineModal(){
  window._tontineCreation=false;
  var m=E("tontine-modal");if(m)m.style.display="none";
}

function supprimerCycleBrouillon(tId){
  if(!confirm("Supprimer ce cycle de tontine ?\n\nLe cycle et tous ses membres seront supprimés définitivement.\nCette action est irréversible."))return;
  Promise.all([
    sb.from("tontine_membres").delete().eq("tontine_id",tId),
    sb.from("tontine_tirage").delete().eq("tontine_id",tId),
    sb.from("tontine_echanges").delete().eq("tontine_id",tId),
    sb.from("tontine_cotisations").delete().eq("tontine_id",tId),
  ]).then(function(){
    sb.from("tontines").delete().eq("id",tId).then(function(){
      var toast=document.createElement("div");
      toast.style.cssText="position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:var(--red);color:#fff;padding:12px 24px;border-radius:8px;z-index:9999;font-size:14px;font-weight:600";
      toast.textContent="Cycle supprimé";
      document.body.appendChild(toast);
      setTimeout(function(){toast.remove();},3000);
      rTontine();
    });
  }).catch(function(err){
    toastErr("Erreur lors de la suppression : "+(err.message||err));
  });
}

function finaliserTirage(tId, btn){
  if(!CA||!isAdmin()){toastErr("Permission refusée");return;}
  sb.from("tontines").update({statut:"en_negociation",date_tirage:td()}).eq("id",tId).then(function(){
    if(btn){btn.disabled=false;btn.textContent="🎲 Lancer le tirage";}
    // Notifier chaque membre de son mois de gain via WhatsApp
    sb.from("tontine_tirage").select("*").eq("tontine_id",tId).eq("association_id",CA.id).then(function(r){
      var sym2=getSym();
      (r.data||[]).forEach(function(slot){
        if(slot.membre_id && slot.mois_calendrier){
          notifierWATontine(slot.membre_id, tMoisStr(slot.mois_calendrier), slot.montant_gain||0, sym2);
          notifierEmailTontine(slot.membre_id, tMoisStr(slot.mois_calendrier), slot.montant_gain||0, sym2);
        }
      });
    });
    // Afficher le résultat du tirage : rTontineCalendrier() seul ne fait rien si la page calendrier n'est pas visible
    window._tontineId=tId;
    toastOk("🎲 Tirage effectué — voici le calendrier");
    G('tontine-calendrier');
  });
}

function lancerTirage(tId, btn){
  if(!confirm("Lancer le tirage pour ce cycle ?\nLes membres pourront ensuite négocier les échanges."))return;
  if(btn){btn.disabled=true;btn.textContent="Tirage en cours…";}
  sb.from("tontine_membres").select("*").eq("tontine_id",tId).then(function(r){
    var membres=r.data||[];
    sb.from("tontines").select("*").eq("id",tId).eq("association_id",CA.id).maybeSingle().then(function(rt){
      var t=rt?rt.data:null;
      if(!t){if(btn){btn.disabled=false;btn.textContent="\ud83c\udfb2 Lancer le tirage";}alert("Cycle introuvable.");return;}
      // Enrichir avec noms
      membres.forEach(function(m){
        var mb=MC.find(function(x){return x.id===m.membre_id;});
        m._nom=mb?mb.prenom+" "+mb.nom:"";
      });
      var slots=genererTirage(tId,membres,t.montant_part,t.mois_debut,t.annee_debut,t.methode_calcul||'fixe',t.duree_mois||12);
      // Supprimer ancien tirage si existe
      sb.from("tontine_tirage").delete().eq("tontine_id",tId).then(function(){
        // Try with all columns first
        var tryInsert=function(slotData, attempt){
          sb.from("tontine_tirage").insert(slotData).then(function(ri){
            if(ri&&ri.error){
              if(attempt===1){
                // Retry without collecte_mois and surplus_fond
                var s2=slotData.map(function(s){
                  var r={tontine_id:s.tontine_id,association_id:s.association_id,mois_num:s.mois_num,mois_calendrier:s.mois_calendrier,membre_id:s.membre_id};
                  if(s.nb_parts_ce_mois!==undefined)r.nb_parts_ce_mois=s.nb_parts_ce_mois;
                  if(s.montant_gain!==undefined)r.montant_gain=s.montant_gain;
                  if(s.est_mois_trim!==undefined)r.est_mois_trim=s.est_mois_trim;
                  return r;
                });
                tryInsert(s2,2);
              } else if(attempt===2){
                // Retry with absolute minimum
                var s3=slotData.map(function(s){return {
                  tontine_id:s.tontine_id,association_id:s.association_id,
                  mois_num:s.mois_num,mois_calendrier:s.mois_calendrier,membre_id:s.membre_id
                };});
                tryInsert(s3,3);
              } else {
                alert("Erreur lors du tirage : "+ri.error.message);
                if(btn){btn.disabled=false;btn.textContent="🎲 Lancer le tirage";}
              }
            } else {
              finaliserTirage(tId,btn);
            }
          });
        };
        tryInsert(slots,1);
      });
    });
  });
}

// ── Tirage déjà fait par l'association : saisie manuelle de l'ordre des bénéficiaires ──
// Tous les cas : les deux méthodes (le nombre prévu par mois n'est qu'un repère), ordre complet ou partiel
// (« Compléter au hasard »), cycle qui commence ou déjà commencé avant Nkap (mois passés marqués réglés),
// demi-parts : chaque bénéficiaire d'un mois porte sa fraction de part (½, 1, 1½…) et touche part × gain.
var _tm={};
function ouvrirTirageManuel(tId){
  if(!CA||!isAdmin()){toastErr("Permission refusée");return;}
  Promise.all([
    sb.from("tontines").select("*").eq("id",tId).eq("association_id",CA.id).maybeSingle(),
    sb.from("tontine_membres").select("*").eq("tontine_id",tId)
  ]).then(function(rs){
    var t=rs[0].data, membres=rs[1].data||[];
    if(!t){alert("Cycle introuvable.");return;}
    if(t.statut!=="brouillon"){alert("Ce cycle a déjà un tirage. Supprimez-le d'abord pour en saisir un autre.");return;}
    if(!membres.length){alert("Aucun membre dans ce cycle.");return;}
    membres.forEach(function(m){m.nb_parts=+m.nb_parts||0;var mb=MC.find(function(x){return x.id===m.membre_id;});m._nom=mb?mb.prenom+" "+mb.nom:"Membre";});
    var D=parseInt(t.duree_mois)||12;
    // parts gagnantes prévues chaque mois par la méthode du cycle : un repère, pas une obligation
    var prevus={};
    genererTirage(tId,membres,t.montant_part,t.mois_debut,t.annee_debut,t.methode_calcul||'fixe',D)
      .forEach(function(s){prevus[s.mois_num]=(prevus[s.mois_num]||0)+(+s.nb_parts_ce_mois||1);});
    _tm={t:t,D:D,membres:membres,prevus:prevus,place:{},gain:(+t.montant_part||0)*D,passes:0,notifier:true};
    for(var mo=1;mo<=D;mo++)_tm.place[mo]=[];
    var ov=E("tm-overlay");if(ov)ov.remove();
    ov=document.createElement("div");ov.id="tm-overlay";
    ov.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9000;display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;padding:24px 12px";
    document.body.appendChild(ov);
    tmRendre();
  });
}
var tmArr=function(x){return Math.round(x*100)/100;};
function tmNom(mid){var m=_tm.membres.find(function(x){return x.membre_id===mid;});return m?m._nom:"—";}
function tmRestant(mid){
  var m=_tm.membres.find(function(x){return x.membre_id===mid;});var n=0;
  for(var mo=1;mo<=_tm.D;mo++)_tm.place[mo].forEach(function(it){if(it.mid===mid)n+=it.part;});
  return tmArr((m?m.nb_parts:0)-n);
}
function tmPartsMois(mo){return tmArr(_tm.place[mo].reduce(function(s,it){return s+it.part;},0));}
function tmTotaux(){
  var N=tmArr(_tm.membres.reduce(function(s,m){return s+m.nb_parts;},0)),places=0;
  for(var mo=1;mo<=_tm.D;mo++)places+=tmPartsMois(mo);
  return {N:N,places:tmArr(places)};
}
function tmRendre(){
  var ov=E("tm-overlay");if(!ov)return;
  var t=_tm.t,sym=getSym(),tot=tmTotaux();
  var complet=tot.places===tot.N;
  var bt='border:1px solid var(--border);background:var(--bg2);color:var(--text);border-radius:4px;width:20px;height:20px;line-height:1;cursor:pointer;font-size:13px;padding:0';
  var lignes="";
  for(var mo=1;mo<=_tm.D;mo++){
    var ym=tMoisLabel(mo,t.mois_debut,t.annee_debut),pl=_tm.place[mo],prev=tmArr(_tm.prevus[mo]||0),pm=tmPartsMois(mo);
    var col=pm===prev?"var(--green)":(pm?"var(--orange)":"var(--text3)");
    var dispo=_tm.membres.filter(function(m){return tmRestant(m.membre_id)>0&&!pl.some(function(it){return it.mid===m.membre_id;});});
    lignes+='<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:9px 0;border-top:1px solid var(--border)">'+
      '<div style="width:118px;flex:none"><div style="font-weight:700;color:var(--text);font-size:13px">Mois '+mo+'</div>'+
      '<div style="font-size:11px;color:var(--text3)">'+tMoisStr(ym)+(mo<=_tm.passes?' · <span style="color:var(--green)">déjà réglé</span>':'')+'</div></div>'+
      '<div style="flex:1;min-width:180px;display:flex;flex-wrap:wrap;gap:6px;align-items:center">'+
      pl.map(function(it,i){return '<span style="display:inline-flex;align-items:center;gap:5px;background:var(--bg3);border:1px solid var(--border);border-radius:20px;padding:3px 6px 3px 10px;font-size:12px;color:var(--text)">'+esc(tmNom(it.mid))+
        ' <span style="color:var(--text3)">· '+txtParts(it.part)+' · '+tmArr(it.part*_tm.gain)+' '+sym+'</span>'+
        '<button onclick="tmPart('+mo+','+i+',-0.5)" title="Une demi-part de moins" style="'+bt+'">−</button>'+
        '<button onclick="tmPart('+mo+','+i+',0.5)" title="Une demi-part de plus" style="'+bt+'">+</button>'+
        '<button onclick="tmRetirer('+mo+','+i+')" title="Retirer" style="border:none;background:none;color:var(--red);cursor:pointer;font-size:14px;line-height:1">×</button></span>';}).join("")+
      (dispo.length?'<select onchange="tmAjouter('+mo+',this.value)" style="width:auto;font-size:12px;padding:4px 8px"><option value="">+ ajouter…</option>'+
        dispo.map(function(m){return '<option value="'+m.membre_id+'">'+esc(m._nom)+' ('+txtParts(tmRestant(m.membre_id))+' à placer)</option>';}).join("")+'</select>':'')+
      '</div>'+
      '<div style="flex:none;font-size:11px;color:'+col+'" title="Parts gagnantes prévues par la méthode du cycle (simple repère)">'+fmtParts(pm)+' / '+fmtParts(prev)+' part'+(prev>1?'s':'')+' prévue'+(prev>1?'s':'')+'</div>'+
      '</div>';
  }
  var restants=_tm.membres.filter(function(m){return tmRestant(m.membre_id)>0;});
  var optPasses='<option value="0">Aucun — le cycle commence avec Nkap</option>';
  for(var k=1;k<=_tm.D;k++)optPasses+='<option value="'+k+'"'+(_tm.passes===k?' selected':'')+'>Mois 1 à '+k+' (jusqu\'à '+tMoisStr(tMoisLabel(k,t.mois_debut,t.annee_debut))+')</option>';
  ov.innerHTML='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:16px;max-width:900px;width:100%;padding:24px">'+
    '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:6px">'+
    '<div><div style="font-family:\'DM Serif Display\',serif;font-size:22px;color:var(--text)">✍️ Saisir un tirage déjà fait</div>'+
    '<div style="font-size:13px;color:var(--text2);margin-top:4px">'+esc(t.nom)+' · '+txtParts(tot.N)+' · '+_tm.D+' mois · méthode '+((t.methode_calcul||'fixe')==='pot'?'Pot mensuel':'Gain fixe')+'</div></div>'+
    '<button onclick="tmFermer()" style="border:none;background:none;color:var(--text2);font-size:22px;cursor:pointer">✕</button></div>'+
    '<div style="font-size:12.5px;color:var(--text2);margin:10px 0 14px;line-height:1.5">Placez chaque bénéficiaire au mois décidé par l\'association, avec la part qu\'il gagne ce mois-là (− / + par demi-part). '+
    'Chaque membre doit gagner, sur le cycle, exactement ses parts. Le nombre « prévu » par mois est celui de la méthode du cycle : un repère, vous pouvez vous en écarter. Si seule une partie de l\'ordre est décidée, « Compléter au hasard » place le reste.</div>'+
    '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">'+
    (restants.length?restants.map(function(m){return '<span style="font-size:11px;padding:3px 9px;border-radius:20px;background:rgba(245,200,66,.12);color:var(--accent-ink)">'+esc(m._nom)+' : '+txtParts(tmRestant(m.membre_id))+' à placer</span>';}).join("")
      :'<span style="font-size:12px;color:var(--green);font-weight:600">✅ Toutes les parts sont placées</span>')+'</div>'+
    '<div style="border-bottom:1px solid var(--border)">'+lignes+'</div>'+
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-top:16px">'+
    '<div class="form-group" style="margin:0"><label>Gain pour une part entière ('+sym+')</label><input type="number" min="0" value="'+_tm.gain+'" onchange="_tm.gain=+this.value||0;tmRendre()"></div>'+
    '<div class="form-group" style="margin:0"><label>Mois déjà réglés avant Nkap</label><select onchange="_tm.passes=+this.value;tmRendre()">'+optPasses+'</select></div>'+
    '<label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text2);margin-top:22px"><input type="checkbox"'+(_tm.notifier?' checked':'')+' onchange="_tm.notifier=this.checked" style="width:auto"> Prévenir les membres de leur mois</label>'+
    '</div>'+
    (_tm.passes?'<div class="alert alert-info" style="margin-top:12px;font-size:12px">Le cycle a commencé avant Nkap : à l\'enregistrement, le tirage est verrouillé, les cotisations des mois 1 à '+_tm.passes+' sont marquées payées et les gains de ces mois marqués versés. Les mois suivants se gèrent normalement.</div>'
      :'<div style="font-size:12px;color:var(--text3);margin-top:10px">À l\'enregistrement, le tirage passe en négociation comme un tirage automatique : vous pourrez encore faire des échanges, puis verrouiller.</div>')+
    '<div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin-top:18px">'+
    '<button onclick="tmToutEffacer()" class="btn btn-secondary">Tout effacer</button>'+
    (complet?'':'<button onclick="tmCompleter()" class="btn btn-secondary">🎲 Compléter au hasard</button>')+
    '<button onclick="tmFermer()" class="btn btn-secondary">Annuler</button>'+
    '<button id="tm-enregistrer" onclick="tmEnregistrer()" class="btn btn-primary"'+(complet?'':' disabled title="Placez toutes les parts d\'abord"')+'>Enregistrer le tirage ('+fmtParts(tot.places)+'/'+fmtParts(tot.N)+')</button>'+
    '</div></div>';
}
// ajoute un bénéficiaire au mois : une part entière, ou la demi-part qui lui reste
function tmAjouter(mo,mid){
  if(!mid)return;
  var r=tmRestant(mid);if(r<=0){tmRendre();return;}
  var ex=_tm.place[mo].find(function(it){return it.mid===mid;});
  if(ex)ex.part=tmArr(ex.part+Math.min(1,r));else _tm.place[mo].push({mid:mid,part:Math.min(1,r)});
  tmRendre();
}
function tmPart(mo,i,delta){
  var it=_tm.place[mo][i];if(!it)return;
  if(delta>0&&tmRestant(it.mid)<delta)return toastWarn(tmNom(it.mid)+" n'a plus de part à placer.");
  it.part=tmArr(it.part+delta);
  if(it.part<=0)_tm.place[mo].splice(i,1);
  tmRendre();
}
function tmRetirer(mo,i){_tm.place[mo].splice(i,1);tmRendre();}
function tmToutEffacer(){if(!confirm("Effacer tous les bénéficiaires saisis ?"))return;for(var mo=1;mo<=_tm.D;mo++)_tm.place[mo]=[];tmRendre();}
function tmFermer(){var ov=E("tm-overlay");if(ov)ov.remove();_tm={};}
// place au hasard ce qui reste : parts entières puis demi-parts, d'abord jusqu'au nombre prévu de chaque mois, puis là où il y a le moins
function tmCompleter(){
  var pool=[];
  _tm.membres.forEach(function(m){var r=tmRestant(m.membre_id);while(r>=1){pool.push({mid:m.membre_id,part:1});r=tmArr(r-1);}if(r>0)pool.push({mid:m.membre_id,part:r});});
  for(var i=pool.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var x=pool[i];pool[i]=pool[j];pool[j]=x;}
  function placer(mo,maxPart){
    for(var k=0;k<pool.length;k++){
      if(_tm.place[mo].some(function(it){return it.mid===pool[k].mid;}))continue;
      if(maxPart!=null&&pool[k].part>maxPart+1e-9)continue;
      _tm.place[mo].push(pool.splice(k,1)[0]);return true;
    }
    return false;
  }
  for(var mo=1;mo<=_tm.D&&pool.length;mo++){
    while(tmPartsMois(mo)<(_tm.prevus[mo]||0)&&pool.length){if(!placer(mo,tmArr((_tm.prevus[mo]||0)-tmPartsMois(mo))))break;}
  }
  var garde=0;
  while(pool.length&&garde++<500){
    var ordre=[];for(var m2=1;m2<=_tm.D;m2++)ordre.push(m2);
    ordre.sort(function(a,b){return tmPartsMois(a)-tmPartsMois(b)||b-a;});
    var fait=false;for(var q=0;q<ordre.length&&!fait;q++)fait=placer(ordre[q],null);
    if(!fait){var it=pool.shift();var ex=_tm.place[_tm.D].find(function(y){return y.mid===it.mid;});if(ex)ex.part=tmArr(ex.part+it.part);else _tm.place[_tm.D].push(it);}
  }
  tmRendre();
}
// insertion des places du tirage, avec les mêmes replis de colonnes que le tirage automatique
function insererSlotsTirage(slots){
  return sb.from("tontine_tirage").insert(slots).then(function(r1){
    if(!r1||!r1.error)return r1;
    var s2=slots.map(function(s){return {tontine_id:s.tontine_id,association_id:s.association_id,mois_num:s.mois_num,mois_calendrier:s.mois_calendrier,membre_id:s.membre_id,nb_parts_ce_mois:s.nb_parts_ce_mois,montant_gain:s.montant_gain,est_mois_trim:s.est_mois_trim};});
    return sb.from("tontine_tirage").insert(s2).then(function(r2){
      if(!r2||!r2.error)return r2;
      return sb.from("tontine_tirage").insert(slots.map(function(s){return {tontine_id:s.tontine_id,association_id:s.association_id,mois_num:s.mois_num,mois_calendrier:s.mois_calendrier,membre_id:s.membre_id};}));
    });
  });
}
function tmEnregistrer(){
  var t=_tm.t,tot=tmTotaux(),tId=t.id;
  if(tot.places!==tot.N){alert("Placez toutes les parts avant d'enregistrer ("+fmtParts(tot.places)+"/"+fmtParts(tot.N)+").");return;}
  if(!(_tm.gain>0)){alert("Indiquez le gain pour une part entière.");return;}
  var passes=_tm.passes||0,notifier=_tm.notifier,gain=_tm.gain;
  if(passes&&!confirm("Le tirage sera enregistré et verrouillé.\n\nLes cotisations des mois 1 à "+passes+" seront marquées payées et les gains de ces mois marqués versés (situation d'avant Nkap).\n\nContinuer ?"))return;
  var btn=E("tm-enregistrer");if(btn){btn.disabled=true;btn.textContent="Enregistrement…";}
  var col=tot.N*(+t.montant_part||0),fond=0,slots=[],pot=(t.methode_calcul||'fixe')==='pot';
  for(var mo=1;mo<=_tm.D;mo++){
    var ym=tMoisLabel(mo,t.mois_debut,t.annee_debut),pl=_tm.place[mo];
    fond+=col-tmPartsMois(mo)*gain;
    pl.forEach(function(it,i){slots.push({tontine_id:tId,association_id:CA.id,mois_num:mo,mois_calendrier:ym,membre_id:it.mid,nb_parts_ce_mois:it.part,montant_gain:tmArr(it.part*gain),collecte_mois:col,surplus_fond:fond,est_mois_trim:pot&&i>0});});
  }
  function echec(msg){toastErr(msg);if(btn){btn.disabled=false;btn.textContent="Enregistrer le tirage";}}
  sb.from("tontine_tirage").delete().eq("tontine_id",tId).then(function(){
    return insererSlotsTirage(slots);
  }).then(function(ri){
    if(ri&&ri.error){echec("Erreur lors de l'enregistrement du tirage : "+ri.error.message);return;}
    if(!passes){
      tmFermer();
      if(notifier){finaliserTirage(tId,null);return;}
      sb.from("tontines").update({statut:"en_negociation",date_tirage:td()}).eq("id",tId).then(function(){window._tontineId=tId;toastOk("✍️ Tirage enregistré — voici le calendrier");G("tontine-calendrier");});
      return;
    }
    // cycle déjà commencé : verrouiller, générer les cotisations, marquer les mois passés réglés
    sb.from("tontines").update({statut:"verrouille",verrouille_par:CU.id,date_verrouillage:new Date().toISOString(),date_tirage:td()}).eq("id",tId)
      .then(function(){return genererCotisations(tId);})
      .then(function(){
        var moisPasses=[];for(var k=1;k<=passes;k++)moisPasses.push(k);
        var maintenant=new Date().toISOString();
        var majCot=moisPasses.map(function(k){
          return sb.from("tontine_cotisations").update({statut:"valide",date_paiement:tMoisLabel(k,t.mois_debut,t.annee_debut)+"-01",valide_par:CU.id,date_validation:maintenant})
            .eq("tontine_id",tId).eq("association_id",CA.id).eq("mois_num",k);
        });
        return Promise.all(majCot).then(function(){
          return sb.from("tontine_tirage").select("id,membre_id,mois_num,mois_calendrier,montant_gain").eq("tontine_id",tId).eq("association_id",CA.id).lte("mois_num",passes);
        }).then(function(rt){
          var dist=(rt.data||[]).map(function(s){var d=s.mois_calendrier+"-01";return {tontine_id:tId,association_id:CA.id,tirage_id:s.id,membre_id:s.membre_id,mois_calendrier:s.mois_calendrier,
            montant:s.montant_gain||gain,statut:"verse",verse_par:CU.id,date_versement:d,confirme_par_beneficiaire:true,date_confirmation:d+"T12:00:00Z",reunion_id:null};});
          return dist.length?sb.from("tontine_distributions").insert(dist):null;
        });
      })
      .then(function(rd){
        if(rd&&rd.error)toastErr("Tirage enregistré, mais les gains passés n'ont pas pu être marqués versés : "+rd.error.message);
        if(typeof appliquerHotesTontine==="function")appliquerHotesTontine();
        if(notifier){var sym2=getSym();slots.filter(function(s){return s.mois_num>passes;}).forEach(function(s){notifierWATontine(s.membre_id,tMoisStr(s.mois_calendrier),s.montant_gain,sym2);notifierEmailTontine(s.membre_id,tMoisStr(s.mois_calendrier),s.montant_gain,sym2);});}
        tmFermer();
        window._tontineId=tId;
        toastOk("✍️ Tirage enregistré et verrouillé — mois 1 à "+passes+" marqués réglés");
        G("tontine-calendrier");
      })
      .catch(function(e){echec("Erreur : "+(e&&e.message?e.message:e));});
  });
}

function verrouillerTirage(tId, btn){
  if(!confirm("Verrouiller le tirage définitivement ?\nPlus aucun échange membre ne sera possible (sauf échange exceptionnel admin)."))return;
  if(btn){btn.disabled=true;}
  sb.from("tontines").update({
    statut:"verrouille",
    verrouille_par:CU.id,
    date_verrouillage:new Date().toISOString()
  }).eq("id",tId).then(function(){
    genererCotisations(tId);
    // Mode "bénéficiaire tontine" : les réunions à venir sans hôte reçoivent le bénéficiaire du mois
    appliquerHotesTontine();
    // Le tirage verrouillé se consulte désormais dans l'espace Calendrier
    // (et les cotisations générées dans le module Cotisations), qu'on
    // clique "Verrouiller" depuis la liste des cycles ou depuis le
    // calendrier lui-même.
    window._tontineId=tId;
    G("tontine-calendrier");
  });
}

function genererCotisations(tId){
  if(!CA||!isAdmin()){toastErr("Permission refusée");return;}
  // Générer les lignes tontine_cotisations pour tous les membres, sur toute la durée du cycle
  // (renvoie une promesse : la saisie d'un tirage déjà fait attend la fin pour marquer les mois déjà réglés)
  return sb.from("tontines").select("*").eq("id",tId).eq("association_id",CA.id).maybeSingle().then(function(rt){
    var t=rt.data;
    return sb.from("tontine_membres").select("*").eq("tontine_id",tId).then(function(rm){
      var membres=rm.data||[];
      var inserts=[];
      for(var mois=1;mois<=(parseInt(t.duree_mois)||12);mois++){
        var ym=tMoisLabel(mois,t.mois_debut,t.annee_debut);
        membres.forEach(function(m){
          inserts.push({
            tontine_id:tId,association_id:CA.id,
            membre_id:m.membre_id,
            mois_calendrier:ym,mois_num:mois,
            nb_parts:m.nb_parts,
            montant_du:m.nb_parts*t.montant_part,
            statut:"en_attente"
          });
        });
      }
      return sb.from("tontine_cotisations").insert(inserts).then(function(){
        return sb.from("tontines").update({statut:"en_cours"}).eq("id",tId);
      });
    });
  });
}

// ── Calendrier ────────────────────────────────────────────────────
function supprimerTirage(tId){
  if(!CA||!isAdmin()){toastErr("Permission refusée");return;}
  sb.from("tontines").select("statut").eq("id",tId).eq("association_id",CA.id).maybeSingle().then(function(r){
    var t=r.data;
    if(!t){alert("Cycle introuvable.");return;}
    if(t.statut==="verrouille"||t.statut==="en_cours"||t.statut==="termine"){
      alert("Ce tirage est verrouillé ou en cours. Impossible de le supprimer.");
      return;
    }
    if(!confirm("⚠️ Supprimer le tirage de ce cycle ?\n\nTous les slots du tirage seront effacés.\nLes membres et le cycle lui-même seront conservés.\nVous pourrez relancer un nouveau tirage."))return;
    if(!confirm("Dernière confirmation : supprimer définitivement ce tirage ?"))return;

    // Supprimer tirage + échanges liés
    Promise.all([
      sb.from("tontine_tirage").delete().eq("tontine_id",tId),
      sb.from("tontine_echanges").delete().eq("tontine_id",tId),
      sb.from("tontine_cotisations").delete().eq("tontine_id",tId),
    ]).then(function(){
      // Repasser le cycle en brouillon
      sb.from("tontines").update({statut:"brouillon",date_tirage:null,verrouille_par:null,date_verrouillage:null}).eq("id",tId).then(function(){
        // Toast
        var toast=document.createElement("div");
        toast.style.cssText="position:fixed;top:24px;left:50%;transform:translateX(-50%);background:var(--red);color:#fff;padding:12px 24px;border-radius:10px;font-size:14px;font-weight:700;z-index:9999;box-shadow:0 8px 24px rgba(0,0,0,.3)";
        toast.textContent="🗑 Tirage supprimé — cycle remis en brouillon";
        document.body.appendChild(toast);
        setTimeout(function(){toast.remove();},3000);
        G("tontine");
      });
    }).catch(function(err){
      toastErr("Erreur lors de la suppression : "+(err.message||err));
    });
  });
}

function rTontineCalendrier(){
  var el=E("tontine-cal-content");if(!el)return;
  var tId=window._tontineId;
  if(!tId){el.innerHTML='<div class="empty">Sélectionnez un cycle depuis la page Tontine</div>';return;}
  el.innerHTML='<div class="empty">Chargement…</div>';

  Promise.all([
    sb.from("tontines").select("*").eq("id",tId).eq("association_id",CA.id).maybeSingle(),
    sb.from("tontine_tirage").select("*").eq("tontine_id",tId).order("mois_num",{ascending:true}),
    sb.from("tontine_membres").select("*").eq("tontine_id",tId),
    sb.from("tontine_echanges").select("*").eq("tontine_id",tId),
    sb.from("reunions").select("id,date_reunion,date_a_confirmer,titre").eq("association_id",CA.id).order("date_reunion",{ascending:true}),
  ]).then(function(rs){
    var t=rs[0].data,slots=rs[1].data||[],mbrs=rs[2].data||[],echanges=rs[3].data||[],reuns=rs[4].data||[];
    if(!t){el.innerHTML='<div class="empty">Cycle introuvable</div>';return;}
    if(t.methode_calcul==="enchere"){rTontineEncheres(el,t,slots,mbrs,reuns);return;}
    var sym=(CA&&CA.devise)?({EUR:"€",USD:"$",GBP:"£",XAF:"FCFA",XOF:"CFA"}[CA.devise]||CA.devise):"€";
    var N=mbrs.reduce(function(s,m){return s+(+m.nb_parts||0);},0);

    var h='<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;flex-wrap:wrap;gap:12px">'+
      '<div><div style="font-family:\'DM Serif Display\',serif;font-size:20px;color:var(--text)">📅 '+esc(t.nom)+' '+tStatutBadge(t.statut)+'</div>'+
      '<div style="font-size:13px;color:var(--text2);margin-top:4px">'+N+' parts · '+t.montant_part+' '+sym+'/part/mois · Pot mensuel : '+(N*t.montant_part)+' '+sym+'</div>'+
      '</div>'+
      '<div style="display:flex;gap:8px">'+
      (t.statut==="en_negociation"?'<button onclick="verrouillerTirage(\''+tId+'\',this)" class="btn btn-secondary" style="border-color:var(--green);color:var(--green)">🔒 Verrouiller le tirage</button>':'')+
      (t.statut==="en_negociation"?'<button onclick="supprimerTirage(\''+tId+'\')" class="btn btn-danger btn-sm">🗑 Supprimer le tirage</button>':'')+
      (t.statut==="brouillon"&&slots.length?'<button onclick="supprimerTirage(\''+tId+'\')" class="btn btn-danger btn-sm">🗑 Supprimer le tirage</button>':'')+
      '</div>'+
      '</div>';

    if(!slots.length){
      // Show member list and launch button so user can act from calendar page
      var memH='<div class="card" style="text-align:center;padding:32px 24px">'+
        '<div style="font-size:32px;margin-bottom:12px">🎲</div>'+
        '<div style="font-size:16px;font-weight:600;color:var(--text);margin-bottom:8px">Le tirage n\'a pas encore été lancé</div>'+
        '<div style="font-size:13px;color:var(--text2);margin-bottom:20px">'+mbrs.length+' membre(s) · '+N+' parts au total</div>'+
        (t.statut==="brouillon"?'<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button onclick="lancerTirage(\''+tId+'\',this)" class="btn btn-primary">🎲 Lancer le tirage</button>'+
          '<button onclick="ouvrirTirageManuel(\''+tId+'\')" class="btn btn-secondary">✍️ Saisir un tirage déjà fait</button></div>':'')+
        '</div>';
      // Member list
      if(mbrs.length){
        memH+='<div class="card"><div class="card-title">👥 Membres du cycle</div>'+
          '<div style="display:flex;flex-direction:column;gap:8px">';
        mbrs.forEach(function(mb){
          var m2=MC.find(function(x){return x.id===mb.membre_id;});
          var nom=m2?m2.prenom+" "+m2.nom:"Membre inconnu";
          memH+='<div style="display:flex;align-items:center;gap:10px;padding:8px;background:var(--bg3);border-radius:8px">'+
            avEl(mb.membre_id)+
            '<span style="font-size:13px;font-weight:500;flex:1">'+nom+'</span>'+
            '<span style="font-size:12px;color:var(--text3)">'+txtParts(mb.nb_parts)+' · '+
            '<strong style="color:var(--accent-ink)">'+(mb.nb_parts*t.montant_part)+' '+sym+'/mois</strong></span>'+
            '</div>';
        });
        memH+='</div></div>';
      }
      h+=memH;
      el.innerHTML=h;return;
    }

    // Regrouper par mois
    var parMois={};
    slots.forEach(function(s){
      if(!parMois[s.mois_num])parMois[s.mois_num]={mois_num:s.mois_num,mois_cal:s.mois_calendrier,est_trim:s.est_mois_trim,gagnants:[]};
      var mb=MC.find(function(x){return x.id===s.membre_id;});
      parMois[s.mois_num].gagnants.push({slot_id:s.id,membre_id:s.membre_id,nom:mb?mb.prenom+" "+mb.nom:"?",parts:s.nb_parts_ce_mois,gain:s.montant_gain});
    });

    // Trouver la réunion correspondant à chaque mois (même mois/année)
    function reunDuMois(moisCal){
      // moisCal = "YYYY-MM"
      return reuns.find(function(r){
        return r.date_reunion && r.date_reunion.slice(0,7)===moisCal;
      })||null;
    }

    h+='<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px">';
    for(var mois=1;mois<=(parseInt(t.duree_mois)||12);mois++){ // toute la durée du cycle
      var m=parMois[mois];if(!m)continue;
      var isTrim=m.est_trim;
      var now=new Date(),ymNow=(now.getFullYear()+"-"+(now.getMonth()<9?"0":"")+(now.getMonth()+1));
      var isPast=m.mois_cal<ymNow, isCurrent=m.mois_cal===ymNow;
      var borderCol=isTrim?"var(--accent)":"var(--border)";
      var bgCol=isCurrent?"rgba(26,158,122,.06)":"var(--bg2)";
      var reun=reunDuMois(m.mois_cal);

      h+='<div style="background:'+bgCol+';border:1px solid '+borderCol+';border-radius:12px;padding:14px;'+(isCurrent?"box-shadow:0 0 0 2px rgba(26,158,122,.2)":"")+'">'+
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">'+
        '<div>'+
        '<div style="font-size:14px;font-weight:700;color:var(--text)">'+tMoisStr(m.mois_cal)+'</div>'+
        (reun?'<div style="font-size:11px;color:var(--green);margin-top:2px">📅 Réunion '+(reun.date_a_confirmer?'· date à confirmer':'le '+fdD(reun.date_reunion))+'</div>':'<div style="font-size:11px;color:var(--text3);margin-top:2px">📅 Pas de réunion planifiée</div>')+
        '</div>'+
        (isPast?'<span style="font-size:10px;color:var(--green)">✓</span>':'')+
        (isCurrent?'<span style="font-size:10px;color:var(--accent-ink);font-weight:600">En cours</span>':'')+
        '</div>'+
        m.gagnants.map(function(g){
          return '<div style="display:flex;align-items:center;gap:8px;padding:7px;background:var(--bg3);border-radius:8px;margin-bottom:6px">'+
            avEl(g.membre_id)+
            '<div style="flex:1;min-width:0">'+
            '<div style="font-size:12px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(g.nom)+'</div>'+
            '<div style="font-size:10px;color:var(--text3)">'+g.parts+' part(s) → <strong style="color:var(--accent-ink)">'+g.gain+' '+sym+'</strong></div>'+
            '</div>'+
            (t.statut!=="brouillon"&&t.statut!=="termine"?
            '<button onclick="ouvrirEchange(\''+tId+'\',\''+g.slot_id+'\',\''+g.membre_id+'\',\''+escJs(g.nom)+'\',\''+t.statut+'\')" '+
            'style="background:none;border:1px solid var(--border);border-radius:5px;padding:2px 7px;font-size:10px;cursor:pointer;color:var(--text2)" title="Échanger">⇄</button>':'')+
            '</div>';
        }).join("")+
        '</div>';
    }
    h+='</div>';

    // Échanges en attente
    var enAttente=echanges.filter(function(e){return e.statut==="en_attente";});
    if(enAttente.length){
      h+='<div class="card" style="margin-top:20px;border-color:rgba(26,158,122,.3)">'+
        '<div class="card-title">🔀 Échanges en attente ('+enAttente.length+')</div>'+
        enAttente.map(function(e){
          var d=MC.find(function(x){return x.id===e.demandeur_id;});
          var a=MC.find(function(x){return x.id===e.accepteur_id;});
          return '<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border);font-size:13px;flex-wrap:wrap">'+
            '<div style="flex:1">'+(d?d.prenom+" "+d.nom:"?")+' → '+(a?a.prenom+" "+a.nom:"?")+
            (e.raison?' <em style="color:var(--text3);font-size:11px">'+esc(e.raison)+'</em>':'')+
            '</div>'+
            '<div style="display:flex;gap:6px">'+
            '<button onclick="repondreEchange(\''+e.id+'\',\'accepte\')" class="btn btn-sm" style="background:var(--green);color:#0a0a0a;border:none;padding:5px 12px">✓ Accepter</button>'+
            '<button onclick="repondreEchange(\''+e.id+'\',\'refuse\')" class="btn btn-sm" style="background:none;border:1px solid rgba(244,100,95,.4);color:var(--red);padding:5px 10px">✗ Refuser</button>'+
            '</div></div>';
        }).join("")+
        '</div>';
    }

    el.innerHTML=h;
  });
}

function ouvrirEchange(tId, slotId, membreId, nomMembre, statut, fromMembre){
  var now=new Date(),ymNow=(now.getFullYear()+"-"+(now.getMonth()<9?"0":"")+(now.getMonth()+1));
  sb.from("tontine_tirage").select("*").eq("tontine_id",tId).order("mois_num",{ascending:true}).then(function(r){
    var slots=r.data||[];
    // Charger les membres si MC vide (cas espace membre)
    var getMembres=(MC&&MC.length>0)
      ? Promise.resolve(MC)
      : sb.from("membres").select("*").eq("association_id",CA.id).then(function(rm){return rm.data||[];});
    getMembres.then(function(localMC){
    function findMb(id){return localMC.find(function(x){return x.id===id;})||null;}
    var _monS=slots.find(function(s){return s.id===slotId;});
    var _maTaille=_monS?_tailleSlot(_monS):1;
    var nbAutreTaille=0;
    var disponibles=slots.filter(function(s){
      if(s.id===slotId)return false;
      if(fromMembre&&s.mois_calendrier<ymNow)return false;
      // Échange seulement entre mois de même taille (½ ↔ ½, 1 ↔ 1) : le gain
      // reste attaché au mois, sinon un ½ part toucherait un gain entier.
      if(_tailleSlot(s)!==_maTaille){nbAutreTaille++;return false;}
      return true;
    });
    var overlay=document.createElement("div");
    overlay.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px";
    overlay.id="echange-overlay";
    var estExcep=(statut==="verrouille"||statut==="en_cours")&&!fromMembre;
    var sym=(CA&&CA.devise)?({EUR:"€",USD:"$",GBP:"£",XAF:"FCFA",XOF:"CFA"}[CA.devise]||CA.devise):"€";
    var monSlot=slots.find(function(s){return s.id===slotId;});
    var monMois=monSlot?tMoisStr(monSlot.mois_calendrier):"?";
    var titre=fromMembre?"🔀 Proposer un échange":"⇄ Échange admin";
    var sousTitre=fromMembre
      ?"Votre mois : <strong>"+monMois+"</strong> — L'autre membre devra accepter."
      :"Cédé par : <strong>"+nomMembre+"</strong>"+(estExcep?" (exceptionnel)":"")+" — Swap immédiat.";

    var slotsHtml=disponibles.length===0
      ?'<div style="text-align:center;padding:20px;color:var(--text3);font-size:13px">Aucun autre mois disponible.</div>'
      :disponibles.map(function(s){
        var mb=findMb(s.membre_id);
        var isPast=s.mois_calendrier<ymNow;
        return '<label style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:var(--bg3);border-radius:8px;cursor:pointer;border:2px solid transparent;transition:.1s" class="slot-label">'+
          '<input type="radio" name="echange-slot" value="'+s.id+':'+s.membre_id+'" style="accent-color:var(--accent)">'+
          avEl(s.membre_id)+
          '<div style="flex:1"><div style="font-size:13px;font-weight:600;color:var(--text)">'+tMoisStr(s.mois_calendrier)+(isPast?' <span style="font-size:10px;color:var(--text3)">(passé)</span>':'')+' </div>'+
          '<div style="font-size:11px;color:var(--text3)">'+(mb?mb.prenom+" "+mb.nom:"?")+' · '+s.montant_gain+' '+sym+'</div></div>'+
          '</label>';
      }).join("");

    overlay.innerHTML=
      '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:28px;max-width:480px;width:100%;max-height:85vh;overflow-y:auto">'+
      '<div style="font-size:16px;font-weight:700;margin-bottom:6px;color:var(--text)">'+titre+'</div>'+
      '<div style="font-size:13px;color:var(--text2);margin-bottom:14px">'+sousTitre+'</div>'+
      (nbAutreTaille?'<div style="font-size:12px;color:var(--text3);background:var(--bg3);border-radius:8px;padding:8px 10px;margin-bottom:12px">ℹ️ Seuls les mois de même taille ('+txtParts(_maTaille)+') sont proposés : un échange entre ½ part et part entière fausserait les gains.</div>':'')+
      ((estExcep||fromMembre)?'<div style="margin-bottom:12px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Raison '+(estExcep?'(obligatoire)':'(optionnel)')+'</label><textarea id="echange-raison" style="width:100%;height:52px;font-size:12px;background:var(--bg3);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:6px" placeholder="Ex: Je serai absent ce mois-là…"></textarea></div>':'')+
      '<div style="margin-bottom:16px"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:8px">Choisissez le mois à obtenir en échange :</label>'+
      '<div style="display:flex;flex-direction:column;gap:6px;max-height:260px;overflow-y:auto" id="slots-list">'+
      slotsHtml+
      '</div></div>'+
      '<div style="display:flex;gap:10px">'+
      '<button id="btn-confirm-echange" style="flex:1;background:var(--accent);color:var(--on-accent);border:none;border-radius:8px;padding:11px;font-size:14px;font-weight:700;cursor:pointer">'+
      (fromMembre?"Envoyer la demande":"Confirmer l'échange")+'</button>'+
      '<button id="btn-cancel-echange" style="background:none;border:1px solid var(--border);color:var(--text2);border-radius:8px;padding:11px 16px;font-size:13px;cursor:pointer">Annuler</button>'+
      '</div></div>';

    document.body.appendChild(overlay);
    overlay.addEventListener("click",function(e){if(e.target===overlay)overlay.remove();});

    // Event listeners propres (pas de inline onclick)
    overlay.querySelector("#btn-cancel-echange").addEventListener("click",function(){overlay.remove();});
    overlay.querySelector("#btn-confirm-echange").addEventListener("click",function(){
      soumettrEchange(tId,slotId,membreId,statut,fromMembre);
    });
    // Highlight slot sélectionné
    overlay.querySelectorAll(".slot-label").forEach(function(lbl){
      lbl.addEventListener("click",function(){
        overlay.querySelectorAll(".slot-label").forEach(function(l){l.style.borderColor="transparent";});
        lbl.style.borderColor="var(--accent)";
      });
    }); // fin getMembres.then
    });
  });
}

// Taille d'un mois de gain (½, 1…) — les anciens tirages sans valeur valent 1 part
function _tailleSlot(s){return Math.round((s&&s.nb_parts_ce_mois!=null?+s.nb_parts_ce_mois:1)*100)/100;}
// Vérifie que deux mois ont la même taille avant de les échanger
function _verifTailleEchange(slotA,slotB){
  return sb.from("tontine_tirage").select("id,nb_parts_ce_mois").in("id",[slotA,slotB]).then(function(r){
    var d=r.data||[];
    var a=d.find(function(x){return x.id===slotA;}),b=d.find(function(x){return x.id===slotB;});
    if(!a||!b)throw new Error("Mois introuvable.");
    if(_tailleSlot(a)!==_tailleSlot(b))throw new Error("Échange impossible : "+txtParts(_tailleSlot(a))+" contre "+txtParts(_tailleSlot(b))+". On ne peut échanger qu'entre mois de même taille (½ ↔ ½, 1 ↔ 1).");
  });
}
function soumettrEchange(tId, slotDemandeur, membreDemandeur, statut, fromMembre){
  var sel=document.querySelector('input[name="echange-slot"]:checked');
  if(!sel){alert("Sélectionnez un slot à échanger");return;}
  var parts=sel.value.split(":");
  var slotAccepteur=parts[0], membreAccepteur=parts[1];
  if(!soumettrEchange._ok){
    _verifTailleEchange(slotDemandeur,slotAccepteur).then(function(){
      soumettrEchange._ok=true;
      try{soumettrEchange(tId,slotDemandeur,membreDemandeur,statut,fromMembre);}finally{soumettrEchange._ok=false;}
    }).catch(function(e){alert(e.message||String(e));});
    return;
  }
  var raison="";
  var rEl=E("echange-raison");if(rEl)raison=rEl.value.trim();
  var estExcep=statut==="verrouille"||statut==="en_cours";
  if(estExcep&&!fromMembre&&!raison){alert("La raison est obligatoire pour un échange exceptionnel");return;}

  if(!fromMembre){
    // Admin → swap direct sans validation (peu importe le statut)
    Promise.all([
      sb.from("tontine_tirage").update({membre_id:membreAccepteur}).eq("id",slotDemandeur),
      sb.from("tontine_tirage").update({membre_id:membreDemandeur}).eq("id",slotAccepteur),
    ]).then(function(){
      sb.from("tontine_echanges").insert({
        tontine_id:tId,association_id:CA.id,
        demandeur_id:membreDemandeur,accepteur_id:membreAccepteur,
        tirage_demandeur:slotDemandeur,tirage_accepteur:slotAccepteur,
        type:estExcep?"exceptionnel":"negociation",
        statut:"accepte",raison:raison||null,fait_par:CU.id
      }).then(function(){
        var o=E("echange-overlay");if(o)o.remove();
        // Prévenir les deux membres (e-mail ; notification push envoyée par la base)
        Promise.all([
          sb.from('tontine_tirage').select('mois_calendrier').eq('id',slotDemandeur).maybeSingle(),
          sb.from('tontine_tirage').select('mois_calendrier').eq('id',slotAccepteur).maybeSingle(),
          sb.from('tontines').select('nom').eq('id',tId).maybeSingle()
        ]).then(function(rs){
          // après l'échange, chaque créneau porte l'autre membre : le demandeur a maintenant le mois du créneau accepteur
          var mD=rs[0].data?tMoisStr(rs[0].data.mois_calendrier):'',mA=rs[1].data?tMoisStr(rs[1].data.mois_calendrier):'',nt=rs[2].data&&rs[2].data.nom;
          if(typeof notifierEmailTourChange==="function"){
            notifierEmailTourChange(membreDemandeur,mD,mA,raison,nt);
            notifierEmailTourChange(membreAccepteur,mA,mD,raison,nt);
          }
        });
        // Toast confirmation
        var toast=document.createElement("div");
        toast.style.cssText="position:fixed;top:24px;left:50%;transform:translateX(-50%);background:#2D7A4F;color:#fff;padding:12px 24px;border-radius:10px;font-size:14px;font-weight:700;z-index:9999";
        toast.textContent="✅ Échange effectué";
        document.body.appendChild(toast);
        setTimeout(function(){toast.remove();},3000);
        rTontineCalendrier();
      });
    });
  } else {
    // Échange membre → créer demande en attente + notifier l'accepteur
    sb.from("tontine_echanges").insert({
      tontine_id:tId,association_id:CA.id,
      demandeur_id:membreDemandeur,accepteur_id:membreAccepteur,
      tirage_demandeur:slotDemandeur,tirage_accepteur:slotAccepteur,
      type:"negociation",statut:"en_attente",raison:raison||null,fait_par:CU.id
    }).then(function(r){
      if(r.error){alert("Erreur : "+r.error.message);return;}
      var o=E("echange-overlay");if(o)o.remove();
      // Notifier l'accepteur par email
      var mbDem=MC.find(function(x){return x.id===membreDemandeur;});
      var nomDem=mbDem?mbDem.prenom+' '+mbDem.nom:'Un membre';
      // Récupérer les mois des deux slots
      Promise.all([
        sb.from('tontine_tirage').select('mois_calendrier').eq('id',slotDemandeur).maybeSingle(),
        sb.from('tontine_tirage').select('mois_calendrier').eq('id',slotAccepteur).maybeSingle()
      ]).then(function(rs){
        var moisDem=rs[0].data?tMoisStr(rs[0].data.mois_calendrier):'';
        var moisAcc=rs[1].data?tMoisStr(rs[1].data.mois_calendrier):'';
        notifierEmailEchangeRecu(membreAccepteur, nomDem, moisDem, moisAcc, raison);
      });
      // Toast confirmation
      var toast=document.createElement("div");
      toast.style.cssText="position:fixed;top:24px;left:50%;transform:translateX(-50%);background:#2D7A4F;color:#fff;padding:12px 24px;border-radius:10px;font-size:14px;font-weight:700;z-index:9999";
      toast.textContent="✅ Demande envoyée — l'autre membre doit accepter";
      document.body.appendChild(toast);
      setTimeout(function(){toast.remove();},4000);
      // Recharger selon contexte
      if(fromMembre){
        if(typeof chargeMembrePortal==="function"&&typeof CU!=="undefined"&&CU)chargeMembrePortal({email:CU.email});
      } else {
        rTontineCalendrier();
      }
    });
  }
}

function repondreEchange(eId, decision){
  if(decision==='accepte'){
    // Récupérer les détails de l'échange pour faire le swap
    sb.from('tontine_echanges').select('*').eq('id',eId).maybeSingle().then(function(r){
      var e=r.data;if(!e)return;
      _verifTailleEchange(e.tirage_demandeur,e.tirage_accepteur).then(function(){
      Promise.all([
        sb.from('tontine_tirage').select('membre_id').eq('id',e.tirage_demandeur).maybeSingle(),
        sb.from('tontine_tirage').select('membre_id').eq('id',e.tirage_accepteur).maybeSingle()
      ]).then(function(rs){
        var mD=rs[0].data&&rs[0].data.membre_id;
        var mA=rs[1].data&&rs[1].data.membre_id;
        if(!mD||!mA)return;
        Promise.all([
          sb.from('tontine_tirage').update({membre_id:mA}).eq('id',e.tirage_demandeur),
          sb.from('tontine_tirage').update({membre_id:mD}).eq('id',e.tirage_accepteur),
          sb.from('tontine_echanges').update({statut:'accepte'}).eq('id',eId)
        ]).then(function(){
          rTontineCalendrier();
          // Notifier le membre demandeur
          if(window._envoyerNotifLocale)window._envoyerNotifLocale('✅ Échange accepté','Votre demande d\'échange de mois a été acceptée.','nkap-echange-ok');
        });
      });
      }).catch(function(err){alert(err.message||String(err));});
    });
  } else {
    sb.from('tontine_echanges').update({statut:decision}).eq('id',eId).then(function(){
      rTontineCalendrier();
    });
  }
}

// ── Cotisations Tontine ───────────────────────────────────────────
function rTontineCotisations(){
  var el=E("tontine-cot-content");if(!el)return;
  var tId=window._tontineId;
  if(!tId){el.innerHTML='<div class="empty">Sélectionnez un cycle depuis la page Tontine</div>';return;}
  el.innerHTML='<div class="empty">Chargement…</div>';

  var moisNow=new Date().getFullYear()+"-"+(new Date().getMonth()<9?"0":"")+(new Date().getMonth()+1);
  window._tCotMois=window._tCotMois||moisNow;

  Promise.all([
    sb.from("tontines").select("*").eq("id",tId).eq("association_id",CA.id).maybeSingle(),
    sb.from("tontine_cotisations").select("*").eq("tontine_id",tId).eq("mois_calendrier",window._tCotMois).order("membre_id"),
    sb.from("tontine_cotisations").select("mois_calendrier").eq("tontine_id",tId),
  ]).then(function(rs){
    var t=rs[0].data,cots=rs[1].data||[];
    var tousMois=[...new Set((rs[2].data||[]).map(function(c){return c.mois_calendrier;}))].sort();
    var sym=(CA&&CA.devise)?({EUR:"€",USD:"$",GBP:"£",XAF:"FCFA",XOF:"CFA"}[CA.devise]||CA.devise):"€";
    if(!t){el.innerHTML='<div class="empty">Cycle introuvable</div>';return;}

    var totDu=cots.reduce(function(s,c){return s+(+c.montant_du);},0);
    var totPaye=cots.filter(function(c){return c.statut==="valide";}).reduce(function(s,c){return s+(+c.montant_du);},0);
    var pct=totDu>0?Math.round(totPaye/totDu*100):0;

    var h='<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;flex-wrap:wrap;gap:12px">'+
      '<div><div style="font-family:\'DM Serif Display\',serif;font-size:20px;color:var(--text)">💳 Cotisations — '+esc(t.nom)+'</div></div>'+
      '<div style="display:flex;gap:6px;flex-wrap:wrap">'+
      tousMois.map(function(m){
        var act=m===window._tCotMois;
        return '<button onclick="window._tCotMois=\''+m+'\';rTontineCotisations()" '+
          'style="padding:5px 12px;border-radius:20px;font-size:12px;font-weight:600;cursor:pointer;border:1px solid '+(act?"var(--accent)":"var(--border)")+';background:'+(act?"rgba(26,158,122,.15)":"var(--bg3)")+';color:'+(act?"var(--accent-ink)":"var(--text2)")+'">'+tMoisStr(m)+'</button>';
      }).join("")+
      '</div></div>'+

      // Stats mois
      '<div class="sg" style="margin-bottom:16px">'+
      '<div class="stat-card green"><div class="stat-label">Collecté</div><div class="stat-val">'+totPaye+' '+sym+'</div></div>'+
      '<div class="stat-card yellow"><div class="stat-label">Attendu</div><div class="stat-val">'+totDu+' '+sym+'</div></div>'+
      '<div class="stat-card '+(pct>=100?"green":"red")+'"><div class="stat-label">Taux</div><div class="stat-val">'+pct+'%</div></div>'+
      '<div class="stat-card '+(pct>=100?"green":"yellow")+'"><div class="stat-label">Distribution</div><div class="stat-val" style="font-size:14px">'+(pct>=100?"🟢 Débloquée":"🔴 Bloquée")+'</div></div>'+
      '</div>'+

      // Barre progression
      '<div class="card" style="margin-bottom:16px">'+
      '<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text2);margin-bottom:6px"><span>Progression des cotisations</span><span>'+totPaye+' / '+totDu+' '+sym+'</span></div>'+
      '<div class="progress-bar-container" style="height:12px"><div class="progress-bar" style="width:'+pct+'%;background:'+(pct>=100?"var(--green)":"var(--accent)")+'"></div></div>'+
      '</div>'+

      // Table des cotisations
      '<div class="card"><div class="card-title">Cotisations de '+tMoisStr(window._tCotMois)+'</div>'+
      '<div class="table-wrap"><table><thead><tr>'+
      '<th>Membre</th><th>Parts</th><th>Montant dû</th><th>Date</th><th>Statut</th><th>Action</th>'+
      '</tr></thead><tbody>';

    cots.forEach(function(c){
      var mb=MC.find(function(x){return x.id===c.membre_id;});
      var nom=mb?mb.prenom+" "+mb.nom:"?";
      h+='<tr>'+
        '<td>'+avEl(c.membre_id)+' <span style="font-size:13px">'+nom+'</span></td>'+
        '<td style="text-align:center">'+fmtParts(c.nb_parts)+'</td>'+
        '<td style="font-weight:600">'+c.montant_du+' '+sym+'</td>'+
        '<td>'+(c.date_paiement?fdD(c.date_paiement):"—")+'</td>'+
        '<td>'+tCotStatutBadge(c.statut)+'</td>'+
        '<td>'+(c.statut!=="valide"?
          '<button onclick="validerCotTontine(\''+c.id+'\',\''+tId+'\')" class="btn btn-sm" style="background:var(--green);color:#0a0a0a;border:none;padding:4px 10px;font-size:11px">✓ Valider</button>':
          '<span style="font-size:11px;color:var(--text3)">Validé</span>')+
        '</td></tr>';
    });

    h+='</tbody></table></div></div>';

    // Section distribution
    if(pct>=100){
      Promise.all([
        sb.from("tontine_tirage").select("*").eq("tontine_id",tId).eq("mois_calendrier",window._tCotMois),
        sb.from("tontine_distributions").select("tirage_id,date_versement,confirme_par_beneficiaire").eq("tontine_id",tId)
      ]).then(function(rr){
        var rt=rr[0];
        // Gains déjà versés : plus de bouton « Verser » (sinon un 2e clic l'enregistrait à nouveau — MBOA 12/12/2026)
        var dejaVerse={};(rr[1].data||[]).forEach(function(d){if(d.tirage_id)dejaVerse[d.tirage_id]=d;});
        var gagnants=rt.data||[];
        if(!gagnants.length)return;
        var isTrimMois=gagnants.some(function(g){return g.est_mois_trim;});
        var gainFixeMois=gagnants.length>0?(+gagnants[0].montant_gain):0; // montantPart×12
        var totalVerse=gagnants.length*gainFixeMois;
        var prelevFond=isTrimMois?Math.max(0,totalVerse-totPaye):0;
        var surplusFond=isTrimMois?0:Math.max(0,totPaye-gainFixeMois);
        var distH='<div class="card" style="margin-top:16px;border-color:rgba(62,207,142,.3)">'+
          '<div class="card-title" style="color:var(--green)">🏆 Distribution — '+tMoisStr(window._tCotMois)+'</div>'+
          '<div style="font-size:13px;color:var(--text2);margin-bottom:12px">Toutes les cotisations sont validées. Procédez au versement.</div>'+
          (t.methode_calcul==="enchere"?
            '<div class="alert alert-success" style="margin-bottom:14px">🔨 <strong>Enchère</strong> · pot '+fmt(+gagnants[0].montant_pot||totPaye)+' '+sym+
            ' − prime d\'enchère <strong>'+fmt(+gagnants[0].prime_enchere||0)+' '+sym+'</strong> (va dans la caisse des primes du cycle) = <strong style="color:var(--accent-ink)">'+fmt(gainFixeMois)+' '+sym+'</strong> à verser</div>':
          isTrimMois?
            '<div class="alert alert-info" style="margin-bottom:14px">'+
            '📌 <strong>Mois trimestriel</strong> · '+gagnants.length+' gagnant(s) reçoivent chacun <strong style="color:var(--accent-ink)">'+fmt(gainFixeMois)+' '+sym+'</strong><br>'+
            'Collecte ce mois : <strong>'+fmt(totPaye)+' '+sym+'</strong> · '+
            'Prélevé sur fond cotisation : <strong style="color:var(--red)">'+fmt(prelevFond)+' '+sym+'</strong>'+
            '</div>':
            '<div class="alert alert-success" style="margin-bottom:14px">'+
            '✅ <strong>Mois normal</strong> · 1 gagnant reçoit <strong style="color:var(--accent-ink)">'+fmt(gainFixeMois)+' '+sym+'</strong><br>'+
            'Collecte ce mois : <strong>'+fmt(totPaye)+' '+sym+'</strong> · '+
            'Surplus → fond cotisation : <strong style="color:var(--green)">+'+fmt(surplusFond)+' '+sym+'</strong>'+
            '</div>')+
          gagnants.map(function(g){
            var mb=MC.find(function(x){return x.id===g.membre_id;});
            return '<div style="display:flex;align-items:center;gap:12px;padding:12px;background:var(--bg3);border-radius:10px;margin-bottom:8px">'+
              avEl(g.membre_id)+
              '<div style="flex:1"><div style="font-size:14px;font-weight:600;color:var(--text)">'+(mb?mb.prenom+" "+mb.nom:"?")+'</div>'+
              '<div style="font-size:12px;color:var(--text3)">'+txtParts(g.nb_parts_ce_mois)+' · '+(g.prime_enchere!=null?'Gagnant de l\'enchère':g.est_mois_trim?'Mois trimestriel':'Mois normal')+'</div></div>'+
              '<div style="font-size:18px;font-weight:700;color:var(--accent-ink)">'+g.montant_gain+' '+sym+'</div>'+
              (dejaVerse[g.id]
                ?'<div style="text-align:right;font-size:12px;line-height:1.4"><span class="badge badge-green">✅ Versé'+(dejaVerse[g.id].date_versement?' le '+fdD(dejaVerse[g.id].date_versement):'')+'</span><br>'+
                  '<span style="color:var(--text3)">'+(dejaVerse[g.id].confirme_par_beneficiaire?'Réception confirmée':'En attente de confirmation du membre')+'</span></div>'
                :'<button onclick="verserGain(\''+g.id+'\',\''+g.membre_id+'\','+g.montant_gain+',\''+tId+'\')" '+
              'style="background:var(--accent);color:var(--on-accent);border:none;border-radius:8px;padding:8px 16px;font-size:12px;font-weight:700;cursor:pointer">💰 Verser</button>')+
              '</div>';
          }).join("")+
          '</div>';
        var cotEl=E("tontine-cot-content");
        if(cotEl)cotEl.innerHTML+=distH;
      });
    }

    el.innerHTML=h;
  });
}

function validerCotTontine(cotId, tId){
  sb.from("tontine_cotisations").update({
    statut:"valide",
    date_paiement:td(),valide_par:CU.id,
    date_validation:new Date().toISOString()
  }).eq("id",cotId).eq("association_id",CA.id).neq("statut","valide").select("id").then(function(r){
    if(r.error){toastErr("Validation impossible : "+r.error.message);rTontineCotisations();return;}
    if(!(r.data||[]).length){toastWarn("Cette cotisation est déjà validée (ou vous n'avez pas le droit de la valider).");rTontineCotisations();return;}
    // Si le membre avait déclaré ce paiement, sa déclaration est clôturée elle aussi
    // (sinon elle restait « en attente » chez lui et dans les tâches du trésorier)
    sb.from("declarations_paiement").update({statut:"validee",validated_at:new Date().toISOString()})
      .eq("association_id",CA.id).eq("tontine_cotisation_id",cotId).eq("statut","en_attente")
      .then(function(rd){
        if(rd&&rd.error)console.warn("[tontine] déclaration liée non clôturée :",rd.error.message);
        toastOk("Cotisation tontine validée.");
        rTontineCotisations();
        if(typeof majTaches==="function")majTaches(true);
      });
  },function(){toastErr("Erreur réseau : validation non effectuée.");});
}

var _versGainCtx={};

function verserGain(tirageId,membreId,montant,tId){
  var mb=MC.find(function(x){return x.id===membreId;});
  var nom=mb?mb.prenom+" "+mb.nom:"ce membre";
  var sym=(CA&&CA.devise)?({EUR:"€",USD:"$",GBP:"£",XAF:"FCFA",XOF:"CFA"}[CA.devise]||CA.devise):"€";
  _versGainCtx={tirageId:tirageId,membreId:membreId,montant:montant,tId:tId,nom:nom,sym:sym};
  window._versGainEnCours=false;
  var info=E("modal-verser-info");
  if(info)info.innerHTML='Versement de <strong>'+montant+' '+sym+'</strong> à <strong>'+nom+'</strong>';
  var sel=E("modal-verser-reunion");
  if(sel){
    sel.innerHTML='<option value="">— Hors réunion (pas de PV) —</option>';
    sb.from("reunions").select("id,titre,date_reunion").eq("association_id",CA.id)
      .order("date_reunion",{ascending:false}).limit(10)
      .then(function(r){
        (r.data||[]).forEach(function(ru){
          var o=document.createElement("option");
          o.value=ru.id;
          o.textContent=new Date(ru.date_reunion).toLocaleDateString("fr-FR")+" — "+ru.titre;
          sel.appendChild(o);
        });
      });
  }
  var m=E("modal-verser-tontine");
  if(m)m.style.display="flex";
}

function _confirmerVersGain(){
  var ctx=_versGainCtx;
  if(!ctx||window._versGainEnCours)return; // double clic sur « Confirmer »
  window._versGainEnCours=true;
  var reunionId=(E("modal-verser-reunion")||{}).value||null;
  var m=E("modal-verser-tontine");
  if(m)m.style.display="none";
  var btns=document.querySelectorAll("button[onclick*='verserGain']");
  btns.forEach(function(b){b.disabled=true;b.textContent="⏳ En cours…";});
  sb.from("tontine_distributions").insert({
    tontine_id:ctx.tId,association_id:CA.id,tirage_id:ctx.tirageId,
    membre_id:ctx.membreId,mois_calendrier:window._tCotMois,
    montant:ctx.montant,statut:"verse",verse_par:CU.id,date_versement:td(),
    confirme_par_beneficiaire:false,
    reunion_id:reunionId||null
  }).then(function(r){
    window._versGainEnCours=false;
    btns.forEach(function(b){b.disabled=false;b.textContent="💰 Verser";});
    // Refus de la base (déclencheur tontine_versement_unique) : déjà versé
    if(r.error&&(r.error.code==="23505"||/déjà enregistré/.test(r.error.message||""))){toastErr("Ce gain est déjà enregistré comme versé à "+ctx.nom+" — rien n'a été ajouté.");rTontineCotisations();return;}
    if(r.error){toastErr("Erreur : "+r.error.message);return;}
    toastOk("✓ Versement enregistré — "+ctx.nom+" doit confirmer réception dans son espace membre");
    rTontineCotisations();
    rDash();
  });
}

function confirmerReceptionTontine(distId,montant,sym){
  if(!confirm("Confirmer avoir reçu "+montant+" "+sym+" ?\n\nCette action sera enregistrée et apparaîtra dans le PV de la réunion."))return;
  var now=new Date().toISOString();
  sb.from("tontine_distributions").update({
    confirme_par_beneficiaire:true,
    date_confirmation:now
  }).eq("id",distId).then(function(r){
    if(r.error){toastErr("Erreur : "+r.error.message);return;}
    toastOk("✅ Réception confirmée — signature enregistrée dans le PV");
    chargeMembrePortal(CU);
  });
}

// ================================================================
// TONTINE AUX ENCHÈRES (methode_calcul = 'enchere')
// Pas d'ordre de passage : à chaque séance le pot (total des parts × part) va au membre
// qui accepte le plus petit montant. La différence = « prime d'enchère »
// (tontine_tirage.prime_enchere — nom distinct des intérêts Vente Argent et des
// « Intérêts de retard »). Une part = une victoire ; une séance par part.
// Prime minimum obligatoire à chaque séance, même pour le dernier en lice.
// Caisse des primes : les primes encaissées peuvent être prêtées aux membres du cycle
// (tontine_prets_primes, remboursement avant la fin du cycle) ; les intérêts s'ajoutent.
// Fin de cycle : primes + intérêts répartis au prorata des parts par la fonction SQL
// repartir_primes_enchere (prêt encore ouvert = retenu sur la part de l'emprunteur).
// ================================================================
function _enchArr(x){return Math.round((+x||0)*100)/100;}
function _enchRegle(t){var r=t&&t.regle_enchere;if(typeof r==="string"){try{r=JSON.parse(r);}catch(e){r=null;}}return r||{};}
function _enchNom(id){var m=(typeof MC!=="undefined"?MC:[]).find(function(x){return x.id===id;});return m?m.prenom+" "+m.nom:"?";}
// Dernier jour du cycle (AAAA-MM-JJ) — même calcul que tontine_fin_cycle() en base
function enchereFinCycle(t){var d=new Date(Date.UTC(+t.annee_debut,(+t.mois_debut-1)+(+t.duree_mois||0),0));return d.toISOString().slice(0,10);}

// État du cycle (sans accès réseau : testable)
function enchereEtat(t,slots,mbrs){
  var N=Math.round(mbrs.reduce(function(s,m){return s+(+m.nb_parts||0);},0));
  var pot=_enchArr(N*(+t.montant_part||0));
  var seances=slots.filter(function(s){return s.prime_enchere!=null;}).sort(function(a,b){return a.mois_num-b.mois_num;});
  var gagnees={};seances.forEach(function(s){gagnees[s.membre_id]=(gagnees[s.membre_id]||0)+1;});
  var restantes={};mbrs.forEach(function(m){restantes[m.membre_id]=Math.max(0,Math.round(+m.nb_parts||0)-(gagnees[m.membre_id]||0));});
  var eligibles=mbrs.filter(function(m){return restantes[m.membre_id]>0;}).map(function(m){return m.membre_id;});
  var primes=_enchArr(seances.reduce(function(s,x){return s+(+x.prime_enchere||0);},0));
  var prochaine=seances.reduce(function(mx,s){return Math.max(mx,+s.mois_num||0);},0)+1;
  return {N:N,pot:pot,seances:seances,gagnees:gagnees,restantes:restantes,eligibles:eligibles,primes:primes,prochaine:prochaine,termine:seances.length>=N};
}

// Contrôle d'une enchère saisie → {err} ou {prime,montant,dernier}
// La prime minimum s'applique à tout le monde, y compris au candidat seul et au dernier en lice.
function enchereVerifier(etat,regle,membreId,montant){
  regle=regle||{};
  var pot=etat.pot,min=+regle.prime_min||0;
  if(etat.termine)return {err:"Toutes les séances de ce cycle ont été jouées."};
  if(etat.eligibles.indexOf(membreId)<0)return {err:"Ce membre n'a plus de part à gagner dans ce cycle."};
  montant=_enchArr(montant);
  if(!(montant>0))return {err:"Indiquez le montant accepté par le gagnant."};
  if(montant>pot)return {err:"Le montant accepté ne peut pas dépasser le pot ("+fmt(pot)+")."};
  var prime=_enchArr(pot-montant);
  if(min&&prime<min-0.001)return {err:"Prime d'enchère minimum : "+fmt(min)+" — le gagnant reçoit au plus "+fmt(pot-min)+"."};
  if(regle.pas&&prime>0){var q=prime/(+regle.pas);if(Math.abs(q-Math.round(q))>1e-6)return {err:"La prime d'enchère doit être un multiple de "+fmt(regle.pas)+" (ici "+fmt(prime)+")."};}
  return {prime:prime,montant:montant,dernier:etat.eligibles.length===1};
}

// Caisse des primes (même formule que tontine_primes_disponible() en base)
function enchereCaisse(seances,dist,prets,rep){
  var enc=_enchArr(seances.filter(function(s){return dist[s.id];}).reduce(function(x,s){return x+(+s.prime_enchere||0);},0));
  var intRemb=_enchArr(prets.filter(function(p){return p.statut==="rembourse";}).reduce(function(x,p){return x+(+p.interets||0);},0));
  var dehors=_enchArr(prets.filter(function(p){return p.statut==="en_cours"||p.statut==="retenu";}).reduce(function(x,p){return x+(+p.montant||0);},0));
  var enCours=_enchArr(prets.filter(function(p){return p.statut==="en_cours";}).reduce(function(x,p){return x+(+p.montant||0);},0));
  var repVerse=_enchArr(rep.filter(function(r){return r.statut==="verse";}).reduce(function(x,r){return x+(+r.montant||0);},0));
  return {encaissees:enc,interetsRembourses:intRemb,pretsEnCours:enCours,repVerse:repVerse,dispo:_enchArr(enc+intRemb-dehors-repVerse)};
}

// Répartition (aperçu, même calcul que repartir_primes_enchere() en base) :
// total = primes + intérêts des prêts remboursés ou encore ouverts ; centime inférieur ;
// prêt ouvert (capital + intérêts) retenu sur la part de l'emprunteur.
function enchereRepartition(mbrs,primes,prets){
  prets=prets||[];
  var interets=prets.filter(function(p){return p.statut==="rembourse"||p.statut==="en_cours";}).reduce(function(x,p){return x+(+p.interets||0);},0);
  var total=_enchArr(primes+interets);
  var N=mbrs.reduce(function(s,m){return s+(+m.nb_parts||0);},0);
  var base=N>0?total/N:0,depassements=[];
  var lignes=mbrs.filter(function(m){return (+m.nb_parts||0)>0;}).map(function(m){
    var brut=Math.floor(base*(+m.nb_parts)*100+1e-6)/100;
    var ret=_enchArr(prets.filter(function(p){return p.statut==="en_cours"&&p.membre_id===m.membre_id;}).reduce(function(x,p){return x+(+p.montant||0)+(+p.interets||0);},0));
    if(ret>brut+0.001)depassements.push(m.membre_id);
    return {membre_id:m.membre_id,nb_parts:+m.nb_parts,brut:brut,retenue:ret,montant:_enchArr(Math.max(0,brut-ret))};
  });
  var reparti=_enchArr(lignes.reduce(function(s,l){return s+l.brut;},0));
  return {lignes:lignes,total:total,interets:_enchArr(interets),base:base,reparti:reparti,reste:_enchArr(total-reparti),depassements:depassements};
}

function demarrerEnchere(tId,btn){
  if(!CA||!isAdmin()){toastErr("Permission refusée");return;}
  sb.from("tontines").select("*").eq("id",tId).eq("association_id",CA.id).maybeSingle().then(function(rt){
    var t=rt.data;if(!t)return;
    if(!confirm("Démarrer le cycle « "+t.nom+" » ?\n\nLes cotisations des "+t.duree_mois+" séances seront générées. Les membres et leurs parts ne pourront plus être modifiés."))return;
    if(btn)btn.disabled=true;
    sb.from("tontines").update({statut:"verrouille",verrouille_par:CU.id,date_verrouillage:new Date().toISOString()})
      .eq("id",tId).eq("statut","brouillon").select("id").then(function(r){
      if(r.error||!(r.data||[]).length){if(btn)btn.disabled=false;toastErr(r.error?r.error.message:"Ce cycle a déjà été démarré.");return;}
      Promise.resolve(genererCotisations(tId)).then(function(){
        toastOk("🔨 Cycle démarré — saisissez le résultat de chaque séance ici");
        window._tontineId=tId;G("tontine-calendrier");
      });
    });
  });
}

function _enchStatutPret(p){
  if(p.statut==="rembourse")return '<span class="badge badge-green">✅ Remboursé'+(p.date_remboursement?' le '+fdD(p.date_remboursement):'')+'</span>';
  if(p.statut==="retenu")return '<span class="badge" style="background:rgba(240,160,60,.15);color:var(--orange)">Retenu sur sa part</span>';
  if(p.date_echeance<td())return '<span class="badge badge-red">⚠️ En retard</span>';
  return '<span class="badge badge-yellow">En cours</span>';
}

function rTontineEncheres(el,t,slots,mbrs,reuns){
  Promise.all([
    sb.from("tontine_distributions").select("tirage_id,montant,date_versement,confirme_par_beneficiaire").eq("tontine_id",t.id),
    sb.from("tontine_primes_repartition").select("*").eq("tontine_id",t.id),
    sb.from("tontine_cotisations").select("montant_du,statut").eq("tontine_id",t.id),
    sb.from("tontine_prets_primes").select("*").eq("tontine_id",t.id).order("date_pret",{ascending:true}),
  ]).then(function(rr){
    var dist={},totDist=0;(rr[0].data||[]).forEach(function(d){if(d.tirage_id)dist[d.tirage_id]=d;totDist+=(+d.montant||0);});
    var rep=rr[1].data||[],prets=rr[3].data||[];
    var sym=getSym(),et=enchereEtat(t,slots,mbrs),regle=_enchRegle(t);
    var caisse=enchereCaisse(et.seances,dist,prets,rep);
    var demarre=t.statut!=="brouillon",fin=enchereFinCycle(t),min=+regle.prime_min||0;
    var tresorerie=window._roleInBureau!=="secretaire"&&window._roleInBureau!=="commissaire";
    window._ench={t:t,etat:et,regle:regle,caisse:caisse,fin:fin};
    var regleTxt=[min?"prime minimum "+fmt(min)+" "+sym+" à chaque séance":"",regle.pas?"pas de "+fmt(regle.pas)+" "+sym:"",
      regle.taux_pret!=null?"prêts à "+fmt(regle.taux_pret).replace(/,00$/,"")+" %":""].filter(Boolean).join(" · ")||"enchère libre";

    var h='<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:12px">'+
      '<div><div style="font-family:\'DM Serif Display\',serif;font-size:20px;color:var(--text)">🔨 '+esc(t.nom)+' '+tStatutBadge(t.statut)+'</div>'+
      '<div style="font-size:13px;color:var(--text2);margin-top:4px">Tontine aux enchères · '+txtParts(et.N)+' · '+fmt(t.montant_part)+' '+sym+'/part/séance · fin le '+fdD(fin)+' · Règles : '+esc(regleTxt)+'</div></div>'+
      (!demarre?'<button onclick="demarrerEnchere(\''+t.id+'\',this)" class="btn btn-primary">🔨 Démarrer le cycle</button>':'')+
      '</div>'+
      '<div class="sg" style="margin-bottom:16px">'+
      '<div class="stat-card yellow"><div class="stat-label">Pot par séance</div><div class="stat-val">'+fmt(et.pot)+' '+sym+'</div></div>'+
      '<div class="stat-card"><div class="stat-label">Séances jouées</div><div class="stat-val">'+et.seances.length+' / '+et.N+'</div></div>'+
      '<div class="stat-card green"><div class="stat-label">Primes d\'enchère cumulées</div><div class="stat-val">'+fmt(et.primes)+' '+sym+'</div></div>'+
      '<div class="stat-card"><div class="stat-label">Caisse des primes disponible</div><div class="stat-val">'+fmt(caisse.dispo)+' '+sym+'</div></div>'+
      '</div>';

    // ── Séance à saisir ──
    if(demarre&&!et.termine){
      var ym=tMoisLabel(et.prochaine,t.mois_debut,t.annee_debut);
      var reun=(reuns||[]).find(function(r){return r.date_reunion&&r.date_reunion.slice(0,7)===ym;});
      var dernier=et.eligibles.length===1;
      h+='<div class="card" style="margin-bottom:16px;border-color:var(--accent)">'+
        '<div class="card-title">🔨 Séance n°'+et.prochaine+' — '+tMoisStr(ym)+(reun?' <span style="font-size:12px;font-weight:normal;color:var(--green)">· réunion '+(reun.date_a_confirmer?'(date à confirmer)':'du '+fdD(reun.date_reunion))+'</span>':'')+'</div>'+
        '<div style="font-size:13px;color:var(--text2);margin-bottom:12px">L\'enchère se fait en séance. Saisissez ici son résultat : le gagnant et le montant qu\'il accepte sur le pot de <strong>'+fmt(et.pot)+' '+sym+'</strong>'+
          (min?' (au plus '+fmt(et.pot-min)+' '+sym+' : prime minimum '+fmt(min)+' '+sym+')':'')+'.</div>'+
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;align-items:end">'+
        '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Gagnant</label><select id="ench-membre" onchange="enchereApercu()" style="width:100%">'+
          (dernier?'':'<option value="">— Choisir —</option>')+
          et.eligibles.map(function(id){return '<option value="'+id+'">'+esc(_enchNom(id))+(et.restantes[id]>1?' ('+et.restantes[id]+' parts restantes)':'')+'</option>';}).join("")+
        '</select></div>'+
        '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Montant accepté ('+sym+')</label><input id="ench-montant" type="number" min="0" step="0.01" '+
          (dernier?'value="'+_enchArr(et.pot-min)+'"':'placeholder="ex. '+_enchArr(et.pot-Math.max(min,et.pot*0.05))+'"')+' oninput="enchereApercu()" style="width:100%"></div>'+
        '</div>'+
        (dernier?'<div class="alert alert-info" style="margin-top:10px">Dernier membre en lice : il n\'a plus de concurrent mais paie quand même la prime minimum.</div>':'')+
        '<div id="ench-apercu" style="margin-top:10px;font-size:13px"></div>'+
        '<button id="ench-btn" onclick="enregistrerEnchere()" class="btn btn-primary" style="margin-top:12px">Enregistrer le résultat de la séance</button>'+
        '</div>';
    }

    // ── Historique des séances ──
    if(et.seances.length){
      var dernSeance=et.seances[et.seances.length-1];
      h+='<div class="card" style="margin-bottom:16px"><div class="card-title">📜 Séances jouées</div><div class="table-wrap"><table><thead><tr>'+
        '<th>Séance</th><th>Mois</th><th>Gagnant</th><th style="text-align:right">Montant obtenu</th><th style="text-align:right">Prime d\'enchère</th><th>Versement</th><th></th></tr></thead><tbody>'+
        et.seances.map(function(s){
          var d=dist[s.id];
          return '<tr><td>n°'+s.mois_num+'</td><td>'+tMoisStr(s.mois_calendrier)+'</td><td>'+avEl(s.membre_id)+' '+esc(_enchNom(s.membre_id))+'</td>'+
            '<td style="text-align:right;font-weight:600">'+fmt(s.montant_gain)+' '+sym+'</td>'+
            '<td style="text-align:right;color:var(--green);font-weight:600">'+fmt(s.prime_enchere)+' '+sym+'</td>'+
            '<td>'+(d?'<span class="badge badge-green">✅ Versé le '+fdD(d.date_versement)+'</span>'+(d.confirme_par_beneficiaire?'':' <span style="font-size:10px;color:var(--text3)">à confirmer</span>')
              :'<a href="#" onclick="window._tontineId=\''+t.id+'\';window._tCotMois=\''+s.mois_calendrier+'\';G(\'tontine-cotisations\');return false" style="font-size:12px">💳 À verser (Cotisations)</a>')+'</td>'+
            '<td>'+(s.id===dernSeance.id&&!d&&!rep.length?'<button onclick="annulerEnchere(\''+s.id+'\')" class="btn btn-sm" style="background:none;border:1px solid rgba(244,100,95,.4);color:var(--red);padding:3px 8px;font-size:11px" title="Erreur de saisie : annuler cette séance">Annuler</button>':'')+'</td></tr>';
        }).join("")+
        '</tbody></table></div></div>';
    }

    // ── Caisse des primes et prêts ──
    if(demarre){
      h+='<div class="card" style="margin-bottom:16px"><div class="card-title">🏦 Caisse des primes et prêts</div>'+
        '<div style="font-size:13px;color:var(--text2);margin-bottom:12px">Primes encaissées (séances versées) <strong>'+fmt(caisse.encaissees)+' '+sym+'</strong>'+
        ' + intérêts remboursés <strong>'+fmt(caisse.interetsRembourses)+' '+sym+'</strong>'+
        ' − prêts en cours <strong>'+fmt(caisse.pretsEnCours)+' '+sym+'</strong>'+
        (caisse.repVerse?' − primes déjà reversées <strong>'+fmt(caisse.repVerse)+' '+sym+'</strong>':'')+
        ' = <strong style="color:var(--accent-ink)">'+fmt(caisse.dispo)+' '+sym+' disponibles</strong>. Les intérêts s\'ajoutent aux primes réparties en fin de cycle.</div>';
      if(prets.length){
        h+='<div class="table-wrap" style="margin-bottom:12px"><table><thead><tr><th>Emprunteur</th><th style="text-align:right">Montant</th><th style="text-align:right">Intérêts</th><th style="text-align:right">À rembourser</th><th>Accordé le</th><th>Échéance</th><th>Statut</th><th></th></tr></thead><tbody>'+
          prets.map(function(p){
            var ouvert=p.statut==="en_cours";
            return '<tr><td>'+avEl(p.membre_id)+' '+esc(_enchNom(p.membre_id))+'</td><td style="text-align:right">'+fmt(p.montant)+' '+sym+'</td><td style="text-align:right">'+fmt(p.interets)+' '+sym+'</td>'+
              '<td style="text-align:right;font-weight:600">'+fmt((+p.montant||0)+(+p.interets||0))+' '+sym+'</td><td>'+fdD(p.date_pret)+'</td><td>'+fdD(p.date_echeance)+'</td><td>'+_enchStatutPret(p)+'</td>'+
              '<td style="white-space:nowrap">'+(ouvert&&tresorerie?'<button onclick="rembourserPretEnchere(\''+p.id+'\')" class="btn btn-sm" style="background:var(--green);color:#0a0a0a;border:none;padding:3px 8px;font-size:11px">✓ Remboursé</button> '+
                '<button onclick="annulerPretEnchere(\''+p.id+'\')" class="btn btn-sm" style="background:none;border:1px solid rgba(244,100,95,.4);color:var(--red);padding:3px 8px;font-size:11px" title="Erreur de saisie">Annuler</button>':'')+'</td></tr>';
          }).join("")+'</tbody></table></div>';
      }
      if(!rep.length&&tresorerie&&td()<=fin){
        var taux=regle.taux_pret!=null?+regle.taux_pret:0;
        h+='<div style="font-size:12px;font-weight:600;color:var(--text);margin:4px 0 8px">Accorder un prêt</div>'+
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end">'+
          '<div><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">Emprunteur</label><select id="ench-pret-membre" style="width:100%"><option value="">— Choisir —</option>'+
            mbrs.map(function(m){return '<option value="'+m.membre_id+'">'+esc(_enchNom(m.membre_id))+'</option>';}).join("")+'</select></div>'+
          '<div><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">Montant ('+sym+')</label><input id="ench-pret-montant" type="number" min="0" step="0.01" max="'+caisse.dispo+'" oninput="enchereInteretsAuto()" style="width:100%"></div>'+
          '<div><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">Intérêts ('+sym+')'+(taux?' — '+fmt(taux).replace(/,00$/,'')+' %':'')+'</label><input id="ench-pret-interets" type="number" min="0" step="0.01" data-taux="'+taux+'" style="width:100%"></div>'+
          '<div><label style="font-size:11px;color:var(--text2);display:block;margin-bottom:3px">Remboursement au plus tard</label><input id="ench-pret-echeance" type="date" min="'+td()+'" max="'+fin+'" style="width:100%"></div>'+
          '</div>'+
          '<button onclick="accorderPretEnchere()" class="btn btn-primary btn-sm" style="margin-top:10px"'+(caisse.dispo>0?'':' disabled title="Caisse des primes vide"')+'>🏦 Accorder le prêt</button>';
      }
      h+='</div>';
    }

    // ── Membres : parts, victoires, primes ──
    var repPar={};rep.forEach(function(x){repPar[x.membre_id]=x;});
    var estim=enchereRepartition(mbrs,et.primes,prets);
    var estPar={};estim.lignes.forEach(function(l){estPar[l.membre_id]=l;});
    h+='<div class="card" style="margin-bottom:16px"><div class="card-title">👥 Membres du cycle</div><div class="table-wrap"><table><thead><tr>'+
      '<th>Membre</th><th style="text-align:center">Parts</th><th style="text-align:center">Gagnées</th><th style="text-align:center">Restantes</th><th style="text-align:right">'+(rep.length?'Primes réparties (net)':'Part estimée à ce jour')+'</th>'+(rep.length?'<th></th>':'')+'</tr></thead><tbody>'+
      mbrs.map(function(m){
        var r=repPar[m.membre_id],e=estPar[m.membre_id]||{brut:0,retenue:0};
        var montantTxt=r?fmt(r.montant)+' '+sym+(+r.retenue_prets?' <span style="font-size:10px;color:var(--text3)">('+fmt(r.montant_brut)+' − prêt '+fmt(r.retenue_prets)+')</span>':'')
          :fmt(e.brut)+' '+sym+(e.retenue?' <span style="font-size:10px;color:var(--orange)">− prêt en cours '+fmt(e.retenue)+'</span>':'');
        return '<tr><td>'+avEl(m.membre_id)+' '+esc(_enchNom(m.membre_id))+'</td><td style="text-align:center">'+fmtParts(m.nb_parts)+'</td>'+
          '<td style="text-align:center">'+(et.gagnees[m.membre_id]||0)+'</td><td style="text-align:center">'+(et.restantes[m.membre_id]||0)+'</td>'+
          '<td style="text-align:right;font-weight:600">'+montantTxt+'</td>'+
          (rep.length?'<td>'+(r?(r.statut==="verse"?'<span class="badge badge-green">✅ '+(+r.montant?'Versé le '+fdD(r.date_versement):'Rien à verser')+'</span>'
            :(tresorerie?'<button onclick="verserPrimeEnchere(\''+r.id+'\')" class="btn btn-sm" style="background:var(--accent);color:var(--on-accent);border:none;padding:4px 10px;font-size:11px">💰 Verser</button>':'<span class="badge badge-yellow">À verser</span>')):'')+'</td>':'')+'</tr>';
      }).join("")+
      '</tbody></table></div></div>';

    // ── Répartition de fin de cycle ──
    if(demarre){
      var nonVerses=et.seances.filter(function(s){return !dist[s.id];}).length;
      h+='<div class="card" style="border-color:rgba(62,207,142,.3)"><div class="card-title">🎁 Répartition des primes d\'enchère</div>';
      if(rep.length){
        var totRep=rep.reduce(function(s,x){return s+(+x.montant||0);},0);
        h+='<div style="font-size:13px;color:var(--text2)">Répartition enregistrée : <strong>'+fmt(totRep)+' '+sym+'</strong> à verser au total (après retenue des prêts non remboursés) · versé '+fmt(caisse.repVerse)+' '+sym+
          (caisse.repVerse<totRep-0.001?' · reste à verser '+fmt(totRep-caisse.repVerse)+' '+sym:' · ✅ tout est versé')+'.</div>';
      } else {
        h+='<div style="font-size:13px;color:var(--text2);margin-bottom:10px">À répartir : primes <strong>'+fmt(et.primes)+' '+sym+'</strong> + intérêts des prêts <strong>'+fmt(estim.interets)+' '+sym+'</strong> = <strong>'+fmt(estim.total)+' '+sym+'</strong>, soit '+fmt(estim.base)+' '+sym+' par part'+
          (et.termine?'':' (estimation : '+(et.N-et.seances.length)+' séance'+(et.N-et.seances.length>1?'s':'')+' restante'+(et.N-et.seances.length>1?'s':'')+')')+'.'+
          (estim.reste>0&&et.termine?' Arrondi : '+fmt(estim.reste)+' '+sym+' restent dans le fonds.':'')+
          (et.termine&&nonVerses?'<br><span style="color:var(--orange)">⚠️ '+nonVerses+' gain(s) de séance à verser avant la répartition.</span>':'')+
          (estim.depassements.length?'<br><span style="color:var(--red)">⚠️ Prêt supérieur à sa part : '+estim.depassements.map(_enchNom).map(esc).join(', ')+' doit rembourser avant la répartition.</span>':'')+'</div>'+
          (et.termine&&tresorerie?'<button onclick="repartirPrimesEnchere(\''+t.id+'\',this)" class="btn btn-primary"'+(nonVerses||estim.depassements.length?' disabled':'')+'>🎁 Répartir les primes d\'enchère</button>':'');
      }
      h+='</div>';
    }
    el.innerHTML=h;
    enchereApercu();
  });
}

function enchereApercu(){
  var ap=E("ench-apercu"),c=window._ench;if(!ap||!c)return;
  var mid=(E("ench-membre")||{}).value,mt=(E("ench-montant")||{}).value;
  if(!mid||!mt){ap.innerHTML='';return;}
  var v=enchereVerifier(c.etat,c.regle,mid,parseMontant(mt));
  var sym=getSym();
  ap.innerHTML=v.err?'<span style="color:var(--red)">❌ '+esc(v.err)+'</span>'
    :'✅ <strong>'+esc(_enchNom(mid))+'</strong> reçoit <strong style="color:var(--accent-ink)">'+fmt(v.montant)+' '+sym+'</strong> · prime d\'enchère <strong style="color:var(--green)">'+fmt(v.prime)+' '+sym+'</strong> (va dans la caisse des primes)';
}

function enregistrerEnchere(){
  var c=window._ench;if(!c||window._enchEnCours)return;
  var t=c.t,mid=(E("ench-membre")||{}).value,mt=parseMontant((E("ench-montant")||{}).value);
  if(!mid){toastErr("Choisissez le gagnant de la séance.");return;}
  window._enchEnCours=true;
  var fin=function(){window._enchEnCours=false;};
  // État relu en base juste avant d'écrire (une autre saisie a pu passer entre-temps)
  Promise.all([
    sb.from("tontine_tirage").select("*").eq("tontine_id",t.id),
    sb.from("tontine_membres").select("*").eq("tontine_id",t.id),
  ]).then(function(rs){
    var et=enchereEtat(t,rs[0].data||[],rs[1].data||[]);
    var v=enchereVerifier(et,c.regle,mid,mt);
    if(v.err){fin();toastErr(v.err);return;}
    var sym=getSym(),ym=tMoisLabel(et.prochaine,t.mois_debut,t.annee_debut);
    if(!confirm("Séance n°"+et.prochaine+" ("+tMoisStr(ym)+")\n\n"+_enchNom(mid)+" remporte l'enchère : "+fmt(v.montant)+" "+sym+" sur "+fmt(et.pot)+" "+sym+"\nPrime d'enchère : "+fmt(v.prime)+" "+sym+"\n\nEnregistrer ?")){fin();return;}
    sb.from("tontine_tirage").insert({
      tontine_id:t.id,association_id:CA.id,mois_num:et.prochaine,mois_calendrier:ym,membre_id:mid,
      nb_parts_ce_mois:1,montant_gain:v.montant,montant_pot:et.pot,prime_enchere:v.prime,
      est_mois_trim:false,rappel_envoye:true,
      notes:"Enchère"+(v.dernier?" (dernier en lice)":"")
    }).then(function(r){
      fin();
      if(r.error&&r.error.code==="23505"){toastErr("Cette séance vient déjà d'être enregistrée par quelqu'un d'autre.");rTontineCalendrier();return;}
      if(r.error){toastErr("Erreur : "+r.error.message);return;}
      toastOk("🔨 Séance enregistrée — le versement se fait depuis Cotisations quand le mois est encaissé");
      rTontineCalendrier();
    });
  },function(){fin();toastErr("Erreur réseau : rien n'a été enregistré.");});
}

function annulerEnchere(tirageId){
  if(!confirm("Annuler le résultat de cette séance ?\n\nÀ utiliser seulement en cas d'erreur de saisie (gain pas encore versé)."))return;
  sb.from("tontine_distributions").select("id").eq("tirage_id",tirageId).limit(1).then(function(rd){
    if((rd.data||[]).length){toastErr("Ce gain est déjà versé : la séance ne peut plus être annulée.");rTontineCalendrier();return;}
    sb.from("tontine_tirage").delete().eq("id",tirageId).eq("association_id",CA.id).not("prime_enchere","is",null).select("id").then(function(r){
      if(r.error||!(r.data||[]).length){toastErr(r.error?r.error.message:"Séance introuvable.");return;}
      toastOk("Séance annulée.");rTontineCalendrier();
    });
  });
}

// ── Prêts sur la caisse des primes ──
function enchereInteretsAuto(){
  var i=E("ench-pret-interets"),m=parseMontant((E("ench-pret-montant")||{}).value);
  if(!i)return;var taux=+i.getAttribute("data-taux")||0;
  if(taux&&m>0)i.value=_enchArr(m*taux/100);
}

function accorderPretEnchere(){
  var c=window._ench;if(!c||window._enchPretEnCours)return;
  var mid=(E("ench-pret-membre")||{}).value,m=parseMontant((E("ench-pret-montant")||{}).value);
  var it=parseMontant((E("ench-pret-interets")||{}).value)||0,ech=(E("ench-pret-echeance")||{}).value,sym=getSym();
  if(!mid){toastErr("Choisissez l'emprunteur.");return;}
  if(!(m>0)){toastErr("Indiquez le montant du prêt.");return;}
  if(m>c.caisse.dispo+0.001){toastErr("Caisse des primes insuffisante : "+fmt(c.caisse.dispo)+" "+sym+" disponibles.");return;}
  if(it<0){toastErr("Intérêts invalides.");return;}
  if(!ech){toastErr("Indiquez la date de remboursement.");return;}
  if(ech<td()||ech>c.fin){toastErr("Le remboursement doit être prévu avant la fin du cycle (au plus tard le "+fdD(c.fin)+").");return;}
  if(!confirm("Prêt de "+fmt(m)+" "+sym+" à "+_enchNom(mid)+"\nIntérêts : "+fmt(it)+" "+sym+" — à rembourser "+fmt(m+it)+" "+sym+" au plus tard le "+fdD(ech)+"\n\nAccorder ce prêt ?"))return;
  window._enchPretEnCours=true;
  sb.from("tontine_prets_primes").insert({tontine_id:c.t.id,association_id:CA.id,membre_id:mid,montant:m,interets:it,date_pret:td(),date_echeance:ech,cree_par:CU.id})
    .then(function(r){
      window._enchPretEnCours=false;
      if(r.error){toastErr(r.error.message);rTontineCalendrier();return;}
      toastOk("🏦 Prêt accordé à "+_enchNom(mid));
      rTontineCalendrier();
    },function(){window._enchPretEnCours=false;toastErr("Erreur réseau : prêt non enregistré.");});
}

function rembourserPretEnchere(pretId){
  if(!confirm("Confirmer que ce prêt est remboursé (capital + intérêts) ?"))return;
  sb.from("tontine_prets_primes").update({statut:"rembourse",date_remboursement:td()})
    .eq("id",pretId).eq("association_id",CA.id).eq("statut","en_cours").select("id").then(function(r){
    if(r.error){toastErr("Erreur : "+r.error.message);return;}
    if(!(r.data||[]).length)toastWarn("Ce prêt est déjà clôturé.");
    else{
      toastOk("✓ Remboursement enregistré — les intérêts rejoignent la caisse des primes");
      // Une déclaration du membre pour ce prêt est clôturée elle aussi
      sb.from("declarations_paiement").update({statut:"validee",validated_at:new Date().toISOString()})
        .eq("association_id",CA.id).eq("tontine_pret_id",pretId).eq("statut","en_attente").then(function(){if(typeof majTaches==="function")majTaches(true);});
    }
    rTontineCalendrier();
  });
}

function annulerPretEnchere(pretId){
  if(!confirm("Annuler ce prêt ?\n\nÀ utiliser seulement en cas d'erreur de saisie : le montant revient dans la caisse des primes."))return;
  sb.from("tontine_prets_primes").delete().eq("id",pretId).eq("association_id",CA.id).eq("statut","en_cours").select("id").then(function(r){
    if(r.error){toastErr("Erreur : "+r.error.message);return;}
    if(!(r.data||[]).length)toastWarn("Ce prêt est déjà clôturé : il ne peut plus être annulé.");
    else toastOk("Prêt annulé.");
    rTontineCalendrier();
  });
}

// ── Répartition de fin de cycle (fonction SQL, une seule transaction) ──
function repartirPrimesEnchere(tId,btn){
  if(window._roleInBureau==="secretaire"){toastErr("La répartition des primes est faite par le trésorier.");return;}
  Promise.all([
    sb.from("tontines").select("*").eq("id",tId).eq("association_id",CA.id).maybeSingle(),
    sb.from("tontine_tirage").select("*").eq("tontine_id",tId),
    sb.from("tontine_membres").select("*").eq("tontine_id",tId),
    sb.from("tontine_prets_primes").select("*").eq("tontine_id",tId),
  ]).then(function(rs){
    var t=rs[0].data;if(!t)return;
    var et=enchereEtat(t,rs[1].data||[],rs[2].data||[]);
    if(!et.termine){toastErr("Toutes les séances ne sont pas encore jouées.");return;}
    var R=enchereRepartition(rs[2].data||[],et.primes,rs[3].data||[]),sym=getSym();
    if(R.depassements.length){toastErr("Prêt supérieur à sa part : "+R.depassements.map(_enchNom).join(", ")+" doit d'abord rembourser.");return;}
    var liste=R.lignes.map(function(l){return "• "+_enchNom(l.membre_id)+" ("+txtParts(l.nb_parts)+") : "+fmt(l.montant)+" "+sym+(l.retenue?" ("+fmt(l.brut)+" − prêt "+fmt(l.retenue)+")":"");}).join("\n");
    if(!confirm("Répartir "+fmt(R.total)+" "+sym+" (primes "+fmt(et.primes)+" + intérêts "+fmt(R.interets)+") au prorata des parts, soit "+fmt(R.base)+" "+sym+" par part :\n\n"+liste+
      (R.reste>0?"\n\nArrondi : "+fmt(R.reste)+" "+sym+" restent dans le fonds.":"")+"\n\nLes prêts non remboursés seront retenus sur la part de l'emprunteur. Vous verserez ensuite chaque montant."))return;
    if(btn)btn.disabled=true;
    sb.rpc("repartir_primes_enchere",{p_tontine:tId}).then(function(r){
      if(r.error){if(btn)btn.disabled=false;toastErr(r.error.message);rTontineCalendrier();return;}
      toastOk("🎁 Répartition enregistrée — versez chaque montant depuis la liste des membres");
      rTontineCalendrier();
    });
  });
}

function verserPrimeEnchere(repId){
  if(window._roleInBureau==="secretaire"){toastErr("Le versement est fait par le trésorier.");return;}
  if(!confirm("Confirmer le versement de cette part des primes d'enchère ?"))return;
  sb.from("tontine_primes_repartition").update({statut:"verse",date_versement:td(),verse_par:CU.id})
    .eq("id",repId).eq("association_id",CA.id).eq("statut","a_verser").select("id").then(function(r){
    if(r.error){toastErr("Erreur : "+r.error.message);return;}
    if(!(r.data||[]).length){toastWarn("Déjà versé.");}
    else toastOk("✓ Versement enregistré");
    rTontineCalendrier();
  });
}
