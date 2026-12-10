// ================================================================
// CAISSES PERSONNALISÉES
// ================================================================
var CAISSE_ID=null, CAISSE_NOM="", CAISSE_SOURCES=[];

function rCaisses(){
  if(!CA)return;
  var sym=getSym();
  sb.from("caisses_perso").select("*").eq("association_id",CA.id).order("created_at").then(function(r){
    if(r.error){
      sH("caisses-liste-body",'<div class="empty">Aucune caisse personnalisée. <a onclick="G(\'caisses-nouvelle\')" style="color:var(--accent-ink);cursor:pointer">Créez-en une !</a></div>');
      return;
    }
    var caisses=r.data||[];
    window._CAISSES_CACHE=caisses;
    if(!caisses.length){sH("caisses-liste-body",'<div class="empty">Aucune caisse personnalisée. <a onclick="G(\'caisses-nouvelle\')" style="color:var(--accent-ink);cursor:pointer">Créez-en une !</a></div>');return;}
    sb.from("caisse_operations").select("caisse_id,type,montant").eq("association_id",CA.id).then(function(r2){
      var ops=r2.data||[];
      sH("caisses-liste-body",caisses.map(function(c){
        var cOps=ops.filter(function(o){return o.caisse_id===c.id;});
        var totE=cOps.filter(function(o){return o.type==="entree";}).reduce(function(s,o){return s+(+o.montant);},0);
        var totS=cOps.filter(function(o){return o.type==="sortie";}).reduce(function(s,o){return s+(+o.montant);},0);
        var solde=totE-totS;
        var srcs=[];try{srcs=JSON.parse(c.sources_json||"[]");}catch(e){}
        var col=c.couleur||"var(--accent)";
        return '<div class="card" style="border-left:4px solid '+col+';margin-bottom:12px;padding:14px 16px">'+
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">'+
          '<div style="flex:1">'+
          '<div style="font-size:16px;font-weight:700;color:var(--text)"><span style="color:'+col+'">●</span> '+esc(c.nom)+(c.projet_id?' <span class="badge badge-blue" style="font-size:10px;vertical-align:middle">🏗 Projet</span>':'')+'</div>'+
          (c.description?'<div style="font-size:12px;color:var(--text2);margin-top:3px">'+esc(c.description)+'</div>':'')+
          '<div style="font-size:11px;color:var(--text3);margin-top:6px">📋 Sources : '+(srcs.length?srcs.join(' · '):'Entrées manuelles')+'</div>'+
          '</div>'+
          '<div style="text-align:right;min-width:140px">'+
          '<div style="font-size:22px;font-weight:700;color:'+(solde>=0?"var(--green)":"var(--red)")+'">'+fmt(solde)+' '+sym+'</div>'+
          '<div style="font-size:11px;color:var(--text3)">+'+fmt(totE)+' / -'+fmt(totS)+'</div>'+
          '<div style="display:flex;gap:6px;margin-top:10px;justify-content:flex-end">'+
          '<button class="btn btn-primary btn-sm" onclick="openCaisse(\''+c.id+'\')">Voir / Opérations</button>'+
          (c.projet_id?'':'<button class="btn btn-d btn-sm" onclick="delCaisse(\''+c.id+'\')">Suppr.</button>')+
          '</div></div></div></div>';
      }).join(""));
    });
  });
}

// Accès direct à une caisse de projet depuis la page Projets, sans dépendre
// du cache de la page Caisses (pas forcément déjà chargé).
function voirCaisseProjet(caisseId,nom){
  CAISSE_ID=caisseId;
  CAISSE_NOM=nom||"";
  CAISSE_SOURCES=["Contribution projet"];
  G("caisse-detail");
}

function openCaisse(id){
  // Récupère les données depuis le cache pour éviter l'injection HTML
  var c=(window._CAISSES_CACHE||[]).find(function(x){return x.id===id;});
  CAISSE_ID=id;
  CAISSE_NOM=c?c.nom:"";
  CAISSE_SOURCES=[];
  try{CAISSE_SOURCES=JSON.parse((c&&c.sources_json)||"[]");}catch(e){}
  G("caisse-detail");
}

