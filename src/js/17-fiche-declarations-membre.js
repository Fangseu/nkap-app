// ================================================================
// EXPORT PDF FICHE MEMBRE
// ================================================================
function exportMembrePDF(){
  var m=window._mbM;
  var d=window._mbData;
  var saisonSel=window._mbSaisonSel||saison();
  var sym=(CA&&CA.devise)?({EUR:"€",USD:"$",GBP:"£",XAF:"FCFA",XOF:"CFA"}[CA.devise]||CA.devise):"€";
  var cots=d.cots.filter(function(c){return c.mois&&c.mois>=debSai.slice(0,7)&&c.mois<finSai.slice(0,7);});
  var rets=d.rets.filter(function(r){return dInfr(r)&&dInfr(r)>=debSai&&dInfr(r)<finSai;});
  var ams=d.ams.filter(function(a){return dInfr(a)&&dInfr(a)>=debSai&&dInfr(a)<finSai;});
  var reuns=d.reuns.filter(function(r){return r.date_reunion>=debSai&&r.date_reunion<finSai&&r.date_reunion<=td();});
  var nbP=reuns.filter(function(r){return (r.presents||[]).indexOf(window._mbMid)>=0;}).length;
  var pct=reuns.length?Math.round(nbP/reuns.length*100):100;
  var totC=cots.filter(function(c){return c.statut==="paye";}).reduce(function(s,c){return s+(+c.montant);},0);
  var retImp=rets.filter(function(r){return r.statut==="impaye";}).reduce(function(s,r){return s+(+r.montant);},0);
  var amImp=ams.filter(function(a){return a.statut==="impaye";}).reduce(function(s,a){return s+(+a.montant);},0);
  var date=new Date().toLocaleDateString("fr-FR");

  var html='<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8">'+
    '<title>Relevé '+esc(m.prenom)+' '+esc(m.nom)+'</title>'+
    '<style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:Georgia,serif;font-size:13px;color:#111;padding:32px;max-width:800px;margin:auto}'+
    'h1{font-size:26px;color:#0F0D07;margin-bottom:4px}'+
    '.asso{font-size:14px;color:#555;margin-bottom:20px}'+
    '.badge{display:inline-block;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:600}'+
    '.green{background:#d4f7e8;color:#1a7a4a}.red{background:#fde8e8;color:#c0392b}.yellow{background:#fef9e0;color:#7a5a00}'+
    'table{width:100%;border-collapse:collapse;margin-bottom:20px}'+
    'th{background:#0F0D07;color:var(--accent-ink);text-align:left;padding:8px 10px;font-size:12px}'+
    'td{padding:7px 10px;border-bottom:1px solid #eee;font-size:12px}'+
    'tr:nth-child(even) td{background:#fafafa}'+
    '.section{margin-bottom:24px}.section-title{font-size:15px;font-weight:bold;border-left:4px solid var(--accent);padding-left:10px;margin-bottom:12px}'+
    '.stat-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:24px}'+
    '.stat{border:1px solid #ddd;border-radius:8px;padding:12px;text-align:center}'+
    '.stat-val{font-size:20px;font-weight:bold;color:#0F0D07;margin:4px 0}'+
    '.stat-lbl{font-size:11px;color:#888}'+
    '.footer{margin-top:32px;padding-top:16px;border-top:1px solid #eee;font-size:11px;color:#999;display:flex;justify-content:space-between}'+
    '@media print{body{padding:16px}}</style></head><body>'+
    '<h1>'+esc(m.prenom)+' '+esc(m.nom)+'</h1>'+
    '<div class="asso">'+esc(CA.nom)+' · Relevé saison '+(saisonSel-1)+'-'+saisonSel+' · Généré le '+date+'</div>'+
    '<div style="margin-bottom:20px"><span style="font-size:12px;color:#555">'+esc(m.email)+'</span>'+
    (m.tel?' · <span style="font-size:12px;color:#555">'+esc(m.tel)+'</span>':'')+
    ' · Membre depuis '+fdD(m.date_adhesion)+'</div>'+
    '<div class="stat-grid">'+
    '<div class="stat"><div class="stat-lbl">Cotisations payées</div><div class="stat-val">'+fmtM(totC)+'</div></div>'+
    '<div class="stat"><div class="stat-lbl">Retards & Amendes dus</div><div class="stat-val" style="color:#c0392b">'+fmtM(retImp+amImp)+'</div></div>'+
    '<div class="stat"><div class="stat-lbl">Présence réunions</div><div class="stat-val">'+pct+'%</div><div style="font-size:11px;color:#888">'+nbP+'/'+reuns.length+'</div></div>'+
    '</div>'+
    // Cotisations
    '<div class="section"><div class="section-title">Cotisations</div>'+
    (cots.length?'<table><thead><tr><th>Mois</th><th>Montant</th><th>Statut</th><th>Date paiement</th></tr></thead><tbody>'+
    cots.map(function(c){return '<tr><td>'+c.mois+'</td><td>'+fmtM(c.montant)+'</td>'+
      '<td><span class="badge '+(c.statut==="paye"?"green":"red")+'">'+(c.statut==="paye"?"Payé":"Impayé")+'</span></td>'+
      '<td>'+(c.date_paiement?fdD(c.date_paiement):"—")+'</td></tr>';}).join("")+
    '</tbody></table>':'<p style="color:#888;font-size:12px">Aucune cotisation cette saison</p>')+
    '</div>'+
    // Réunions
    '<div class="section"><div class="section-title">Réunions</div>'+
    (reuns.length?'<table><thead><tr><th>Réunion</th><th>Date</th><th>Présence</th></tr></thead><tbody>'+
    reuns.map(function(r){var pr=(r.presents||[]).indexOf(window._mbMid)>=0;
      return '<tr><td>'+esc(r.titre)+'</td><td>'+fdD(r.date_reunion)+'</td>'+
        '<td><span class="badge '+(pr?"green":"red")+'">'+(pr?"Présent":"Absent")+'</span></td></tr>';}).join("")+
    '</tbody></table>':'<p style="color:#888;font-size:12px">Aucune réunion cette saison</p>')+
    '</div>'+
    // Retards & Amendes
    ((rets.length||ams.length)?
    '<div class="section"><div class="section-title">Retards & Amendes</div>'+
    '<table><thead><tr><th>Type</th><th>Motif</th><th>Montant</th><th>Statut</th><th>Date</th></tr></thead><tbody>'+
    [].concat(rets.map(function(r){return {_t:"Retard",motif:r.motif,montant:r.montant,statut:r.statut,date:dInfr(r)};}),
             ams.map(function(a){return {_t:"Amende",motif:a.motif,montant:a.montant,statut:a.statut,date:dInfr(a)};}))
    .map(function(x){return '<tr><td>'+x._t+'</td><td>'+(x.motif||"—")+'</td><td>'+fmtM(x.montant)+'</td>'+
      '<td><span class="badge '+(x.statut==="paye"?"green":"red")+'">'+(x.statut==="paye"?"Payé":"Impayé")+'</span></td>'+
      '<td>'+fdD(x.date||"")+'</td></tr>';}).join("")+
    '</tbody></table></div>':'') +
    '<div class="footer"><span>Nkap. — Logiciel de gestion d\'association</span><span>'+esc(CA.nom)+' · '+date+'</span></div>'+
    '';

  var w=window.open("","_blank","width=900,height=700");
  if(w){w.document.write(html);w.document.close();setTimeout(function(){w.print();},500);}
}

