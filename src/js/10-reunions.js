// ================================================================
// RÉUNIONS RÉCURRENTES
// ================================================================
function initRecurrence(){
  if(!CA||!CA.id)return;
  // Charger depuis Supabase (colonne config_recurrence de l'association)
  var conf=CA.config_recurrence||null;
  // Fallback localStorage pour migration
  if(!conf){
    try{conf=JSON.parse(localStorage.getItem('nkap-recurrence')||'null');}catch(e){}
  }
  if(!conf)return;
  if(E('conf-recur-freq'))E('conf-recur-freq').value=conf.freq||'';
  if(E('conf-recur-regle'))E('conf-recur-regle').value=conf.regle||'premier_samedi';
  if(E('conf-recur-jour'))E('conf-recur-jour').value=conf.jour||15;
  if(E('conf-recur-heure'))E('conf-recur-heure').value=conf.heure||'17:00';
  if(E('conf-recur-lieu'))E('conf-recur-lieu').value=conf.lieu||'';
  if(E('conf-recur-hote'))E('conf-recur-hote').value=conf.hote||'aucun';
  if(E('conf-recur-rappel'))E('conf-recur-rappel').value=conf.rappel||2;
  if(E('conf-recur-avance'))E('conf-recur-avance').value=conf.avance||2;
  if(E('conf-recur-ref'))E('conf-recur-ref').value=conf.mois_ref!=null?conf.mois_ref:9;
  toggleJourFixe();
  majRythmeReunions();
}

// Rythme en mois (null = pas un rythme « tous les N mois »)
var RYTHME_MOIS={mensuelle:1,tous_2_mois:2,trimestrielle:3,tous_4_mois:4,semestrielle:6,annuelle:12};
// Le mois (0-11) de l'année a fait-il partie du rythme ? Ancré sur un mois fixe (mois_ref),
// pour que les mois ne changent pas selon le jour où l'on clique sur « Générer ».
function moisDansRythme(conf,annee,mois){
  var n=RYTHME_MOIS[conf.freq];
  if(!n)return true;
  var ref=conf.mois_ref!=null?+conf.mois_ref:9;
  return (((annee*12+mois)-ref)%n+n)%n===0;
}
function majRythmeReunions(){
  var freq=(E('conf-recur-freq')||{}).value,n=RYTHME_MOIS[freq];
  var w=E('conf-recur-ref-wrap');if(w)w.style.display=n&&n>1?'':'none';
  var z=E('conf-recur-resume');if(!z)return;
  var regle=(E('conf-recur-regle')||{}).value||'';
  if(!freq){z.textContent='';return;}
  if(regle.indexOf('tous_')===0){z.textContent='Avec la règle « Tous les … », une réunion chaque semaine (la fréquence n\'est pas utilisée).';return;}
  if(regle==='a_fixer'&&freq==='bimensuelle'){z.textContent='La règle « Jour à fixer plus tard » ne marche pas avec deux réunions par mois : choisissez un rythme mensuel ou plus espacé.';return;}
  var suiteAF=regle==='a_fixer'?' Le jour exact sera fixé plus tard : aucun rappel n\'est envoyé avant (le bureau reçoit une tâche un mois avant).':'';
  if(!n||n===1){z.textContent=(freq==='bimensuelle'?'Deux réunions par mois (la 2e environ 15 jours après la 1re).':'Une réunion chaque mois.')+suiteAF;return;}
  var M=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
  var ref=+((E('conf-recur-ref')||{}).value||9),l=[];
  for(var i=0;i<12;i+=n)l.push(M[(ref+i)%12]);
  z.textContent='Réunions en : '+l.join(', ')+'.'+suiteAF;
}

function toggleJourFixe(){
  var regle=(E('conf-recur-regle')||{}).value;
  var wrap=E('conf-recur-jour-wrap');
  if(wrap)wrap.style.display=regle==='jour_fixe'?'block':'none';
}

function sauverRecurrence(){
  var conf={
    freq:gV('conf-recur-freq'),
    regle:gV('conf-recur-regle'),
    jour:parseEntier(gV('conf-recur-jour'),{fallback:15,min:1,max:31}),
    heure:gV('conf-recur-heure')||'17:00',
    lieu:gV('conf-recur-lieu')||'',
    hote:gV('conf-recur-hote')||'aucun',
    rappel:parseEntier(gV('conf-recur-rappel'),{fallback:0,min:0,max:30}),
    avance:parseEntier(gV('conf-recur-avance'),{fallback:2,min:0,max:30}),
    mois_ref:parseEntier(gV('conf-recur-ref'),{fallback:9,min:0,max:11})
  };
  // Sauvegarder dans Supabase (colonne config_recurrence de l'association)
  if(CA&&CA.id){
    sb.from('associations')
      .update({config_recurrence:conf})
      .eq('id',CA.id)
      .then(function(r){
        if(!r.error){
          CA.config_recurrence=conf; // Mettre à jour le cache local
          // Supprimer l'ancienne entrée localStorage
          try{lsDel('nkap-recurrence');}catch(e){}
        }
      });
  }
  return conf;
}

