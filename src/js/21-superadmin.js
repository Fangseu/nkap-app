// ================================================================
// SUPERADMIN
// ================================================================
var SA_ALL_ASSOC = [];
var CURRENT_REUN_ID = null;


function chargerLogoAsso(inp){
  var file=inp.files[0];if(!file)return;
  if(file.size>2*1024*1024){alert("Image trop grande (max 2 Mo). Veuillez choisir une image plus petite.");inp.value="";return;}
  var reader=new FileReader();
  reader.onload=function(e){
    var dataUrl=e.target.result;
    var img=document.getElementById('conf-logo-img');
    var noImg=document.getElementById('conf-logo-noimg');
    var hidden=document.getElementById('conf-logo-preview-data');
    var rmBtn=document.getElementById('conf-logo-remove');
    if(img){img.src=dataUrl;img.style.display='block';}
    if(noImg)noImg.style.display='none';
    if(hidden)hidden.value=dataUrl;
    if(rmBtn)rmBtn.style.display='block';
    // Mise a jour immediate du dashboard et sidebar
    if(typeof CA!=='undefined'&&CA)CA.logo_url=dataUrl;
    updateDashBanner();
  };
  reader.readAsDataURL(file);
}
function supprimerLogoAsso(){
  var img=document.getElementById('conf-logo-img');
  var noImg=document.getElementById('conf-logo-noimg');
  var hidden=document.getElementById('conf-logo-preview-data');
  var rmBtn=document.getElementById('conf-logo-remove');
  if(img){img.src='';img.style.display='none';}
  if(noImg)noImg.style.display='block';
  if(hidden)hidden.value='';
  if(rmBtn)rmBtn.style.display='none';
  if(typeof CA!=='undefined'&&CA)CA.logo_url='';
  updateDashBanner();
  document.getElementById('conf-logo-input').value='';
}
function checkSuperAdmin() {
  if (!CU) return;
  IS_SUPERADMIN = (CU.email === SUPERADMIN_EMAIL);
  window._isSuperAdmin = IS_SUPERADMIN;
  var navSA = document.getElementById('nav-sa-section');
  if (navSA) navSA.style.display = IS_SUPERADMIN ? 'block' : 'none';
  // Zone de danger — visible uniquement pour le superadmin
  var dangerZone = document.getElementById('conf-danger-zone');
  if (dangerZone) dangerZone.style.display = IS_SUPERADMIN ? 'block' : 'none';
  var dangerZoneOld = document.getElementById('conf-danger-zone-old');
  if (dangerZoneOld) dangerZoneOld.style.display = 'none'; // Toujours cachée (remplacée)
}