// ================================================================
// MINI FORMULAIRE DÉCLARATION depuis la fiche membre
// ================================================================
function ouvrirMiniDecl(itemId, table, montant, type, motif, membreId, assocId){
  // Supprimer une éventuelle mini-form déjà ouverte
  var old=document.getElementById("mini-decl-form");if(old)old.remove();

  var form=document.createElement("div");
  form.id="mini-decl-form";
  form.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px";
  form.innerHTML=
    '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:28px;max-width:420px;width:100%">'+
    '<div style="font-size:16px;font-weight:700;color:var(--text);margin-bottom:6px">💳 Déclarer le paiement</div>'+
    '<div style="font-size:13px;color:var(--text2);margin-bottom:18px">'+
      '<span class="badge '+(type==="retard"?"badge-yellow":type==="adhesion"?"badge-blue":"badge-red")+'" style="margin-right:6px">'+esc(type)+'</span>'+esc(motif)+
    '</div>'+
    '<div id="mini-decl-msg" class="hidden" style="margin-bottom:10px"></div>'+
    '<div style="display:flex;flex-direction:column;gap:12px">'+
    '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Montant (pré-rempli)</label>'+
    '<input type="number" id="mini-montant" value="'+montant+'" min="0" step="0.01" style="width:100%"></div>'+
    '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Date du paiement</label>'+
    '<input type="date" id="mini-date" value="'+td()+'" style="width:100%"></div>'+
    '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Référence (optionnel)</label>'+
    '<input type="text" id="mini-ref" placeholder="Ex: Virement BNP du 16/05" style="width:100%"></div>'+
    '</div>'+
    '<div style="display:flex;gap:10px;margin-top:18px">'+
    '<button id="mini-submit" style="flex:1;background:var(--accent);color:var(--on-accent);border:none;border-radius:8px;padding:11px;font-size:14px;font-weight:700;cursor:pointer">✓ Envoyer à l\'admin</button>'+
    '<button onclick="document.getElementById(\'mini-decl-form\').remove()" style="background:none;border:1px solid var(--border);color:var(--text2);border-radius:8px;padding:11px 16px;font-size:13px;cursor:pointer">Annuler</button>'+
    '</div></div>';

  document.body.appendChild(form);
  form.addEventListener("click",function(e){if(e.target===form)form.remove();});

  document.getElementById("mini-submit").addEventListener("click",function(){
    var m=parseMontant(document.getElementById("mini-montant").value);
    var d=document.getElementById("mini-date").value;
    var ref=document.getElementById("mini-ref").value.trim();
    var msgEl=document.getElementById("mini-decl-msg");
    if(!m||m<=0){msgEl.className="al al-e";msgEl.textContent="Montant invalide";msgEl.classList.remove("hidden");return;}
    if(!d){msgEl.className="al al-e";msgEl.textContent="Date requise";msgEl.classList.remove("hidden");return;}

    var btn=document.getElementById("mini-submit");
    btn.disabled=true;btn.textContent="Envoi…";

    var ligne={
      association_id:assocId,
      membre_id:membreId,
      type:type,
      cotisation_id:null,
      retard_id:table==="retards"?itemId:null,
      amende_id:table==="amendes"?itemId:null,
      montant:m,
      date_paiement:d,
      reference:ref||null,
      statut:"en_attente",
      created_at:new Date().toISOString()
    };
    // Fonds d'adhésion dû : la validation marquera cette ligne payée (valider_declaration)
    if(table==="adhesions")ligne.adhesion_id=itemId;
    // Régularisation d'un fonds d'adhésion négatif : crédite le fonds sans marquer d'autre adhésion payée
    if(table==="fonds_regul")ligne.regularisation=true;
    sb.from("declarations_paiement").insert(ligne).then(function(r){
      if(r.error){btn.disabled=false;btn.textContent="✓ Envoyer à l'admin";msgEl.className="al al-e";msgEl.textContent="Erreur : "+r.error.message;msgEl.classList.remove("hidden");return;}
      form.remove();
      // Afficher confirmation
      var toast=document.createElement("div");
      toast.style.cssText="position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:var(--green);color:#0a0a0a;padding:12px 24px;border-radius:10px;font-size:14px;font-weight:700;z-index:9999";
      toast.textContent="✓ Déclaration envoyée — l'admin la validera prochainement";
      document.body.appendChild(toast);
      setTimeout(function(){toast.remove();},4000);
    });
  });
}