function rCaisseDetail(){
  if(!CA||!CAISSE_ID)return;
  var sym=getSym();
  var tit=E("caisse-detail-nom");if(tit)tit.textContent=CAISSE_NOM;
  var tit2=E("caisse-entree-nom");if(tit2)tit2.textContent=CAISSE_NOM;
  var tit3=E("caisse-sortie-nom");if(tit3)tit3.textContent=CAISSE_NOM;
  var srcEl=E("caisse-detail-sources");
  if(srcEl)srcEl.textContent="Sources configurées : "+(CAISSE_SOURCES.length?CAISSE_SOURCES.join(" · "):"Entrées manuelles");
  sb.from("caisse_operations").select("*").eq("caisse_id",CAISSE_ID).order("date_operation").then(function(r){
    var ops=r.data||[];
    var totE=ops.filter(function(o){return o.type==="entree";}).reduce(function(s,o){return s+(+o.montant);},0);
    var totS=ops.filter(function(o){return o.type==="sortie";}).reduce(function(s,o){return s+(+o.montant);},0);
    sH("caisse-detail-stats",
      '<div class="stat-card green"><div class="stat-label">Total entrées</div><div class="stat-val">'+fmt(totE)+' '+sym+'</div></div>'+
      '<div class="stat-card red"><div class="stat-label">Total sorties</div><div class="stat-val">'+fmt(totS)+' '+sym+'</div></div>'+
      '<div class="sc '+(totE-totS>=0?"y":"r")+'"><div class="stat-label">Solde</div><div class="stat-val">'+fmt(totE-totS)+' '+sym+'</div></div>');
    var run=0;
    sH("caisse-detail-tbody",ops.length?ops.map(function(o){
      run+=(o.type==="entree"?+o.montant:-o.montant);
      return "<tr><td>"+fdD(o.date_operation)+"</td>"+
        "<td><span class=\"badge "+(o.type==="entree"?"badge-green":"badge-red")+'">'+(o.type==="entree"?"Entrée":"Sortie")+"</span></td>"+
        "<td>"+(o.source||"--")+"</td>"+
        "<td>"+(o.membre_id?mChip(o.membre_id):"--")+"</td>"+
        "<td>"+(o.description||"--")+"</td>"+
        '<td style="color:var(--green)">'+(o.type==="entree"?fmt(o.montant)+" "+sym:"--")+"</td>"+
        '<td style="color:var(--red)">'+(o.type==="sortie"?fmt(o.montant)+" "+sym:"--")+"</td>"+
        '<td style="font-weight:600;color:'+(run>=0?"var(--green)":"var(--red)")+'">'+fmt(run)+" "+sym+"</td>"+
        '<td><button class="btn btn-d btn-sm" onclick="delCaisseOp(\''+o.id+'\')">Suppr.</button></td></tr>';
    }).join(''):'<tr><td colspan="9"><div class="empty">Aucune opération</div></td></tr>');
  });
}

function delCaisseOp(id){
  if(!confirm("Supprimer cette opération ?"))return;
  sb.from("caisse_operations").select("*").eq("id",id).maybeSingle().then(function(r0){
    var o=r0.data||{};
    sb.from("caisse_operations").delete().eq("id",id).select("id").then(function(r){
      if(!r.error&&(r.data||[]).length)alerterCommissaire("Suppression d'une opération de la caisse « "+(CAISSE_NOM||"")+" » ("+(o.type==="sortie"?"sortie":"entrée")+")",o.montant,o.membre_id,o.description||"");
      rCaisseDetail();
    });
  });
}

function delCaisse(id){
  var c=(window._CAISSES_CACHE||[]).find(function(x){return x.id===id;});
  if(c&&c.projet_id){alert("Cette caisse est liée à un projet. Clôturez le projet depuis la page Projets pour la supprimer proprement (avec remboursement ou transfert du solde restant).");return;}
  if(!confirm("Supprimer cette caisse et toutes ses opérations ? Cette action est irréversible."))return;
  sb.from("caisse_operations").delete().eq("caisse_id",id).then(function(){
    sb.from("caisses_perso").delete().eq("id",id).select("id").then(function(r){if(!r.error&&(r.data||[]).length)alerterCommissaire("Suppression de la caisse « "+((c&&c.nom)||"")+" » et de toutes ses opérations",null,null,"");rCaisses();});
  });
}