async function rSuperAdmin() {
  if (!IS_SUPERADMIN) { alert('Accès refusé.'); return; }

  // ── Charger toutes les associations ──────────────────────────────
  var ra = await sb.from('associations').select('*').order('created_at', {ascending:false});
  SA_ALL_ASSOC = ra.data || [];

  // ── Compter membres par association ──────────────────────────────
  // La table membres n'est lisible que pour ses propres associations : la fonction sa_compte_membres
  // (réservée au super-admin) renvoie seulement les compteurs de toutes les associations.
  var mCount = {};
  var rc = await sb.rpc('sa_compte_membres');
  if (!rc.error) {
    (rc.data || []).forEach(function(x) { mCount[x.association_id] = +x.nb || 0; });
  } else {
    var rm = await sb.from('membres').select('association_id');
    (rm.data || []).forEach(function(m) { mCount[m.association_id] = (mCount[m.association_id] || 0) + 1; });
  }

  var total    = SA_ALL_ASSOC.length;
  var nbPlan = function(p){return SA_ALL_ASSOC.filter(function(a){return (a.plan||'gratuit')===p;}).length;};
  // Revenu récurrent : seulement les abonnements Stripe en cours (actif ou résilié en fin de période)
  var stripeOk = function(a){return a.stripe_statut==='actif'||a.stripe_statut==='annule_fin';};
  var mensuels = SA_ALL_ASSOC.filter(function(a){return a.plan==='mensuel'&&stripeOk(a);}).length;
  var annuels  = SA_ALL_ASSOC.filter(function(a){return a.plan==='annuel'&&stripeOk(a);}).length;
  var lifetimes= nbPlan('a_vie');
  var deuxAns  = SA_ALL_ASSOC.filter(function(a){return a.plan==='deux_ans'&&stripeOk(a);}).length;
  var troisAns = SA_ALL_ASSOC.filter(function(a){return a.plan==='trois_ans'&&stripeOk(a);}).length;
  var essais   = nbPlan('essai'), offerts = nbPlan('offert');
  var anciens  = SA_ALL_ASSOC.filter(function(a){return ['gratuit','abonnement','pro','starter','lifetime'].indexOf(a.plan||'gratuit')>=0;}).length;
  var totalMembres = Object.values(mCount).reduce(function(s,n){return s+n;},0);
  var revMensuel = mensuels * NK_OFFRES.mensuel.prix + annuels * NK_OFFRES.annuel.prix / 12 + deuxAns * NK_OFFRES.deux_ans.prix / 24 + troisAns * NK_OFFRES.trois_ans.prix / 36;
  var bientot = SA_ALL_ASSOC.filter(function(a){var e=nkAboEtat(a);return e.statut==='bientot'||e.statut==='grace';}).length;

  // ── Stats cards ──────────────────────────────────────────────────
  sH('sa-stats',
    '<div class="stat-card yellow"><div class="stat-label">Associations totales</div><div class="stat-val">'+total+'</div></div>'+
    '<div class="stat-card green"><div class="stat-label">Membres totaux</div><div class="stat-val">'+totalMembres+'</div></div>'+
    '<div class="stat-card blue"><div class="stat-label">Clients payants</div><div class="stat-val">'+(mensuels+annuels+deuxAns+troisAns+lifetimes)+'</div></div>'+
    '<div class="stat-card green"><div class="stat-label">Revenu mensuel récurrent</div><div class="stat-val">'+fmt(revMensuel)+' €</div></div>'+
    '<div class="stat-card yellow"><div class="stat-label">Fin dans 7 j / en grâce</div><div class="stat-val">'+bientot+'</div></div>'
  );

  // ── Détail revenus ────────────────────────────────────────────────
  sH('sa-rev-detail',
    '<div style="display:flex;flex-direction:column;gap:8px;font-size:13px">'+
    '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)"><span>Mensuel × '+mensuels+'</span><span style="color:var(--green)">'+fmt(mensuels*NK_OFFRES.mensuel.prix)+' €/mois</span></div>'+
    '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)"><span>Annuel × '+annuels+'</span><span style="color:var(--green)">'+fmt(annuels*NK_OFFRES.annuel.prix/12)+' €/mois</span></div>'+
    '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)"><span>2 ans × '+deuxAns+'</span><span style="color:var(--green)">'+fmt(deuxAns*NK_OFFRES.deux_ans.prix/24)+' €/mois</span></div>'+
    '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)"><span>3 ans × '+troisAns+'</span><span style="color:var(--green)">'+fmt(troisAns*NK_OFFRES.trois_ans.prix/36)+' €/mois</span></div>'+
    (lifetimes?'<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)"><span>À vie (ancienne offre) × '+lifetimes+'</span><span style="color:var(--text3)">Ponctuel</span></div>':'')+
    '<div style="display:flex;justify-content:space-between;padding:10px 0;font-weight:700"><span>Total mensuel</span><span style="color:var(--accent-ink);font-size:18px">'+fmt(revMensuel)+' €</span></div>'+
    '</div>'
  );

  // ── Répartition plans ─────────────────────────────────────────────
  var plans = [
    {label:'Essai', count:essais, color:'var(--yellow)'},
    {label:'Mensuel', count:nbPlan('mensuel'), color:'var(--accent)'},
    {label:'Annuel', count:nbPlan('annuel'), color:'var(--green)'},
    {label:'2 ans', count:nbPlan('deux_ans'), color:'#9b72e8'},
    {label:'3 ans', count:nbPlan('trois_ans'), color:'#6d28d9'},
    {label:'À vie (ancienne offre)', count:lifetimes, color:'var(--text2)'},
    {label:'Offert', count:offerts, color:'var(--blue)'},
    {label:'Anciens plans (sans limite)', count:anciens, color:'var(--text3)'}
  ];
  var chartHtml = plans.map(function(p){
    var pct = total > 0 ? Math.round(p.count/total*100) : 0;
    return '<div style="margin-bottom:10px">'+
      '<div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">'+
      '<span>'+p.label+'</span><span style="color:'+p.color+'">'+p.count+' ('+pct+'%)</span></div>'+
      '<div style="height:6px;background:var(--border);border-radius:3px">'+
      '<div style="height:100%;border-radius:3px;background:'+p.color+';width:'+pct+'%"></div></div></div>';
  }).join('');
  sH('sa-plans-chart', chartHtml);

  // ── Dernières inscriptions ────────────────────────────────────────
  var recentes = SA_ALL_ASSOC.slice(0,5);
  sH('sa-recentes', recentes.length ? recentes.map(function(a){
    return '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);font-size:13px">'+
      '<div><div style="font-weight:500">'+esc(a.nom||'Sans nom')+'</div>'+
      '<div style="font-size:11px;color:var(--text3)">'+fdD(a.created_at)+'</div></div>'+
      saPlanBadge(a)+
      '</div>';
  }).join('') : '<div class="empty">Aucune association</div>');

  // ── Liste associations ────────────────────────────────────────────
  sH('sa-count-badge', total + ' association'+(total>1?'s':''));
  renderSAAssocList(SA_ALL_ASSOC, mCount);

  // ── Alertes système ───────────────────────────────────────────────
  var alerts = [];
  SA_ALL_ASSOC.forEach(function(a) {
    var nb = mCount[a.id] || 0;
    var plan = a.plan || 'gratuit';
    var limit = a.membre_limit || (plan==='gratuit'?10:0);
    if (limit > 0 && nb >= limit * 0.8) {
      alerts.push(
        '<div style="background:rgba(245,200,66,.06);border:1px solid rgba(245,200,66,.25);border-radius:10px;padding:12px 16px;margin-bottom:8px">'+
        '<div style="display:flex;justify-content:space-between;align-items:center">'+
        '<div><strong style="font-size:13px">'+esc(a.nom||'Association')+'</strong>'+
        '<div style="font-size:12px;color:var(--text3)">'+nb+'/'+limit+' membres — approche la limite</div></div>'+
        '<button onclick="saOuvrirModifier(\''+a.id+'\')" style="background:var(--accent);color:var(--on-accent);border:none;border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer">Modifier</button>'+
        '</div></div>'
      );
    }
  });
  sH('sa-sys-alerts', alerts.length ? alerts.join('') : '<div class="empty" style="padding:20px;text-align:center;color:var(--text3)">✅ Aucune alerte système</div>');

  // ── Peupler le select modifier ────────────────────────────────────
  var opts = '<option value="">-- Choisir --</option>' +
    SA_ALL_ASSOC.map(function(a) {
      return '<option value="'+a.id+'">'+esc(a.nom||'Sans nom')+' ['+((a.plan)||'gratuit')+'] — '+(mCount[a.id]||0)+' membres</option>';
    }).join('');
  var sel = E('sa-sel-assoc'); if (sel) sel.innerHTML = opts;
}