// ================================================================
// DÉCLARATION DE PAIEMENT (côté membre)
// ================================================================
function ouvrirMiniDeclTontine(cotId, tontId, montant, mois, membreId, assocId){
  var old=document.getElementById("mini-decl-form");if(old)old.remove();
  var form=document.createElement("div");
  form.id="mini-decl-form";
  form.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px";
  form.innerHTML=
    '<div style="background:var(--bg2);border:1px solid var(--border);border-radius:14px;padding:28px;max-width:420px;width:100%">'+
    '<div style="font-size:16px;font-weight:700;color:var(--text);margin-bottom:6px">💳 Déclarer cotisation tontine</div>'+
    '<div style="font-size:13px;color:var(--text2);margin-bottom:18px">'+
    '<span class="badge badge-yellow" style="margin-right:6px">Tontine</span>'+
    'Cotisation de '+tMoisStr(mois)+' — '+montant+' '+getSym()+
    '</div>'+
    '<div id="mini-decl-msg" class="hidden" style="margin-bottom:10px"></div>'+
    '<div style="display:flex;flex-direction:column;gap:12px">'+
    '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Montant</label>'+
    '<input type="number" id="mini-montant" value="'+montant+'" min="0" step="0.01" style="width:100%"></div>'+
    '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Date du paiement</label>'+
    '<input type="date" id="mini-date" value="'+td()+'" style="width:100%"></div>'+
    '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Référence (optionnel)</label>'+
    '<input type="text" id="mini-ref" placeholder="Ex: Virement du 16/05" style="width:100%"></div>'+
    '</div>'+
    '<div style="display:flex;gap:10px;margin-top:18px">'+
    '<button id="mini-submit" style="flex:1;background:var(--accent);color:var(--on-accent);border:none;border-radius:8px;padding:11px;font-size:14px;font-weight:700;cursor:pointer">✓ Envoyer à l\'admin</button>'+
    '<button onclick="document.getElementById(\'mini-decl-form\').remove()" style="background:none;border:1px solid var(--border);color:var(--text2);border-radius:8px;padding:11px 16px;font-size:13px;cursor:pointer">Annuler</button>'+
    '</div></div>';
  document.body.appendChild(form);
  form.addEventListener("click",function(e){if(e.target===form)form.remove();});

  document.getElementById("mini-submit").addEventListener("click",function(){
    var m=parseMontant(document.getElementById("mini-montant").value);
    var d=document.getElementById("mini-date").value;
    var ref=(document.getElementById("mini-ref").value||"").trim();
    var msgEl=document.getElementById("mini-decl-msg");
    if(!m||m<=0){msgEl.className="al al-e";msgEl.textContent="Montant invalide";msgEl.classList.remove("hidden");return;}
    if(!d){msgEl.className="al al-e";msgEl.textContent="Date requise";msgEl.classList.remove("hidden");return;}
    var btn=document.getElementById("mini-submit");
    btn.disabled=true;btn.textContent="Envoi…";
    sb.from("declarations_paiement").insert({
      association_id:assocId,membre_id:membreId,
      type:"tontine_cotisation",
      tontine_cotisation_id:cotId,
      tontine_id:tontId,
      cotisation_id:null,retard_id:null,amende_id:null,remboursement_id:null,
      montant:m,date_paiement:d,reference:ref||null,
      statut:"en_attente",created_at:new Date().toISOString()
    }).then(function(r){
      if(r.error){btn.disabled=false;btn.textContent="✓ Envoyer à l'admin";msgEl.className="al al-e";msgEl.textContent="Erreur : "+r.error.message;msgEl.classList.remove("hidden");return;}
      form.remove();
      var toast=document.createElement("div");
      toast.style.cssText="position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:var(--green);color:#0a0a0a;padding:12px 24px;border-radius:10px;font-size:14px;font-weight:700;z-index:9999";
      toast.textContent="✓ Déclaration tontine envoyée — l'admin la validera prochainement";
      document.body.appendChild(toast);
      setTimeout(function(){toast.remove();},4000);
    });
  });
}