function addCaisseP(){
  var nom=gV("nc-nom"),desc=gV("nc-desc")||"",couleur=(E("nc-couleur")||{}).value||"#1a9e7a";
  var sources=["nc-src-retards","nc-src-amendes","nc-src-cotisations","nc-src-membres","nc-src-versements","nc-src-manuel"]
    .map(function(id){var el=E(id);return el&&el.checked?el.value:null;})
    .filter(Boolean);
  if(!nom){alert("Le nom de la caisse est requis.");return;}
  if(!sources.length)sources=["Entrées manuelles"];
  var btn=document.querySelector("#page-caisses-nouvelle button");
  if(btn){btn.disabled=true;btn.textContent="Création en cours…";}
  sb.from("caisses_perso").insert({association_id:CA.id,nom:nom,description:desc,couleur:couleur,sources_json:JSON.stringify(sources)}).then(function(r){
    if(btn){btn.disabled=false;btn.textContent="Créer la caisse";}
    if(r.error){if(r.error.code==="42P01")showCaisseSQL();else alert("Erreur: "+r.error.message);return;}
    var el=E("nc-nom");if(el)el.value="";
    var el2=E("nc-desc");if(el2)el2.value="";
    toastOk("Caisse \""+nom+"\" créée !");
    G("caisses-liste");
  });
}

function _populateCaisseEntreeSource(){
  var sel=E("co-entree-source");if(!sel)return;
  var opts=CAISSE_SOURCES.length?CAISSE_SOURCES:["Entrée manuelle","Contribution membre","Versement externe","Autre"];
  sel.innerHTML=opts.map(function(s){return '<option value="'+s+'">'+s+'</option>';}).join("");
}

function _populateCaisseMembres(selId){
  var sel=E(selId);if(!sel)return;
  sel.innerHTML='<option value="">-- Aucun --</option>'+(MC||[]).filter(function(m){return m.statut==="actif";}).map(function(m){return '<option value="'+m.id+'">'+(m.prenom||"")+" "+(m.nom||"")+"</option>";}).join("");
}

function addCaisseEntreeP(){
  if(!CAISSE_ID){alert("Aucune caisse sélectionnée.");return;}
  var source=gV("co-entree-source")||"Entrée manuelle";
  var ids=_membresChoisis("co-entree-membre");
  var mt=+E("co-entree-mt").value;
  var date=(E("co-entree-dt")||{}).value||td();
  var desc=gV("co-entree-desc");
  if(_multiActif("co-entree-membre")&&!ids.length){alert("Cochez au moins un membre.");return;}
  if(!mt){alert("Montant requis.");return;}
  if(!desc){alert("Description requise.");return;}
  if(!_confirmerGroupe(ids,mt,"entrées"))return;
  var btn=document.querySelector("#page-caisse-entree button");
  if(btn){btn.disabled=true;btn.textContent="Enregistrement…";}
  sb.from("caisse_operations").insert((ids.length?ids:[null]).map(function(mid){return {caisse_id:CAISSE_ID,association_id:CA.id,type:"entree",
    source:source,membre_id:mid,montant:mt,description:desc,date_operation:date};})).then(function(r){
    if(btn){btn.disabled=false;btn.textContent="Enregistrer l'entrée";}
    if(r.error){if(r.error.code==="42P01")showCaisseSQL();else alert("Erreur: "+r.error.message);return;}
    var em=E("co-entree-mt");if(em)em.value="";
    var ed=E("co-entree-desc");if(ed)ed.value="";
    toastOk(ids.length>1?ids.length+" entrées enregistrées !":"Entrée enregistrée !");
    G("caisse-detail");
  });
}

function addCaisseSortieP(){
  if(!CAISSE_ID){alert("Aucune caisse sélectionnée.");return;}
  var mt=+E("co-sortie-mt").value;
  var date=(E("co-sortie-dt")||{}).value||td();
  var desc=gV("co-sortie-desc");
  var membreId=gV("co-sortie-membre")||null;
  if(!mt){alert("Montant requis.");return;}
  if(!desc){alert("Description / motif requis.");return;}
  var btn=document.querySelector("#page-caisse-sortie button");
  if(btn){btn.disabled=true;btn.textContent="Enregistrement…";}
  sb.from("caisse_operations").insert({caisse_id:CAISSE_ID,association_id:CA.id,type:"sortie",
    source:"Sortie manuelle",membre_id:membreId||null,montant:mt,description:desc,date_operation:date}).then(function(r){
    if(btn){btn.disabled=false;btn.textContent="Enregistrer la sortie";}
    if(r.error){if(r.error.code==="42P01")showCaisseSQL();else alert("Erreur: "+r.error.message);return;}
    var sm=E("co-sortie-mt");if(sm)sm.value="";
    var sd=E("co-sortie-desc");if(sd)sd.value="";
    alerterCommissaire("Sortie de la caisse « "+(CAISSE_NOM||"")+" »",mt,membreId,desc);
    toastOk("Sortie enregistrée !");
    G("caisse-detail");
  });
}