function renderSAAssocList(assocs, mCount){
  if(!assocs.length){sH('sa-assoc-list','<div class="empty" style="padding:30px;text-align:center">Aucune association</div>');return;}
  var html = assocs.map(function(a){
    var nb = mCount ? (mCount[a.id]||0) : '?';
    var plan = a.plan||'gratuit';
    var planBadge = plan==='pro'?'badge-blue':plan==='starter'||plan==='abonnement'?'badge-yellow':plan==='lifetime'?'badge-purple':'badge-gray';
    var daysOld = Math.floor((Date.now()-new Date(a.created_at))/(864e5));
    return '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:14px 16px;margin-bottom:8px">'+
      '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">'+
      '<div style="flex:1;min-width:180px">'+
      '<div style="font-size:14px;font-weight:600;color:var(--text)">'+esc(a.nom||'Sans nom')+'</div>'+
      '<div style="font-size:11px;color:var(--text3);margin-top:2px">'+
      nb+' membre(s) · Créée il y a '+daysOld+' jour(s)'+
      (a.devise?' · '+a.devise:'')+
      '</div></div>'+
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">'+
      saPlanBadge(a)+
      '<button onclick="saOuvrirModifier(\''+a.id+'\')" style="background:var(--bg3);border:1px solid var(--border);color:var(--text2);border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer">✏️ Modifier</button>'+
      '<button onclick="saImpersonner(\''+a.id+'\')" style="background:rgba(45,122,79,.1);border:1px solid rgba(45,122,79,.2);color:var(--green);border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer">👁 Voir</button>'+
      '<button onclick="saConfirmerSuppression(\''+a.id+'\',\''+escJs(a.nom||'Association')+'\')" style="background:rgba(244,100,95,.08);border:1px solid rgba(244,100,95,.2);color:var(--red);border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer">🗑</button>'+
      '</div></div></div>';
  }).join('');
  sH('sa-assoc-list', html);
}