function buildDeclZone(mid, aid, sym, cots, tCots){
  // On charge tous les éléments impayés dynamiquement
  Promise.all([
    sb.from("retards").select("*").eq("association_id",aid).eq("membre_id",mid).eq("statut","impaye"),
    sb.from("amendes").select("*").eq("association_id",aid).eq("membre_id",mid).eq("statut","impaye"),
    sb.from("remboursements").select("*").eq("association_id",aid).eq("membre_id",mid).eq("statut","en attente"),
    sb.from("fonds_adhesion").select("solde").eq("association_id",aid).eq("membre_id",mid).maybeSingle(),
    sb.from("projets_participants").select("id,solde_restant,projets(nom,statut)").eq("association_id",aid).eq("membre_id",mid).gt("solde_restant",0),
    sb.from("adhesions").select("id,annee,montant,note").eq("association_id",aid).eq("membre_id",mid).in("statut",["impaye","impayé"]).order("annee",{ascending:true}),
    // rs[6] Prêts sur la caisse des primes d'une tontine aux enchères, à rembourser
    sb.from("tontine_prets_primes").select("id,montant,interets,date_echeance,tontines(nom)").eq("association_id",aid).eq("membre_id",mid).eq("statut","en_cours"),
    // rs[7] Ventes d'argent en cours (remboursement en une fois) ; rs[8] remboursements déjà déclarés en attente
    sb.from("va_prets").select("id,capital,interets,type_taux,precompte,date_echeance").eq("association_id",aid).eq("emprunteur_id",mid).eq("statut","en cours"),
    sb.from("declarations_paiement").select("va_pret_id").eq("association_id",aid).eq("membre_id",mid).eq("type","va_remboursement").eq("statut","en_attente"),
  ]).then(function(rs){
    var rets=rs[0].data||[], ams=rs[1].data||[], rembs=rs[2].data||[];
    var soldeAdh=(rs[3].data&&rs[3].data.solde)||0;
    var projsImp=(rs[4].data||[]).filter(function(pp){return pp.projets&&pp.projets.statut!=="cloture";});
    var adhImp=rs[5].data||[];
    var pretsEnch=(rs[6]&&rs[6].data)||[];
    var vaDejaDecl={};((rs[8]&&rs[8].data)||[]).forEach(function(x){if(x.va_pret_id)vaDejaDecl[x.va_pret_id]=1;});
    var ventesVA=((rs[7]&&rs[7].data)||[]).filter(function(p){return !vaDejaDecl[p.id];});
    var cotsImp=cots.filter(function(c){return c.statut==="impaye";});

    var opts='<option value="">— Choisir ce que vous payez —</option>';

    // Cotisations impayées
    if(cotsImp.length){
      opts+='<optgroup label="Cotisations impayées">';
      cotsImp.forEach(function(c){
        opts+='<option value="cotisation:'+c.id+':'+c.montant+'">Cotisation '+c.mois+' — '+c.montant+' '+sym+'</option>';
      });
      opts+='</optgroup>';
    }

    // Retards impayés
    if(rets.length){
      opts+='<optgroup label="Retards impayés">';
      rets.forEach(function(r){
        opts+='<option value="retard:'+r.id+':'+r.montant+'">Retard — '+(r.motif||fdD(dInfr(r)))+" — "+r.montant+' '+sym+'</option>';
      });
      opts+='</optgroup>';
    }

    // Amendes impayées
    if(ams.length){
      opts+='<optgroup label="Amendes impayées">';
      ams.forEach(function(a){
        opts+='<option value="amende:'+a.id+':'+a.montant+'">Amende — '+(a.motif||fdD(dInfr(a)))+" — "+a.montant+' '+sym+'</option>';
      });
      opts+='</optgroup>';
    }

    // Remboursements en attente (dons, prêts, projets)
    if(rembs.length){
      opts+='<optgroup label="Remboursements en attente">';
      rembs.forEach(function(r){
        opts+='<option value="remboursement:'+r.id+':'+r.montant+'">Remb. '+r.type+' — éch. '+fdD(r.echeance)+" — "+r.montant+' '+sym+'</option>';
      });
      opts+='</optgroup>';
    }

    // Projets en cours avec un reste à payer (acompte possible)
    if(projsImp.length){
      opts+='<optgroup label="Projets">';
      projsImp.forEach(function(pp){
        opts+='<option value="projet:'+pp.id+':'+pp.solde_restant+'">'+esc(pp.projets.nom||"Projet")+' — reste '+pp.solde_restant+' '+sym+'</option>';
      });
      opts+='</optgroup>';
    }

    // Fond adhésion
    opts+='<optgroup label="Fond adhésion">';
    adhImp.forEach(function(x){
      opts+='<option value="adhesion:'+x.id+':'+x.montant+'">'+esc(x.note||("Fonds d'adhésion "+(x.annee||"")))+' — '+x.montant+' '+sym+'</option>';
    });
    if(soldeAdh<-0.005){var _reg=+(-soldeAdh).toFixed(2);opts+='<option value="adhesion:regul:'+_reg+'">Régulariser mon fonds d\'adhésion négatif — '+_reg+' '+sym+'</option>';}
    opts+='<option value="adhesion::0">Versement fond adhésion (montant libre)</option>';
    opts+='</optgroup>';

    // Cotisations tontine impayées
    var tCotsImp=(tCots||[]).filter(function(c){return c.statut==="en_attente"||c.statut==="impaye";});
    if(tCotsImp.length){
      opts+='<optgroup label="Cotisations tontine">';
      tCotsImp.forEach(function(c){
        var nomT=(c.tontines&&c.tontines.nom)||"Tontine";
        opts+='<option value="tontine_cotisation:'+c.id+':'+c.tontine_id+':'+c.montant_du+'">'+nomT+' — '+tMoisStr(c.mois_calendrier)+' — '+c.montant_du+' '+sym+'</option>';
      });
      opts+='</optgroup>';
    }

    // Prêts tontine aux enchères (capital + intérêts)
    if(pretsEnch.length){
      opts+='<optgroup label="Prêts tontine (caisse des primes)">';
      pretsEnch.forEach(function(p){
        var du=Math.round(((+p.montant||0)+(+p.interets||0))*100)/100;
        opts+='<option value="pret_tontine:'+p.id+':'+du+'">'+esc((p.tontines&&p.tontines.nom)||"Tontine")+' — prêt à rembourser avant le '+fdD(p.date_echeance)+' — '+du+' '+sym+'</option>';
      });
      opts+='</optgroup>';
    }

    // Ventes d'argent à rembourser (en une fois : capital, + intérêts s'ils n'ont pas été précomptés)
    if(ventesVA.length){
      opts+='<optgroup label="Vente Argent">';
      ventesVA.forEach(function(p){
        var du=vaMontantDu(p);
        opts+='<option value="va_remboursement:'+p.id+':'+du+'">Remboursement de ma vente d\'argent (échéance '+fdD(p.date_echeance)+') — '+du+' '+sym+'</option>';
      });
      opts+='</optgroup>';
    }

    var zone=E("mb-decl-zone");
    if(!zone)return;
    zone.innerHTML=
      '<div class="card" style="margin-top:20px;border:1.5px solid rgba(26,158,122,.3)">'+
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:16px">'+
      '<div style="width:38px;height:38px;border-radius:50%;background:rgba(245,200,66,.12);display:flex;align-items:center;justify-content:center;font-size:18px">💳</div>'+
      '<div><div style="font-weight:700;font-size:15px;color:var(--text)">Déclarer un paiement</div>'+
      '<div style="font-size:12px;color:var(--text3)">Signalez un virement effectué — l\'admin le validera et mettra à jour votre fiche</div></div>'+
      '</div>'+
      '<div id="decl-msg" class="hidden" style="margin-bottom:12px"></div>'+
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px">'+
      '<div style="grid-column:1/-1"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Ce que je paie</label>'+
      '<select id="decl-type" onchange="onDeclTypeChange()" style="width:100%">'+opts+'</select></div>'+
      '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Montant ('+sym+')</label>'+
      '<input type="number" id="decl-montant" placeholder="Montant" min="0" step="0.01" style="width:100%"></div>'+
      '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Date du paiement</label>'+
      '<input type="date" id="decl-date" value="'+td()+'" style="width:100%"></div>'+
      '<div style="grid-column:1/-1"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Référence (ex: Virement BNP 16/05)</label>'+
      '<input type="text" id="decl-ref" placeholder="Ex: Virement PayPal, Mobile Money…" style="width:100%"></div>'+
      '</div>'+
      '<button id="btn-submit-decl" '+
      'style="width:100%;background:var(--accent);color:var(--on-accent);border:none;border-radius:8px;padding:11px;font-size:14px;font-weight:700;cursor:pointer;font-family:\'DM Sans\',sans-serif">'+
      '✓ Envoyer la déclaration à l\'admin</button>'+
      '</div>';

    document.getElementById("btn-submit-decl").addEventListener("click",function(){
      soumettreDeclaration(mid,aid);
    });
  });

  return '<div class="empty" style="padding:12px">Chargement des paiements en attente…</div>';
}