// Calculer la date d'une réunion selon la règle
function dateSelon(regle, jour, annee, mois){
  var d;
  // Jour à fixer plus tard : date provisoire = dernier jour du mois (réunion marquée date_a_confirmer)
  if(regle==='a_fixer')return new Date(annee,mois+1,0);

  // Tous les X (hebdomadaire) — retourne le premier de ce jour dans le mois
  var joursHebdo={tous_lundis:1,tous_mardis:2,tous_mercredis:3,tous_jeudis:4,tous_vendredis:5,tous_samedis:6,tous_dimanches:0};
  if(joursHebdo[regle]!==undefined){
    d=new Date(annee,mois,1);
    while(d.getDay()!==joursHebdo[regle])d.setDate(d.getDate()+1);
    return d;
  }

  // Nième jour du mois
  var nieme={premier_samedi:{n:1,j:6},deuxieme_samedi:{n:2,j:6},troisieme_samedi:{n:3,j:6},
             premier_dimanche:{n:1,j:0},deuxieme_dimanche:{n:2,j:0},troisieme_dimanche:{n:3,j:0}};
  if(nieme[regle]){
    var cfg=nieme[regle];
    d=new Date(annee,mois,1);
    var count=0;
    while(true){
      if(d.getDay()===cfg.j){count++;if(count===cfg.n)break;}
      d.setDate(d.getDate()+1);
    }
    return d;
  }

  // Dernier samedi/dimanche
  if(regle==='dernier_samedi'||regle==='dernier_dimanche'){
    var target=regle==='dernier_samedi'?6:0;
    d=new Date(annee,mois+1,0);
    while(d.getDay()!==target)d.setDate(d.getDate()-1);
    return d;
  }

  // Jour fixe
  var j=Math.min(jour,new Date(annee,mois+1,0).getDate());
  return new Date(annee,mois,j);
}

