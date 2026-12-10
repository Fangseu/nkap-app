// ================================================================
// SUPERADMIN PAGES SÉPARÉES
// ================================================================
// checkSuperAdmin unified


// rSuperAdmin unified


async function _loadSAData() {
  if (!IS_SUPERADMIN) return;
  var ra = await sb.from('associations').select('*').order('created_at', {ascending:false});
  SA_ALL_ASSOC = ra.data || [];
  // compteurs de toutes les associations (fonction réservée au super-admin, sans données personnelles)
  var mCount = {};
  var rc = await sb.rpc('sa_compte_membres');
  if (!rc.error) {
    (rc.data || []).forEach(function(x){ mCount[x.association_id] = +x.nb || 0; });
  } else {
    var rm = await sb.from('membres').select('association_id');
    (rm.data || []).forEach(function(m){ mCount[m.association_id] = (mCount[m.association_id]||0)+1; });
  }
  return {assocs: SA_ALL_ASSOC, mCount: mCount};
}

async function rSADashboard() {
  if (!IS_SUPERADMIN) { alert('Accès refusé.'); return; }
  var d = await _loadSAData();
  var assocs = d.assocs, mCount = d.mCount;
  var total = assocs.length;
  var gratuits = assocs.filter(function(a){return (a.plan||'gratuit')==='gratuit';}).length;
  var starters = assocs.filter(function(a){return a.plan==='starter';}).length;
  var pros = assocs.filter(function(a){return a.plan==='pro';}).length;
  var rev = starters*15 + pros*29;
  var totalMembres = Object.values(mCount).reduce(function(s,n){return s+n;},0);

  sH('sa-stats',
    '<div class="stat-card yellow"><div class="stat-label">Associations totales</div><div class="stat-val">'+total+'</div></div>'+
    '<div class="stat-card green"><div class="stat-label">Plan Starter</div><div class="stat-val">'+starters+'</div><div class="stat-sub">15 EUR/mois chacun</div></div>'+
    '<div class="stat-card blue"><div class="stat-label">Plan Pro</div><div class="stat-val">'+pros+'</div><div class="stat-sub">29 EUR/mois chacun</div></div>'+
    '<div class="stat-card green"><div class="stat-label">Revenu mensuel estimé</div><div class="stat-val">'+fmt(rev)+' '+getSym()+'</div></div>'
  );

  sH('sa-rev-detail',
    '<div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between"><span style="color:var(--text2)">'+starters+' × Starter (15€)</span><span style="color:var(--green);font-weight:600">'+fmt(starters*15)+' '+getSym()+'</span></div>'+
    '<div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between"><span style="color:var(--text2)">'+pros+' × Pro (29€)</span><span style="color:var(--green);font-weight:600">'+fmt(pros*29)+' '+getSym()+'</span></div>'+
    '<div style="padding:10px 0;display:flex;justify-content:space-between"><span style="font-weight:600">Total mensuel</span><span style="color:var(--green);font-weight:700;font-size:18px">'+fmt(rev)+' '+getSym()+'</span></div>'
  );

  var pct = function(n){ return total?Math.round(n/total*100):0; };
  sH('sa-plans-chart',
    '<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px"><span style="color:var(--text2)">Gratuit</span><span>'+gratuits+' ('+pct(gratuits)+'%)</span></div><div class="progress"><div class="progress-bar" style="width:'+pct(gratuits)+'%;background:var(--text3)"></div></div></div>'+
    '<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px"><span style="color:var(--accent-ink)">Starter</span><span>'+starters+' ('+pct(starters)+'%)</span></div><div class="progress"><div class="progress-bar" style="width:'+pct(starters)+'%;background:var(--accent)"></div></div></div>'+
    '<div><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px"><span style="color:var(--blue)">Pro</span><span>'+pros+' ('+pct(pros)+'%)</span></div><div class="progress"><div class="progress-bar" style="width:'+pct(pros)+'%;background:var(--blue)"></div></div></div>'+
    '<div style="margin-top:14px;font-size:12px;color:var(--text3)">'+totalMembres+' membres au total sur '+total+' associations</div>'
  );

  var recentes = assocs.slice(0,5);
  sH('sa-recentes', recentes.length ? recentes.map(function(a){
    var nb = mCount[a.id]||0;
    var plan = a.plan||'gratuit';
    var BADGE = {gratuit:'badge-gray',starter:'badge-yellow',pro:'badge-blue'};
    return '<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--border)">' +
      '<div style="flex:1"><div style="font-size:13px;font-weight:500">'+esc(a.nom||'Sans nom')+'</div><div style="font-size:11px;color:var(--text3)">'+nb+' membre(s)</div></div>'+
      '<span class="badge '+(BADGE[plan]||'badge-gray')+'">'+plan+'</span></div>';
  }).join('') : '<div class="empty">Aucune association</div>');
}