function showCaisseSQL(){
  var sql="-- Créez ces tables dans Supabase → SQL Editor :\n\nCREATE TABLE IF NOT EXISTS caisses_perso (\n  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,\n  association_id uuid REFERENCES associations(id) ON DELETE CASCADE,\n  nom text NOT NULL,\n  description text,\n  couleur text DEFAULT '#1a9e7a',\n  sources_json text,\n  created_at timestamptz DEFAULT now()\n);\nALTER TABLE caisses_perso ENABLE ROW LEVEL SECURITY;\nCREATE POLICY \"assoc_own_cp\" ON caisses_perso USING (\n  association_id IN (SELECT id FROM associations WHERE admin_id=auth.uid())\n);\n\nCREATE TABLE IF NOT EXISTS caisse_operations (\n  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,\n  caisse_id uuid REFERENCES caisses_perso(id) ON DELETE CASCADE,\n  association_id uuid REFERENCES associations(id) ON DELETE CASCADE,\n  type text NOT NULL CHECK (type IN ('entree','sortie')),\n  source text,\n  membre_id uuid REFERENCES membres(id) ON DELETE SET NULL,\n  montant numeric NOT NULL,\n  description text,\n  date_operation date NOT NULL,\n  created_at timestamptz DEFAULT now()\n);\nALTER TABLE caisse_operations ENABLE ROW LEVEL SECURITY;\nCREATE POLICY \"assoc_own_co\" ON caisse_operations USING (\n  association_id IN (SELECT id FROM associations WHERE admin_id=auth.uid())\n);";
  alert(sql);
}

// Override rDons pour mettre à jour les deux tables séparées
var _origRDons = rDons;
rDons = function() {
  if (!CA) return;
  Promise.all([sb.from('dons').select('*').eq('association_id',CA.id).order('date_don',{ascending:false}), sb.from('remboursements').select('*').eq('association_id',CA.id).eq('type','don')]).then(function(rs) {
    var dons = rs[0].data || [], rembs = rs[1].data || [];
    var rMap = {}; rembs.forEach(function(r){if(!rMap[r.reference_id])rMap[r.reference_id]=[];rMap[r.reference_id].push(r);});
    var donHtml = dons.length ? dons.map(function(d) {
      var rs2=rMap[d.id]||[], payes=rs2.filter(function(r){return r.statut==='paye';}).length;
      var pct=rs2.length?Math.round(payes/rs2.length*100):0;
      return '<tr><td>'+mChip(d.beneficiaire_id)+'</td><td>'+fmt(d.montant)+' '+getSym()+'</td><td>'+fdD(d.date_don)+'</td><td>'+(d.motif||'--')+'</td>'+
        '<td><div style="display:flex;align-items:center;gap:8px;min-width:100px"><div class="progress" style="flex:1"><div class="progress-bar" style="width:'+pct+'%"></div></div><span style="font-size:11px;color:var(--text3)">'+payes+'/'+rs2.length+'</span></div></td>'+
        '<td><button class="btn btn-d btn-sm" onclick="delDon(\''+d.id+'\')">Suppr.</button></td></tr>';
    }).join('') : '<tr><td colspan="6"><div class="empty">Aucune enveloppe</div></td></tr>';
    sH('don-tbody', donHtml);

    var rembHtml = rembs.length ? rembs.map(function(r) {
      var don = dons.find(function(d){return d.id===r.reference_id;});
      var ov = r.statut==='en attente' && r.echeance < td();
      return '<tr><td>'+(don?mNm(don.beneficiaire_id)+' ('+fmt(don.montant)+'EUR)':'--')+'</td><td>'+mChip(r.membre_id)+'</td><td>'+fmt(r.montant)+' '+getSym()+'</td>'+
        '<td style="color:'+(ov?'var(--red)':'var(--text)')+'">'+fdD(r.echeance)+'</td>'+
        '<td><span class="badge '+(r.statut==='paye'?'badge-green':ov?'badge-red':'badge-yellow')+'">'+(r.statut==='paye'?'Payé':ov?'En retard':'En attente')+'</span></td>'+
        '<td>'+(r.statut==='en attente'?'<button class="btn btn-s btn-sm" style="color:var(--green)" onclick="payRemb(\''+r.id+'\')">Payé</button>':'--')+'</td></tr>';
    }).join('') : '<tr><td colspan="6"><div class="empty">Aucun remboursement</div></td></tr>';
    sH('don-remb-tbody', rembHtml);
  });
};