function filterSAAssoc(){
  var q = (E('sa-search')||{}).value||'';
  var plan = (E('sa-filter-plan')||{}).value||'';
  var rm = {}; // recount not available after filter, skip
  var filtered = SA_ALL_ASSOC.filter(function(a){
    var matchQ = !q || (a.nom||'').toLowerCase().includes(q.toLowerCase());
    var matchP = !plan || (a.plan||'gratuit')===plan;
    return matchQ && matchP;
  });
  sH('sa-count-badge', filtered.length+' / '+SA_ALL_ASSOC.length+' association(s)');
  renderSAAssocList(filtered, null);
}

function saOuvrirModifier(id){
  G('sa-modifier');
  var sel=E('sa-sel-assoc');if(sel)sel.value=id;
  loadSAAssoc();
}

function saImpersonner(id){
  var a=SA_ALL_ASSOC.find(function(x){return x.id===id;});
  if(!a)return;
  alert('👁 Mode aperçu : '+a.nom+'\n\nCette fonctionnalité sera disponible dans la prochaine version.\nElle permettra au superadmin de naviguer dans l\'espace d\'une association sans se connecter avec son compte.');
}

function saConfirmerSuppression(id, nom){
  if(!confirm('⚠️ Supprimer l\'association "'+nom+'" ?\n\nToutes les données seront perdues. Cette action est IRRÉVERSIBLE.'))return;
  if(!confirm('🚨 DERNIÈRE CONFIRMATION\n\nTaper OK pour supprimer définitivement "'+nom+'"'))return;
  sb.from('associations').delete().eq('id',id).then(function(r){
    if(r.error){toastErr('Erreur: '+r.error.message);return;}
    SA_ALL_ASSOC=SA_ALL_ASSOC.filter(function(a){return a.id!==id;});
    rSuperAdmin();
    G('sa-associations');
    var t=document.createElement('div');
    t.style.cssText='position:fixed;top:24px;left:50%;transform:translateX(-50%);background:var(--red);color:#fff;padding:12px 24px;border-radius:10px;font-size:14px;font-weight:700;z-index:9999';
    t.textContent='✅ Association supprimée';
    document.body.appendChild(t);setTimeout(function(){t.remove();},3000);
  });
}


function quickEditAssoc(id) {
  saOuvrirModifier(id);
}

