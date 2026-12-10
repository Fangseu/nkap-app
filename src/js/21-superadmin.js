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
  var gratuits = SA_ALL_ASSOC.filter(function(a){return !a.plan||a.plan==='gratuit'||a.plan==='essai';}).length;
  var starters = SA_ALL_ASSOC.filter(function(a){return a.plan==='starter'||a.plan==='abonnement';}).length;
  var pros     = SA_ALL_ASSOC.filter(function(a){return a.plan==='pro';}).length;
  var lifetimes= SA_ALL_ASSOC.filter(function(a){return a.plan==='lifetime';}).length;
  var totalMembres = Object.values(mCount).reduce(function(s,n){return s+n;},0);
  var revMensuel = starters * 5 + pros * 15;

  // ── Stats cards ──────────────────────────────────────────────────
  sH('sa-stats',
    '<div class="stat-card yellow"><div class="stat-label">Associations totales</div><div class="stat-val">'+total+'</div></div>'+
    '<div class="stat-card green"><div class="stat-label">Membres totaux</div><div class="stat-val">'+totalMembres+'</div></div>'+
    '<div class="stat-card blue"><div class="stat-label">Plans payants</div><div class="stat-val">'+(starters+pros+lifetimes)+'</div></div>'+
    '<div class="stat-card green"><div class="stat-label">Revenu mensuel</div><div class="stat-val">'+fmt(revMensuel)+' €</div></div>'
  );

  // ── Détail revenus ────────────────────────────────────────────────
  sH('sa-rev-detail',
    '<div style="display:flex;flex-direction:column;gap:8px;font-size:13px">'+
    '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)"><span>Plan Starter × '+starters+'</span><span style="color:var(--green)">'+fmt(starters*5)+' €/mois</span></div>'+
    '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)"><span>Plan Pro × '+pros+'</span><span style="color:var(--green)">'+fmt(pros*15)+' €/mois</span></div>'+
    '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)"><span>Lifetime × '+lifetimes+'</span><span style="color:var(--text3)">Ponctuel</span></div>'+
    '<div style="display:flex;justify-content:space-between;padding:10px 0;font-weight:700"><span>Total mensuel</span><span style="color:var(--accent-ink);font-size:18px">'+fmt(revMensuel)+' €</span></div>'+
    '</div>'
  );

  // ── Répartition plans ─────────────────────────────────────────────
  var plans = [
    {label:'Gratuit/Essai', count:gratuits, color:'var(--text3)'},
    {label:'Starter', count:starters, color:'var(--yellow)'},
    {label:'Pro', count:pros, color:'var(--accent)'},
    {label:'Lifetime', count:lifetimes, color:'#9b72e8'}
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
      '<span class="badge '+(a.plan==='pro'?'badge-blue':a.plan==='starter'||a.plan==='abonnement'?'badge-yellow':a.plan==='lifetime'?'badge-purple':'badge-gray')+'">'+(a.plan||'gratuit')+'</span>'+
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
      '<span class="badge '+planBadge+'">'+plan+'</span>'+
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
  // Afficher les infos de l'association
  sH('sa-assoc-info',
    '<div style="background:var(--bg3);border-radius:8px;padding:12px;font-size:13px;color:var(--text2)">'+
    '<strong style="color:var(--text)">'+esc(a.nom||'Sans nom')+'</strong><br>'+
    'Devise : '+(a.devise||'EUR')+' · '+
    'Créée le : '+fdD(a.created_at)+
    (a.slug?'<br>Slug : '+a.slug:'')+
    '</div>'
  );
}

async function saveSAAssoc() {
  if (!IS_SUPERADMIN) return;
  var id = (E('sa-sel-assoc') || {}).value;
  if (!id) { alert('Choisissez une association.'); return; }
  var plan = (E('sa-plan') || {}).value || 'gratuit';
  var limit = +(E('sa-limit') || {}).value || 0;
  var r = await sb.from('associations').update({plan: plan, membre_limit: limit}).eq('id', id);
  var msg = E('sa-msg');
  if (r.error) {
    if(msg){msg.className='alert alert-error';msg.textContent='Erreur: '+r.error.message;msg.classList.remove('hidden');}
  } else {
    if(msg){msg.className='alert alert-success';msg.textContent='✅ Association mise à jour !';msg.classList.remove('hidden');}
    var idx = SA_ALL_ASSOC.findIndex(function(x) { return x.id === id; });
    if (idx >= 0) { SA_ALL_ASSOC[idx].plan = plan; SA_ALL_ASSOC[idx].membre_limit = limit; }
    rSuperAdmin();
  }
  if(msg)setTimeout(function(){msg.classList.add('hidden');}, 3000);
}