async function rSAAssociations() {
  if (!IS_SUPERADMIN) return;
  var d = await _loadSAData();
  _renderSAList(d.assocs, d.mCount);
}

function _renderSAList(assocs, mCount) {
  var search = (document.getElementById('sa-search')||{}).value||'';
  var filterPlan = (document.getElementById('sa-filter-plan')||{}).value||'';
  var filtered = assocs.filter(function(a){
    var matchSearch = !search || (a.nom||'').toLowerCase().indexOf(search.toLowerCase())>=0 || (a.slug||'').indexOf(search)>=0;
    var matchPlan = !filterPlan || (a.plan||'gratuit')===filterPlan;
    return matchSearch && matchPlan;
  });
  var cb = document.getElementById('sa-count-badge');
  if (cb) cb.textContent = filtered.length+' association(s) trouvée(s)';
  var BADGE = {gratuit:'badge-gray',starter:'badge-yellow',pro:'badge-blue'};
  var html = filtered.map(function(a){
    var nb = mCount[a.id]||0; var plan=a.plan||'gratuit';
    return '<div style="background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:16px;margin-bottom:10px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">'+
      '<div style="flex:1;min-width:200px">'+
        '<div style="font-weight:600;font-size:14px">'+esc(a.nom||'Sans nom')+'</div>'+
        '<div style="font-size:12px;color:var(--text3);margin-top:2px">'+(a.slug||'')+'</div>'+
        '<div style="font-size:12px;color:var(--text2);margin-top:4px">'+nb+' membre(s) · Créé le '+fdD(a.created_at)+'</div>'+
      '</div>'+
      '<span class="badge '+(BADGE[plan]||'badge-gray')+'">'+plan+'</span>'+
      (plan==='gratuit'&&nb>=8?'<span class="badge badge-red">⚠ Limite proche</span>':'')+
      '<button onclick="quickEditAssoc(\''+a.id+'\')" class="btn btn-secondary btn-sm">✏️ Modifier</button>'+
    '</div>';
  }).join('');
  sH('sa-assoc-list', html||'<div class="empty">Aucune association trouvée</div>');
}


async function rSAModifier() {
  if (!IS_SUPERADMIN) return;
  if (!SA_ALL_ASSOC.length) await _loadSAData();
  var opts = '<option value="">-- Choisir --</option>' +
    SA_ALL_ASSOC.map(function(a){ return '<option value="'+a.id+'">'+esc(a.nom||'Sans nom')+' ['+( a.plan||'gratuit')+']</option>'; }).join('');
  var sel = E('sa-sel-assoc'); if (sel) sel.innerHTML = opts;
}

// loadSAAssoc unified


// saveSAAssoc unified