function onDeclTypeChange(){
  var sel=E("decl-type");
  if(!sel)return;
  var parts=sel.value.split(":");
  var montant=parts[2]?parseMontant(parts[2]):0;
  var mEl=E("decl-montant");
  if(mEl&&montant>0)mEl.value=montant;
  else if(mEl&&montant===0)mEl.value="";
}

function soumettreDeclaration(mid, aid){
  var sel=E("decl-type");
  var montant=parseMontant((E("decl-montant")||{}).value);
  var date=(E("decl-date")||{}).value;
  var ref=((E("decl-ref")||{}).value||"").trim();
  var msgEl=E("decl-msg");

  if(!sel||!sel.value){showDeclMsg("Sélectionnez ce que vous payez","e");return;}
  if(!montant||montant<=0){showDeclMsg("Entrez un montant valide","e");return;}
  if(!date){showDeclMsg("Entrez la date du paiement","e");return;}

  var parts=sel.value.split(":");
  var typeLabel=parts[0];        // cotisation | retard | amende | remboursement | adhesion | tontine_cotisation | projet
  var itemId=parts[1]||null;     // id exact de l'élément
  var extraId=parts[2]||null;    // tontine_id pour tontine_cotisation
  var btn=E("btn-submit-decl");
  if(btn){btn.disabled=true;btn.textContent="Envoi en cours…";}

  var payload={
    association_id:aid,
    membre_id:mid,
    type:typeLabel,
    cotisation_id:typeLabel==="cotisation"&&itemId?itemId:null,
    retard_id:typeLabel==="retard"&&itemId?itemId:null,
    amende_id:typeLabel==="amende"&&itemId?itemId:null,
    remboursement_id:typeLabel==="remboursement"&&itemId?itemId:null,
    tontine_cotisation_id:typeLabel==="tontine_cotisation"&&itemId?itemId:null,
    tontine_id:typeLabel==="tontine_cotisation"&&extraId?extraId:null,
    projet_participant_id:typeLabel==="projet"&&itemId?itemId:null,
    montant:montant,
    date_paiement:date,
    reference:ref||null,
    statut:"en_attente",
    created_at:new Date().toISOString()
  };

  // Fonds d'adhésion dû choisi dans la liste : la validation marquera cette ligne payée
  if(typeLabel==="adhesion"&&itemId==="regul"){payload.regularisation=true;itemId=null;}
  if(typeLabel==="adhesion"&&itemId)payload.adhesion_id=itemId;
  // Remboursement d'un prêt sur la caisse des primes : la validation clôture ce prêt
  if(typeLabel==="pret_tontine"&&itemId)payload.tontine_pret_id=itemId;
  // Remboursement d'une vente d'argent : la validation solde la vente
  if(typeLabel==="va_remboursement"&&itemId)payload.va_pret_id=itemId;
  sb.from("declarations_paiement").insert(payload).then(function(r){
    if(btn){btn.disabled=false;btn.textContent="✓ Envoyer la déclaration à l'admin";}
    if(r.error&&r.error.code==="23505"&&typeLabel==="va_remboursement"){showDeclMsg("Ce remboursement est déjà déclaré et attend la validation du trésorier.","e");return;}
    if(r.error){showDeclMsg("Erreur : "+r.error.message,"e");return;}
    showDeclMsg("✅ Déclaration envoyée ! L'admin la validera prochainement.","s");
    if(E("decl-montant"))E("decl-montant").value="";
    if(E("decl-ref"))E("decl-ref").value="";
    if(sel)sel.value="";
  });
}

// Le membre met à jour sa propre adresse (fonction Supabase sécurisée : seul le champ adresse de SA fiche)
function sauverMonAdresse(){
  var el=E("mb-adresse");if(!el||!window._mbAid)return;
  var adr=el.value.trim();
  sb.rpc("maj_mon_adresse",{p_association_id:window._mbAid,p_adresse:adr}).then(function(r){
    if(r.error){toastErr("Erreur : "+r.error.message);return;}
    if(window._mbM)window._mbM.adresse=adr||null;
    toastOk("✅ Adresse enregistrée");
  });
}

function showDeclMsg(msg,type){
  var e=E("decl-msg");if(!e)return;
  e.className="al al-"+(type==="s"?"s":type==="w"?"w":"e");
  e.textContent=msg;e.classList.remove("hidden");
  if(type==="s")setTimeout(function(){e.classList.add("hidden");},6000);
}