function genererReunionsRecurrentes(){
  if(!CA)return;
  var conf=sauverRecurrence();
  var aFixer=conf.regle==='a_fixer';
  if(aFixer&&conf.freq==='bimensuelle'){var rb=E('recur-result');if(rb)rb.innerHTML='<span style="color:var(--red)">La règle « Jour à fixer plus tard » demande un rythme mensuel ou plus espacé.</span>';return;}
  if(!conf.freq){
    var r=E('recur-result');if(r)r.textContent='Récurrence désactivée.';
    return;
  }

  var now=new Date();
  var moisDebut=now.getMonth();
  var anneeDebut=now.getFullYear();
  var avance=conf.avance||2;
  var dates=[];

  var joursHebdo={tous_lundis:1,tous_mardis:2,tous_mercredis:3,tous_jeudis:4,tous_vendredis:5,tous_samedis:6,tous_dimanches:0};
  var isHebdo=joursHebdo[conf.regle]!==undefined;

  // Générer les dates selon la fréquence
  for(var m=0;m<avance*3;m++){
    var mois=(moisDebut+m)%12;
    var annee=anneeDebut+Math.floor((moisDebut+m)/12);

    if(isHebdo){
      // Toutes les occurrences du jour dans le mois
      var dStart=new Date(annee,mois,1);
      var dEnd=new Date(annee,mois+1,0);
      var d=new Date(dStart);
      while(d.getDay()!==joursHebdo[conf.regle])d.setDate(d.getDate()+1);
      while(d<=dEnd){dates.push(new Date(d));d.setDate(d.getDate()+7);}
    } else if(RYTHME_MOIS[conf.freq]){
      // Tous les N mois (1, 2, 3, 4, 6, 12), ancré sur le mois de départ
      if(moisDansRythme(conf,annee,mois))dates.push(dateSelon(conf.regle,conf.jour,annee,mois));
    } else if(conf.freq==='bimensuelle'){
      var d1=dateSelon(conf.regle,conf.jour,annee,mois);
      var d2=new Date(d1);d2.setDate(d2.getDate()+15);
      dates.push(d1);
      if(d2.getMonth()===mois)dates.push(d2);
    }
  }

  // Limiter au nombre de mois d'avance
  var limite=new Date(anneeDebut,moisDebut+avance,1);
  dates=dates.filter(function(d){return d>=now&&d<limite;});

  // Formater les dates
  function padZ(n){return n<10?'0'+n:n;}
  function fmtDate(d){return d.getFullYear()+'-'+padZ(d.getMonth()+1)+'-'+padZ(d.getDate());}
  function fmtNom(d){
    var jours=['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
    var mois2=['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
    return jours[d.getDay()]+' '+d.getDate()+' '+mois2[d.getMonth()]+' '+d.getFullYear();
  }

  if(!dates.length){
    var r=E('recur-result');if(r)r.textContent='Aucune réunion à générer.';
    return;
  }

  // Insérer dans Supabase en évitant les doublons
  // D'abord charger les réunions existantes pour éviter doublons
  sb.from('reunions').select('date_reunion').eq('association_id',CA.id)
  .gte('date_reunion',fmtDate(now)).then(function(res){
    var existantes=new Set((res.data||[]).map(function(r){return r.date_reunion;}));
    // Jour à fixer : une seule réunion par mois, même si la date a déjà été fixée à un autre jour
    var moisPris=new Set((res.data||[]).map(function(r){return String(r.date_reunion).slice(0,7);}));
    var nouvelles=dates.filter(function(d){return aFixer?!moisPris.has(fmtDate(d).slice(0,7)):!existantes.has(fmtDate(d));});

    if(!nouvelles.length){
      var r=E('recur-result');
      if(r)r.innerHTML='<span style="color:var(--accent-ink)">✅ Toutes les réunions sont déjà planifiées.</span>';
      return;
    }

    var inserts=nouvelles.map(function(d){
      return {
        association_id:CA.id,
        titre:aFixer?'Réunion de '+_reuMoisLong(d):'Réunion — '+fmtNom(d),
        date_reunion:fmtDate(d),
        date_a_confirmer:aFixer,
        lieu:conf.lieu||null,
        notes:(conf.heure?'Heure : '+conf.heure+' — ':'')+' Réunion récurrente générée automatiquement',
        presents:[],
        absents:[],
        retards_list:[]
      };
    });

    sb.from('reunions').insert(inserts).then(function(ri){
      var r=E('recur-result');
      if(ri.error){
        if(r)r.innerHTML='<span style="color:var(--red)">❌ Erreur: '+ri.error.message+'</span>';
        return;
      }
      if(r)r.innerHTML='<span style="color:var(--green)">✅ '+nouvelles.length+' réunion(s) générée(s) : '+
        nouvelles.map(aFixer?_reuMoisLong:fmtNom).join(', ')+(aFixer?' (date à fixer plus tard)':'')+'</span>';
      // Mode "bénéficiaire tontine" : renseigner l'hôte des nouvelles réunions
      appliquerHotesTontine();
    });
  });
}

function _reuMoisLong(d){var M=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];return M[d.getMonth()]+' '+d.getFullYear();}

// « Fixer la date » d'une réunion générée avec la règle « Jour à fixer plus tard » :
// la réunion redevient normale (annonce aux membres puis rappels habituels).
function fixerDateReunion(reunId){
  var ru=(window._reunionsCache||[]).find(function(x){return x.id===reunId;});
  var old=E('fixer-date-overlay');if(old)old.remove();
  var mois=ru&&ru.date_reunion?String(ru.date_reunion).slice(0,7):'';
  var o=document.createElement('div');o.id='fixer-date-overlay';
  o.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
  o.innerHTML='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:24px;max-width:380px;width:100%">'+
    '<div style="font-size:16px;font-weight:700;margin-bottom:6px">📌 Fixer la date de la réunion</div>'+
    '<div style="font-size:13px;color:var(--text2);margin-bottom:14px">'+esc(ru?nkDateReu(ru):'')+'. Une fois la date fixée, les membres reçoivent l\'annonce puis les rappels habituels.</div>'+
    '<label style="font-size:12px;color:var(--text2)">Date</label><input type="date" id="fixer-date-val" min="'+td()+'" value="'+(mois&&mois+'-01'>=td()?mois+'-01':td())+'" style="width:100%;margin:4px 0 14px">'+
    '<div id="fixer-date-msg" style="font-size:12px;color:var(--red);min-height:16px;margin-bottom:6px"></div>'+
    '<div style="display:flex;gap:10px"><button class="btn btn-primary" style="flex:1" id="fixer-date-ok">✓ Enregistrer la date</button>'+
    '<button class="btn btn-secondary" onclick="document.getElementById(\'fixer-date-overlay\').remove()">Annuler</button></div></div>';
  document.body.appendChild(o);
  o.addEventListener('click',function(e){if(e.target===o)o.remove();});
  E('fixer-date-ok').addEventListener('click',function(){
    var v=(E('fixer-date-val')||{}).value,msg=E('fixer-date-msg');
    if(!v||!/^\d{4}-\d{2}-\d{2}$/.test(v)){msg.textContent='Choisissez une date.';return;}
    if(v<td()){msg.textContent='La date est déjà passée.';return;}
    var d=new Date(v+'T12:00:00'),J=['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'],Mc=['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
    var b=E('fixer-date-ok');b.disabled=true;b.textContent='Enregistrement…';
    sb.from('reunions').update({date_reunion:v,date_a_confirmer:false,titre:'Réunion — '+J[d.getDay()]+' '+d.getDate()+' '+Mc[d.getMonth()]+' '+d.getFullYear(),
      rappel_envoye:false,rappel_j1_envoye:false,rappel_h2_envoye:false})
      .eq('id',reunId).eq('association_id',CA.id).eq('date_a_confirmer',true).select('id').then(function(r){
        if(r.error||!r.data||!r.data.length){b.disabled=false;b.textContent='✓ Enregistrer la date';msg.textContent=r.error?'Erreur : '+r.error.message:'Cette réunion a déjà une date (page rechargée ?).';return;}
        o.remove();toastOk('📅 Date fixée : les membres seront prévenus');
        if(typeof majTaches==='function')majTaches(true);
        rReuns();
      },function(e){b.disabled=false;b.textContent='✓ Enregistrer la date';msg.textContent='Erreur réseau';});
  });
}
function _btnFixerDate(ru){return ru&&ru.date_a_confirmer?' <button class="btn btn-s btn-sm" style="background:rgba(245,200,66,.15);border:1px solid rgba(245,200,66,.5);color:#8a6a00" onclick="fixerDateReunion(\''+ru.id+'\')">📌 Fixer la date</button>':'';}

// ── Hôte des réunions : lieu = "Chez Prénom Nom — adresse" ──────────
function lieuHote(membreId){
  var m=MC.find(function(x){return x.id===membreId;});
  if(!m)return null;
  var adr=(m.adresse||"").trim();
  return "Chez "+m.prenom+" "+m.nom+(adr?" — "+adr:"");
}

// Lieu → lien Google Maps sur l'adresse (après "Chez X — "). Sans adresse : texte simple.
function lieuMapsUrl(lieu){
  var l=String(lieu||"");
  var adr=l.indexOf(" — ")>=0?l.split(" — ").slice(1).join(" — ").trim():(l.indexOf("Chez ")===0?"":l.trim());
  return adr?"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(adr):"";
}
function lieuLienH(lieu){
  var u=lieuMapsUrl(lieu);
  return u?'<a href="'+u+'" target="_blank" rel="noopener" style="color:var(--accent-ink);text-decoration:underline">'+esc(lieu)+'</a>':esc(lieu||"");
}

// Mode "tontine" : hôte = 1er bénéficiaire (cycle verrouillé/en cours) du mois de chaque
// réunion à venir. Ne touche que les réunions sans hôte, pour garder les changements manuels.
function appliquerHotesTontine(cb){
  var conf=(CA&&CA.config_recurrence)||{};
  if(!CA||conf.hote!=="tontine"){if(cb)cb(0);return;}
  Promise.all([
    sb.from("reunions").select("id,date_reunion").eq("association_id",CA.id).gte("date_reunion",td()).is("hote_membre_id",null),
    sb.from("tontine_tirage").select("membre_id,mois_calendrier,mois_num,tontines(statut)").eq("association_id",CA.id).gte("mois_calendrier",td().slice(0,7))
  ]).then(function(rs){
    var reuns=rs[0].data||[];
    var slots=(rs[1].data||[]).filter(function(s){return s.tontines&&(s.tontines.statut==="verrouille"||s.tontines.statut==="en_cours");});
    slots.sort(function(a,b){return (a.mois_num||0)-(b.mois_num||0);});
    var parMois={};
    slots.forEach(function(s){if(!parMois[s.mois_calendrier])parMois[s.mois_calendrier]=s.membre_id;});
    var ups=reuns.filter(function(r){return parMois[r.date_reunion.slice(0,7)];}).map(function(r){
      var mid=parMois[r.date_reunion.slice(0,7)];
      return sb.from("reunions").update({hote_membre_id:mid,lieu:lieuHote(mid)}).eq("id",r.id);
    });
    Promise.all(ups).then(function(){if(cb)cb(ups.length);});
  });
}

// Planning d'accueil (page Réunions) : changer l'hôte d'une réunion à venir
function changerHoteReunion(reunId,membreId){
  var conf=(CA&&CA.config_recurrence)||{};
  var lieu=membreId?lieuHote(membreId):(conf.lieu||null);
  sb.from("reunions").update({hote_membre_id:membreId||null,lieu:lieu}).eq("id",reunId).eq("association_id",CA.id).then(function(r){
    if(r.error){toastErr("Erreur : "+r.error.message);return;}
    toastOk(membreId?"Hôte enregistré : "+mNm(membreId):"Hôte retiré");
    rReuns();
  });
}

function rPlanningAccueil(){
  var el=E("reun-planning-accueil");if(!el)return;
  var t=td();
  var futures=(window._reunionsCache||[]).filter(function(r){return r.date_reunion>=t;})
    .sort(function(a,b){return a.date_reunion<b.date_reunion?-1:1;});
  if(!futures.length){el.innerHTML="";return;}
  var actifs=MC.filter(function(m){return m.statut==="actif";})
    .sort(function(a,b){return (a.prenom+a.nom).localeCompare(b.prenom+b.nom);});
  var sansAdr=0;
  var rows=futures.map(function(ru){
    var h=ru.hote_membre_id;
    if(h){var mh=MC.find(function(x){return x.id===h;});if(mh&&!(mh.adresse||"").trim())sansAdr++;}
    return '<tr><td style="white-space:nowrap">'+nkDateReu(ru)+_btnFixerDate(ru)+'</td>'+
      '<td><select onchange="changerHoteReunion(\''+ru.id+'\',this.value)" style="min-width:170px">'+
      '<option value="">— Personne —</option>'+
      actifs.map(function(m){return '<option value="'+m.id+'"'+(m.id===h?' selected':'')+'>'+esc(m.prenom+" "+m.nom)+'</option>';}).join("")+
      '</select></td>'+
      '<td style="font-size:12px;color:var(--text2)">'+esc(ru.lieu||"--")+'</td>'+
      '<td id="pl-rep-'+ru.id+'" style="white-space:nowrap;font-size:12px;color:var(--text3)">…</td></tr>';
  }).join("");
  el.innerHTML='<div class="card" style="margin-top:16px"><div class="card-title">🏠 Planning d\'accueil — réunions à venir</div>'+
    '<div style="font-size:12px;color:var(--text3);margin-bottom:10px">Choisissez le membre qui reçoit : le lieu devient « Chez … — adresse » et apparaît dans les rappels email et l\'espace membre.</div>'+
    (sansAdr?'<div class="alert alert-warning" style="margin-bottom:10px">⚠️ '+sansAdr+' hôte(s) sans adresse dans leur fiche membre — complétez-la pour qu\'elle s\'affiche.</div>':'')+
    '<div class="table-wrap"><table><thead><tr><th>Date</th><th>Reçu par</th><th>Lieu</th><th>Réponses</th></tr></thead><tbody>'+rows+'</tbody></table></div></div>';
  _plChargerReponses(futures,actifs);
}

// Colonne « Réponses » : qui a dit « Je viens / Je ne viens pas » (table reunion_reponses)
function _plChargerReponses(futures,actifs){
  if(window._DEMO_MODE||!futures.length){futures.forEach(function(ru){var c=E("pl-rep-"+ru.id);if(c)c.textContent="--";});return;}
  sb.from("reunion_reponses").select("reunion_id,membre_id,reponse,remarque").eq("association_id",CA.id)
    .in("reunion_id",futures.map(function(ru){return ru.id;})).then(function(r){
      var L=(r&&!r.error&&r.data)||[];
      window._plRep={};
      futures.forEach(function(ru){
        var c=E("pl-rep-"+ru.id);if(!c)return;
        var reps=L.filter(function(x){return x.reunion_id===ru.id;}),rep={},rq={};
        reps.forEach(function(x){rep[x.membre_id]=x.reponse;if(x.remarque)rq[x.membre_id]=x.remarque;});
        var nm=function(m){return m.prenom+" "+m.nom+(rq[m.id]?" — "+rq[m.id]:"");};
        var nbRq=actifs.filter(function(m){return rep[m.id]&&rq[m.id];}).length;
        var oui=actifs.filter(function(m){return rep[m.id]==="oui";}).map(nm);
        var non=actifs.filter(function(m){return rep[m.id]==="non";}).map(nm);
        var sans=actifs.filter(function(m){return !rep[m.id]&&m.id!==ru.hote_membre_id;}).map(nm);
        window._plRep[ru.id]={date:ru.date_reunion,oui:oui,non:non,sans:sans};
        c.innerHTML='<button class="btn btn-s btn-sm" onclick="voirReponsesReunion(\''+ru.id+'\')" title="Voir le détail">'+
          '<span style="color:var(--green);font-weight:700">✅ '+oui.length+'</span> · <span style="color:var(--red);font-weight:700">❌ '+non.length+'</span> · <span style="color:var(--text3)">? '+sans.length+'</span>'+(nbRq?' · <span style="color:var(--text2)">'+nbRq+' remarque'+(nbRq>1?'s':'')+'</span>':'')+'</button>';
      });
    },function(){});
}
function voirReponsesReunion(id){
  var x=(window._plRep||{})[id];if(!x)return;
  var bloc=function(t,l){return t+" ("+l.length+")\n"+(l.length?l.map(function(n){return "  • "+n;}).join("\n"):"  —");};
  alert("Réunion du "+fdD(x.date)+"\n\n"+bloc("✅ Viennent",x.oui)+"\n\n"+bloc("❌ Excusés",x.non)+"\n\n"+bloc("❔ Sans réponse",x.sans));
}

function rFC(){
  if(!CA)return;
  var aid=CA.id;
  var sym=(typeof getDevSymbol==="function")?getDevSymbol():"EUR";
  Promise.all([
    sb.from("retards").select("montant,membre_id,motif,date_paiement").eq("association_id",aid).eq("statut","paye"),
    sb.from("amendes").select("montant,membre_id,motif,date_paiement").eq("association_id",aid).eq("statut","paye"),
    sb.from("sorties_caisse").select("*").eq("association_id",aid).order("date_sortie"),
    sb.from("prets_interets").select("beneficiaire_id,interets,interet_retard,date_echeance,motif,fond").eq("association_id",aid).eq("statut","rembourse").eq("fond","caisse"),
    sb.from("soldes_ouverture").select("caisse,montant,date_solde,note").eq("association_id",aid).eq("caisse","principale")
  ]).then(function(rs){
    var entries=[];
    // Solde d'ouverture (kit de démarrage) : première ligne du journal
    ((rs[4]&&rs[4].data)||[]).forEach(function(o){entries.push({date:o.date_solde,type:"Ouverture",mid:null,desc:o.note||"Solde d'ouverture",e:+o.montant,s:0});});
    (rs[0].data||[]).forEach(function(r){entries.push({date:r.date_paiement,type:"Retard",mid:r.membre_id,desc:r.motif||"Retard",e:+r.montant,s:0});});
    (rs[1].data||[]).forEach(function(a){entries.push({date:a.date_paiement,type:"Amende",mid:a.membre_id,desc:a.motif||"Amende",e:+a.montant,s:0});});
    (rs[2].data||[]).forEach(function(so){
      // Ignorer les entrees negatives (anciennes entrees interets precomptes)
      if(+so.montant>0)entries.push({date:so.date_sortie,type:"Sortie",mid:null,desc:so.description,e:0,s:+so.montant});
      else if(+so.montant<0)entries.push({date:so.date_sortie,type:"Interets PI",mid:null,desc:so.description||"Interets pret",e:-so.montant,s:0});
    });
    (rs[3].data||[]).forEach(function(p){
      var totInt=(+p.interets||0)+(+p.interet_retard||0);
      if(totInt>0)entries.push({date:p.date_echeance,type:"Interets PI",mid:p.beneficiaire_id,desc:"Interets pret"+(p.motif?" — "+p.motif:""),e:totInt,s:0});
    });
    entries.sort(function(a,b){return (a.date||"").localeCompare(b.date||"");});
    var totE=entries.reduce(function(s,e){return s+e.e;},0),totS=entries.reduce(function(s,e){return s+e.s;},0);
    sH("caisse-stats",
      '<div class="stat-card green"><div class="stat-label">Total entrees</div><div class="stat-val">'+fmt(totE)+' '+sym+'</div></div>'+
      '<div class="stat-card red"><div class="stat-label">Total sorties</div><div class="stat-val">'+fmt(totS)+' '+sym+'</div></div>'+
      '<div class="sc '+(totE-totS>=0?"y":"r")+'"><div class="stat-label">Solde caisse</div><div class="stat-val">'+fmt(totE-totS)+' '+sym+'</div></div>');
    var BADGE={Retard:"badge-red",Amende:"badge-red",Sortie:"badge-gray","Interets PI":"badge-green",Ouverture:"badge-blue"};
    var run=0;
    sH("caisse-tbody",entries.length?entries.map(function(en){run+=en.e-en.s;
      return "<tr><td>"+fdD(en.date)+"</td><td><span class=\"badge "+(BADGE[en.type]||"badge-gray")+'">'+en.type+"</span></td><td>"+(en.mid?mChip(en.mid):"--")+"</td><td>"+en.desc+"</td>"+
        '<td style="color:var(--green)">'+(en.e?fmt(en.e)+" "+sym:"--")+"</td><td style=\"color:var(--red)\">"+(en.s?fmt(en.s)+" "+sym:"--")+"</td>"+
        '<td style="font-weight:500;color:'+(run>=0?"var(--green)":"var(--red)")+'">'+fmt(run)+" "+sym+"</td></tr>";
    }).join(''):'<tr><td colspan="7"><div class="empty">Aucune operation</div></td></tr>');
  });
}
function addFC(){
  var desc=gV("caisse-desc"),mt=+E("caisse-mt").value,date=E("caisse-dt").value;
  if(!desc||!mt||!date){alert("Remplissez tous les champs.");return;}
  sb.from("sorties_caisse").insert({association_id:CA.id,description:desc,montant:mt,date_sortie:date}).then(function(){E("caisse-desc").value="";E("caisse-mt").value="";rFC();(function(){var _p=E("page-fond-caisse");if(_p){var _t=_p.querySelectorAll(".tab");if(_t.length)_t[0].click();}})();});
}
function rFK(){
  if(!CA)return;
  var aid=CA.id;
  Promise.all([sb.from("cotisations").select("montant,membre_id,mois,date_paiement").eq("association_id",aid).eq("statut","paye"),sb.from("virements_cotisation").select("*").eq("association_id",aid).order("date_virement"),sb.from("soldes_ouverture").select("caisse,montant,date_solde,note").eq("association_id",aid).eq("caisse","cotisations")]).then(function(rs){
    var entries=[];
    ((rs[2]&&rs[2].data)||[]).forEach(function(o){entries.push({date:o.date_solde,type:"Ouverture",mid:null,desc:o.note||"Solde d'ouverture",e:+o.montant,s:0});});
    (rs[0].data||[]).forEach(function(c){entries.push({date:c.date_paiement,type:"Cotisation",mid:c.membre_id,desc:"Cotisation "+(c.mois||""),e:+c.montant,s:0});});
    (rs[1].data||[]).forEach(function(v){entries.push({date:v.date_virement,type:"Virement",mid:v.membre_id,desc:v.motif||"Virement",e:0,s:+v.montant});});
    entries.sort(function(a,b){return (a.date||"").localeCompare(b.date||"");});
    var totE=entries.reduce(function(s,e){return s+e.e;},0),totS=entries.reduce(function(s,e){return s+e.s;},0),solde=totE-totS;
    sH("fondcot-stats",
      '<div class="stat-card green"><div class="stat-label">Total cotisations</div><div class="stat-val">'+fmt(totE)+' '+getSym()+'</div></div>'+
      '<div class="stat-card red"><div class="stat-label">Total virements</div><div class="stat-val">'+fmt(totS)+' '+getSym()+'</div></div>'+
      '<div class="sc '+(solde>=0?"b":"r")+'"><div class="stat-label">Solde fond cotisation</div><div class="stat-val">'+fmt(solde)+' '+getSym()+'</div></div>');
    var sv=E("vir-solde");if(sv)sv.innerHTML='<div class="alert alert-warning" style="margin-top:10px">Solde disponible: <strong>'+fmt(Math.max(0,solde))+' '+getSym()+'</strong></div>';
    var BADGE={Cotisation:"badge-yellow",Virement:"badge-blue",Ouverture:"badge-green"};
    var run=0;
    sH("fondcot-tbody",entries.length?entries.map(function(en){run+=en.e-en.s;
      return "<tr><td>"+fdD(en.date)+"</td><td><span class=\"badge "+(BADGE[en.type]||"badge-gray")+'">'+en.type+"</span></td><td>"+(en.mid?mChip(en.mid):"--")+"</td><td>"+en.desc+"</td>"+
        '<td style="color:var(--green)">'+(en.e?fmt(en.e)+' '+getSym():"--")+"</td><td style=\"color:var(--red)\">"+(en.s?fmt(en.s)+' '+getSym():"--")+"</td>"+
        '<td style="font-weight:500;color:'+(run>=0?"var(--green)":"var(--red)")+'">'+fmt(run)+' '+getSym()+'</td></tr>';
    }).join(''):'<tr><td colspan="7"><div class="empty">Aucune operation</div></td></tr>');
  });
}
function addVir(){
  var mid=gV("vir-membre"),mt=+E("vir-mt").value,date=E("vir-dt").value,motif=gV("vir-mo");
  if(!mid||!mt||!date){alert("Remplissez tous les champs.");return;}
  sb.from("virements_cotisation").insert({association_id:CA.id,membre_id:mid,montant:mt,date_virement:date,motif:motif||null}).then(function(){rFK();(function(){var _p=E("page-fond-cotisation");if(_p){var _t=_p.querySelectorAll(".tab");if(_t.length)_t[0].click();}})();});
}
function mRetard(heure){
  if(!heure)return 0;
  var parts=heure.split(":"),h=+parts[0],m=+parts[1],mins=h*60+m;
  var t1=(CA&&CA.heure_reunion)||"17:30",t2=(CA&&CA.tranche1_max)||"18:00",t3=(CA&&CA.tranche2_max)||"19:00",t4=(CA&&CA.tranche3_max)||"20:00";
  var p1=t1.split(":"),t1m=+p1[0]*60+(+p1[1]);
  var p2=t2.split(":"),t2m=+p2[0]*60+(+p2[1]);
  var p3=t3.split(":"),t3m=+p3[0]*60+(+p3[1]);
  var p4=t4.split(":"),t4m=+p4[0]*60+(+p4[1]);
  if(mins<t1m)return 0;
  if(mins<t2m)return (CA&&CA.tranche1_montant)||2.5;
  if(mins<t3m)return (CA&&CA.tranche2_montant)||5;
  if(mins<t4m)return (CA&&CA.tranche3_montant)||10;
  return 0;
}
function nbAbsSaison(mid,reuns,excl){
  var deb=debut();
  return reuns.filter(function(r){return r.id!==excl&&(r.absents||[]).indexOf(mid)>=0&&r.date_reunion>=deb;}).length;
}
// pReun: version unifiee

// upRP: version unifiee

// saveReun défini plus bas (version avec anti-double-click)
function rReuns(){
  if(!CA)return;
  var sai=saison(),deb=debut(),nxt=ds2(sai);
  var infoEl=E("reun-saison-info");if(infoEl)infoEl.textContent="Saison "+sai+" -- Depuis le "+fdD(deb)+" -- Prochain reset: "+fdD(nxt);
  initCloturerSaison();
  sb.from("reunions").select("*").eq("association_id",CA.id).limit(500).order("date_reunion",{ascending:false}).then(function(r){
    var reuns=r.data||[];
    window._reunionsCache=reuns;
    remplirFiltreSaisonReun(reuns,sai);
    rReunsTable();
    rPlanningAccueil();
    var reunSai=reuns.filter(function(r){return r.date_reunion>=deb&&r.date_reunion<=td();});
    var tot=reunSai.length,nbS=(CA&&CA.nb_absences_avant_amende)||3;
    sH("reun-suivi-tbody",MC.filter(function(m){return m.statut==="actif";}).map(function(m){
      var nbP=reunSai.filter(function(r){return (r.presents||[]).indexOf(m.id)>=0;}).length;
      var nbRet=reunSai.filter(function(r){return (r.retards_list||[]).some(function(x){return x.membreId===m.id&&x.montant>0;});}).length;
      var nbA=reunSai.filter(function(r){return (r.absents||[]).indexOf(m.id)>=0;}).length;
      var pct=tot?Math.round(nbP/tot*100):100;
      var col=pct>=80?"var(--green)":pct>=50?"var(--orange)":"var(--red)";
      return "<tr><td>"+mChip(m.id)+"</td><td>"+tot+"</td>"+
        '<td><div style="display:flex;align-items:center;gap:6px"><div class="progress" style="width:60px"><div class="progress-bar" style="width:'+pct+"%;background:"+col+'"></div></div><span style="font-size:11px">'+nbP+" ("+pct+"%)</span></div></td>"+
        "<td>"+(nbRet?'<span class="badge by">'+nbRet+"</span>":"0")+"</td>"+
        "<td>"+(nbA?'<span class="badge '+(nbA>=nbS?"badge-red":"badge-yellow")+'">'+nbA+(nbA>=nbS?" !":"")+"</span>":"0")+"</td>"+
        "<td>"+(nbA>=nbS?'<span class="badge br">Amende active</span>':"<span style=\"color:var(--text3)\">--</span>")+"</td></tr>";
    }).join('')||'<tr><td colspan="6"><div class="empty">Aucun membre actif</div></td></tr>');
  });
}

// Remplit le select "Saison" du filtre à partir des saisons réellement
// présentes dans les réunions chargées (évite de lister des saisons vides).
function remplirFiltreSaisonReun(reuns,saisonCourante){
  var sel=E("reun-filtre-saison");
  if(!sel)return;
  var saisons=Array.from(new Set(reuns.map(function(r){return saisonDe(r.date_reunion);}))).sort(function(a,b){return b-a;});
  if(saisons.indexOf(saisonCourante)===-1)saisons.unshift(saisonCourante);
  var cur=sel.value||String(saisonCourante);
  sel.innerHTML='<option value="toutes">Toutes les saisons</option>'+
    saisons.map(function(s){return '<option value="'+s+'">Saison '+(s-1)+'-'+s+'</option>';}).join('');
  sel.value=saisons.map(String).indexOf(cur)!==-1?cur:String(saisonCourante);
}

// Ré-affiche le tableau des réunions à partir du cache, filtré par saison
// et par recherche texte (titre / lieu) — évite de redéfiler dans 12+ réunions.
function rReunsTable(){
  var reuns=window._reunionsCache||[];
  var selSaison=E("reun-filtre-saison"),selRech=E("reun-filtre-recherche");
  var saisonVal=selSaison?selSaison.value:"toutes";
  var rech=(selRech?selRech.value:"").trim().toLowerCase();
  if(saisonVal&&saisonVal!=="toutes"){
    reuns=reuns.filter(function(r){return String(saisonDe(r.date_reunion))===saisonVal;});
  }
  if(rech){
    reuns=reuns.filter(function(r){return (r.titre||"").toLowerCase().indexOf(rech)!==-1||(r.lieu||"").toLowerCase().indexOf(rech)!==-1;});
  }
  var cptEl=E("reun-filtre-count");
  if(cptEl)cptEl.textContent=reuns.length+" réunion(s)";
  sH("reun-tbody",reuns.length?reuns.map(function(ru){
    var aH=(ru.presents||[]).filter(function(id){return !(ru.retards_list||[]).find(function(x){return x.membreId===id&&x.montant>0;});});
    var enR=(ru.retards_list||[]).filter(function(x){return x.montant>0;});
    return "<tr><td>"+nkDateReu(ru)+_btnFixerDate(ru)+"</td><td>"+esc(ru.titre)+(ru.lieu?'<div style="font-size:11px;color:var(--text3);margin-top:2px">📍 '+esc(ru.lieu)+'</div>':'')+"</td>"+
      "<td><div style=\"display:flex;flex-wrap:wrap;gap:3px\">"+aH.map(function(id){return avEl(id);}).join("")+(aH.length===0?"<span>--</span>":"")+"</div></td>"+
      "<td><div style=\"display:flex;flex-wrap:wrap;gap:3px\">"+enR.map(function(x){return '<div style="position:relative">'+avEl(x.membreId)+'<span style="position:absolute;top:-3px;right:-3px;background:var(--accent);color:#000;font-size:8px;border-radius:8px;padding:0 2px;font-weight:700">'+fmt(x.montant)+"</span></div>";}).join("")+(enR.length===0?"<span>--</span>":"")+"</div></td>"+
      "<td><div style=\"display:flex;flex-wrap:wrap;gap:3px\">"+(ru.absents||[]).map(function(id){return '<div style="opacity:.4">'+avEl(id)+"</div>";}).join("")+((ru.absents||[]).length===0?'<span class="badge bg">Tous</span>':"")+"</div></td>"+
      '<td style="display:flex;gap:4px;flex-wrap:wrap">'+
      '<button class="btn btn-s btn-sm" onclick="detReun(\''+ru.id+'\')">Détail</button>'+
      '<button class="btn btn-s btn-sm" style="background:var(--accent-light);border-color:rgba(26,158,122,.3);color:var(--accent-ink)" onclick="genererPV(\''+ru.id+'\')">📄 PV</button>'+
      (ru.pv_valide
        ? '<button class="btn btn-s btn-sm" style="background:rgba(26,158,122,.15);border:1px solid var(--green);color:var(--green)" onclick="devaliderPV(\''+ru.id+'\')" title="PV validé — cliquer pour retirer">✓ Validé</button>'
        : '<button class="btn btn-s btn-sm" style="background:rgba(245,200,66,.12);border:1px solid rgba(245,200,66,.4);color:#a07a00" onclick="validerPV(\''+ru.id+'\')" title="Valider ce PV pour les membres">Valider PV</button>'
      )+
      '</td></tr>';
  }).join(''):'<tr><td colspan="6"><div class="empty">Aucune reunion</div></td></tr>');
}
function genererPVMembre(reunId){
  // Vérifie que le PV est bien validé avant de générer
  sb.from("reunions").select("pv_valide").eq("id",reunId).eq("association_id",window._mbAid||CA.id).single().then(function(r){
    if(!r.data||!r.data.pv_valide){
      toastErr("Ce PV n'est pas encore disponible.");return;
    }
    // Même fonction que l'admin, SANS l'annexe financière détaillée (réservée au bureau)
    genererPV(reunId,true);
  });
}

function validerPV(reunId){
  if(!confirm("Valider ce PV ?\n\nLes membres pourront le télécharger depuis leur espace."))return;
  sb.from("reunions").update({pv_valide:true}).eq("id",reunId).eq("association_id",CA.id).then(function(r){
    if(r.error){toastErr("Erreur : "+r.error.message);return;}
    toastOk("PV validé — visible pour les membres.");
    rReuns();
    envoyerAnnexeBureau(reunId);
  });
}

// Copie de sauvegarde : PV + annexe financière envoyés par mail au président, au trésorier et au
// commissaire aux comptes (destinataires choisis par le serveur, jamais par le navigateur)
function envoyerAnnexeBureau(reunId){
  var h=location.hostname;
  if(h==='127.0.0.1'||h==='localhost'){console.log('[PV] copie bureau : skip (local)');return;}
  genererPV(reunId,false,function(html,ru){
    if(!html)return;
    sb.auth.getSession().then(function(s){
      var token=s&&s.data&&s.data.session&&s.data.session.access_token;
      if(!token)return;
      fetch('/.netlify/functions/send-email',{method:'POST',
        headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
        body:JSON.stringify({template:'annexe_pv',to:'bureau',subject:'PV et situation financière — '+(CA.nom||''),
          data:{assoc:CA.nom,association_id:CA.id,reunion:ru.titre||'',date:ru.date_reunion,fichier:html}})
      }).then(function(r){return r.json();}).then(function(d){
        if(d&&d.success&&d.envoye)toastOk("Copie du PV envoyée au bureau ("+d.envoye+" destinataire"+(d.envoye>1?"s":"")+").");
        else console.warn('[PV] copie bureau',d);
      }).catch(function(e){console.warn('[PV] copie bureau',e);});
    });
  });
}

function devaliderPV(reunId){
  if(!confirm("Retirer la validation de ce PV ?\n\nLes membres ne pourront plus le télécharger."))return;
  sb.from("reunions").update({pv_valide:false}).eq("id",reunId).eq("association_id",CA.id).then(function(r){
    if(r.error){toastErr("Erreur : "+r.error.message);return;}
    toastOk("Validation retirée.");
    rReuns();
  });
}