async function deleteSAAssoc() {
  if (!IS_SUPERADMIN) return;
  var id=(E('sa-sel-assoc')||{}).value; if(!id){alert('Choisissez une association.');return;}
  var a=SA_ALL_ASSOC.find(function(x){return x.id===id;});
  if(!confirm('Supprimer définitivement "'+(a?a.nom:'cette association')+'" et toutes ses données ?')) return;
  var r=await sb.from('associations').delete().eq('id',id);
  if(r.error){toastErr('Erreur: '+r.error.message);return;}
  SA_ALL_ASSOC=SA_ALL_ASSOC.filter(function(x){return x.id!==id;});
  toastOk('Association supprimée.');
  G('sa-associations');
}

// quickEditAssoc unified


async function createSAAssoc() {
  if (!IS_SUPERADMIN) return;
  var nom=gV('sa-new-nom'), plan=gV('sa-new-plan'), limit=+(E('sa-new-limit')||{}).value||0;
  var prenom=gV('sa-new-prenom'), nomAdm=gV('sa-new-nomadm'), email=gV('sa-new-email');
  if(!nom){alert('Nom de l\'association requis.');return;}
  var slug=(E('sa-new-slug')||{}).value.trim()||nom.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,40)+'-'+Date.now().toString(36);
  var msg=E('sa-new-msg');
  var r=await sb.from('associations').insert({nom:nom,slug:slug,plan:plan||'gratuit',membre_limit:limit}).select().single();
  if(r.error){msg.className='alert alert-error';msg.textContent='Erreur: '+r.error.message;msg.classList.remove('hidden');return;}
  msg.className='alert alert-success';
  msg.textContent='Association "'+nom+'" créée avec succès!';
  if(email&&prenom&&nomAdm){
    msg.textContent+=' Note: créez l\'utilisateur admin manuellement dans Supabase Auth.';
  }
  msg.classList.remove('hidden');
  SA_ALL_ASSOC=[];
  setTimeout(function(){G('sa-associations');},2000);
}

async function rSAAlertes() {
  if (!IS_SUPERADMIN) return;
  var d = await _loadSAData();
  var assocs=d.assocs, mCount=d.mCount;
  var alerts=[];
  assocs.forEach(function(a){
    var nb=mCount[a.id]||0, plan=a.plan||'gratuit';
    if(plan==='gratuit'&&nb>=8) alerts.push({level:'warning',titre:'Limite proche',texte:(a.nom||'Association')+' — '+nb+'/10 membres',action:function(){quickEditAssoc(a.id);}});
    if(plan==='gratuit'&&nb>=10) alerts.push({level:'danger',titre:'Limite atteinte!',texte:(a.nom||'Association')+' — '+nb+' membres (bloqué)',action:function(){quickEditAssoc(a.id);}});
  });

  if(!alerts.length){sH('sa-sys-alerts','<div style="text-align:center;padding:60px 20px"><div style="font-size:48px;margin-bottom:12px">✅</div><div style="font-size:18px;font-weight:500">Aucune alerte système</div><div style="font-size:14px;color:var(--text3)">Toutes les associations fonctionnent normalement.</div></div>');return;}

  var BGCOL={danger:'rgba(244,100,95,.1)',warning:'var(--accent-light)'};
  var BDCOL={danger:'rgba(244,100,95,.3)',warning:'rgba(26,158,122,.3)'};
  sH('sa-sys-alerts', alerts.map(function(a){
    return '<div style="background:'+BGCOL[a.level]+';border:1px solid '+BDCOL[a.level]+';border-radius:var(--radius-sm);padding:14px 16px;margin-bottom:10px;display:flex;align-items:center;gap:12px">'+
      '<div style="flex:1"><div style="font-weight:500;font-size:14px">'+(a.level==='danger'?'🔴':'🟡')+' '+esc(a.titre)+'</div><div style="font-size:13px;color:var(--text2);margin-top:2px">'+esc(a.texte)+'</div></div>'+
      '<button onclick="G(\'sa-modifier\')" class="btn btn-secondary btn-sm">Modifier le plan</button></div>';
  }).join(''));
}

// addDon : la version unique est plus haut (règle « solde insuffisant », 09/12/2026).