function loadSAAssoc() {
  var id = (E('sa-sel-assoc') || {}).value;
  if (!id) return;
  var a = SA_ALL_ASSOC.find(function(x) { return x.id === id; });
  if (!a) return;
  var plan = E('sa-plan'); if (plan) plan.value = a.plan || 'gratuit';
  var limit = E('sa-limit'); if (limit) limit.value = a.membre_limit || 0;
  var fin = E('sa-plan-fin'); if (fin) fin.value = a.plan_expire_at ? new Date(a.plan_expire_at).toLocaleDateString('sv-SE') : '';
  var et = nkAboEtat(a);
  // Afficher les infos de l'association
  sH('sa-assoc-info',
    '<div style="background:var(--bg3);border-radius:8px;padding:12px;font-size:13px;color:var(--text2)">'+
    '<strong style="color:var(--text)">'+esc(a.nom||'Sans nom')+'</strong><br>'+
    'Devise : '+(a.devise||'EUR')+' · '+
    'Créée le : '+fdD(a.created_at)+
    (a.slug?'<br>Slug : '+esc(a.slug):'')+
    '<br>Abonnement : '+esc(NK_PLAN_LIB[a.plan]||a.plan||'gratuit')+(a.plan_expire_at?' · fin le '+_aboDate(new Date(a.plan_expire_at)):' · sans date de fin')+
    (a.stripe_statut?' · Stripe : '+esc(a.stripe_statut):'')+(et.statut==='lecture'?' · <b style="color:var(--red)">lecture seule</b>':et.statut==='grace'?' · <b style="color:var(--orange)">période de grâce</b>':'')+
    '</div>'
  );
}

async function saveSAAssoc() {
  if (!IS_SUPERADMIN) return;
  var id = (E('sa-sel-assoc') || {}).value;
  if (!id) { alert('Choisissez une association.'); return; }
  var plan = (E('sa-plan') || {}).value || 'gratuit';
  var limit = +(E('sa-limit') || {}).value || 0;
  var finV = (E('sa-plan-fin') || {}).value || '';
  var finIso = finV ? new Date(finV + 'T23:59:59').toISOString() : null;
  if (plan === 'a_vie') finIso = null;
  var r = await sb.from('associations').update({plan: plan, membre_limit: limit, plan_expire_at: finIso}).eq('id', id);
  var msg = E('sa-msg');
  if (r.error) {
    if(msg){msg.className='alert alert-error';msg.textContent='Erreur: '+r.error.message;msg.classList.remove('hidden');}
  } else {
    if(msg){msg.className='alert alert-success';msg.textContent='✅ Association mise à jour !';msg.classList.remove('hidden');}
    var idx = SA_ALL_ASSOC.findIndex(function(x) { return x.id === id; });
    if (idx >= 0) { SA_ALL_ASSOC[idx].plan = plan; SA_ALL_ASSOC[idx].membre_limit = limit; SA_ALL_ASSOC[idx].plan_expire_at = finIso; }
    rSuperAdmin();
  }
  if(msg)setTimeout(function(){msg.classList.add('hidden');}, 3000);
}




// Badge d'abonnement (liste des associations) : offre + état de la date de fin
function saPlanBadge(a){
  var p=a.plan||'gratuit',e=nkAboEtat(a);
  var cl=p==='a_vie'||p==='lifetime'?'badge-purple':p==='mensuel'||p==='annuel'||p==='deux_ans'||p==='trois_ans'?'badge-blue':p==='essai'?'badge-yellow':p==='offert'?'badge-green':'badge-gray';
  var suite=e.statut==='lecture'?' · lecture seule':e.statut==='grace'?' · grâce':e.statut==='bientot'?' · '+e.jours+' j':'';
  return '<span class="badge '+cl+'">'+esc(NK_PLAN_LIB[p]||p)+suite+'</span>';
}
// « Offrir du temps » : ajoute n mois à la date de fin (ou à aujourd'hui si elle est passée / vide)
function saAboAjouter(n){
  var c=E('sa-plan-fin');if(!c)return;
  var base=c.value?new Date(c.value+'T12:00:00'):new Date();
  if(base<new Date())base=new Date();
  base.setMonth(base.getMonth()+n);
  c.value=base.toLocaleDateString('sv-SE');
  var p=E('sa-plan');if(p&&['essai','gratuit'].indexOf(p.value)>=0)p.value='offert';
}
