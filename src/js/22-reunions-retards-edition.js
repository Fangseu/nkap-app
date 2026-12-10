// ================================================================
// TRANCHES HORAIRES RETARD
// ================================================================
function getTranches() {
  var tranches = [
    {label: (CA&&CA.heure_reunion||'17:30') + ' - ' + (CA&&CA.tranche1_max||'18:00'), montant: (CA&&CA.tranche1_montant)||2.5},
    {label: (CA&&CA.tranche1_max||'18:00') + ' - ' + (CA&&CA.tranche2_max||'19:00'), montant: (CA&&CA.tranche2_montant)||5},
    {label: (CA&&CA.tranche2_max||'19:00') + ' - ' + (CA&&CA.tranche3_max||'20:00'), montant: (CA&&CA.tranche3_montant)||10},
    {label: 'Après ' + (CA&&CA.tranche3_max||'20:00'), montant: 0}
  ];
  return tranches;
}

function buildTrancheSelect(mid, selectedMontant) {
  var tranches = getTranches();
  var opts = '<option value="0">Selectionner une tranche...</option>' +
    tranches.map(function(t) {
      var sel = selectedMontant && +selectedMontant === +t.montant ? ' selected' : '';
      return '<option value="' + t.montant + '"' + sel + '>' + t.label + ' → ' + fmt(t.montant) + ' EUR</option>';
    }).join('');
  return '<select onchange="upRPTranche(\'' + mid + '\',this.value)" style="font-size:12px;padding:4px 8px;width:100%;margin-top:4px">' + opts + '</select>';
}

function upRPTranche(mid, montant) {
  // Update montant display
  var mEl = document.getElementById('rhm-' + mid);
  if (mEl) mEl.textContent = +montant > 0 ? ('→ ' + fmt(+montant) + ' '+getSym()) : '';
  // Store montant on the radio button
  var radio = document.querySelector('input[name="rp-' + mid + '"]:checked');
  if (radio) radio.dataset.montant = montant;
}

// Override pReun to use dropdown tranches
function pReun() {
  var heure = (CA&&CA.heure_reunion)||'17:30';
  var infoEl = E('reun-saison-info');
  if (infoEl) infoEl.textContent = 'Saison ' + saison() + ' — Depuis le ' + fdD(debut()) + ' — Heure fixee: ' + heure + ' | T1: ' + fmt((CA&&CA.tranche1_montant)||2.5) + ' EUR | T2: ' + fmt((CA&&CA.tranche2_montant)||5) + ' EUR | Amende: ' + fmt((CA&&CA.montant_amende_absence)||15) + ' EUR apres ' + ((CA&&CA.nb_absences_avant_amende)||3) + ' absences';

  var dt = E('reun-dt'); if (dt) dt.value = td();
  var grid = E('reun-presences'); if (!grid) return;
  var actifs = MC.filter(function(m) { return m.statut === 'actif'; });
  grid.innerHTML = actifs.map(function(m) {
    return '<div style="background:var(--bg3);border:1px solid var(--border);border-radius:var(--radius-sm);padding:10px;margin-bottom:6px">' +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
      avEl(m.id) +
      '<span style="font-size:13px;font-weight:500;flex:1;min-width:100px">' + esc(m.prenom) + ' ' + esc(m.nom) + '</span>' +
      '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
      '<label style="display:flex;align-items:center;gap:3px;cursor:pointer;font-size:12px;padding:5px 10px;border-radius:6px;border:1px solid var(--green);background:rgba(26,158,122,.1);color:var(--green)">' +
      '<input type="radio" name="rp-' + m.id + '" value="heure" checked onchange="upRP(\'' + m.id + '\')" style="accent-color:var(--green)"> Heure</label>' +
      '<label style="display:flex;align-items:center;gap:3px;cursor:pointer;font-size:12px;padding:5px 10px;border-radius:6px;border:1px solid var(--accent);background:var(--accent-light);color:var(--accent-ink)">' +
      '<input type="radio" name="rp-' + m.id + '" value="retard" onchange="upRP(\'' + m.id + '\')" style="accent-color:var(--accent)"> Retard</label>' +
      '<label style="display:flex;align-items:center;gap:3px;cursor:pointer;font-size:12px;padding:5px 10px;border-radius:6px;border:1px solid var(--red);background:rgba(244,100,95,.1);color:var(--red)">' +
      '<input type="radio" name="rp-' + m.id + '" value="absent" onchange="upRP(\'' + m.id + '\')" style="accent-color:var(--red)"> Absent</label>' +
      '</div></div>' +
      '<div id="rh-' + m.id + '" style="display:none;margin-top:8px">' +
      buildTrancheSelect(m.id, 0) +
      '</div>' +
      '</div>';
  }).join('');
}

function upRP(mid) {
  var radioEl = document.querySelector('input[name="rp-' + mid + '"]:checked');
  var val = radioEl ? radioEl.value : 'heure';
  var div = E('rh-' + mid);
  if (val === 'retard') {
    if (div) div.style.display = 'block';
  } else {
    if (div) div.style.display = 'none';
  }
}

// Override saveReun to use tranche dropdown values
// saveReun — version unique avec lock anti-double-click
function saveReun() {
  if(!CA||!isAdmin()){toastErr('Permission refusée');return;}
  // ── Lock global — empêche toute double exécution ──────────────
  if(window._saveReunRunning){toastWarn('Enregistrement en cours...');return;}
  window._saveReunRunning = true;

  var titre = gV('reun-titre'), date = E('reun-dt').value;
  if (!titre || !date) {
    window._saveReunRunning = false;
    alert('Titre et date requis.');
    return;
  }

  // Désactiver le bouton visuellement
  var _btn = document.querySelector('[onclick="saveReun()"]');
  if(_btn){_btn.disabled=true;_btn.textContent='Enregistrement...';}

  function _restore(){
    window._saveReunRunning = false;
    if(_btn){_btn.disabled=false;_btn.textContent='Enregistrer la réunion';}
  }

  var actifs = MC.filter(function(m) { return m.statut === 'actif'; });
  var presents = [], retards_list = [], absents = [];
  actifs.forEach(function(m) {
    var radioEl = document.querySelector('input[name="rp-' + m.id + '"]:checked');
    var val = radioEl ? radioEl.value : 'heure';
    if (val === 'absent') {
      absents.push(m.id);
    } else if (val === 'retard') {
      var sel = document.querySelector('#rh-' + m.id + ' select');
      var montant = sel ? parseMontant(sel.value) : 0;
      var heure = new Date().toTimeString().slice(0,5);
      retards_list.push({membreId: m.id, heure: heure, montant: montant});
      presents.push(m.id);
    } else {
      presents.push(m.id);
    }
  });
  var lieu = gV('reun-lieu'), notes = gV('reun-notes');
  sb.from('reunions').insert({
    association_id:CA.id, titre:titre, date_reunion:date,
    lieu:lieu||null, notes:notes||null,
    presents:presents, absents:absents, retards_list:retards_list
  }).select().single().then(function(r) {
    if (r.error) { toastErr('Erreur: ' + r.error.message); _restore(); return; }
    var reun = r.data;
    var sym = getSym();
    var retsData = retards_list.filter(function(r2) { return r2.montant > 0; }).map(function(r2) {
      return {association_id:CA.id, membre_id:r2.membreId, motif:'Retard reunion: '+titre,
              montant:r2.montant, date_infraction:date, statut:'impaye', source:'reunion', reunion_id:reun.id};
    });
    var p = retsData.length ? sb.from('retards').insert(retsData) : Promise.resolve();
    p.then(function() {
      retsData.forEach(function(ret){ notifierEmailSanction(ret.membre_id,'Retard',ret.montant,ret.motif,sym); });
      sb.from('reunions').select('id,absents,date_reunion').eq('association_id',CA.id).then(function(ra) {
        var allR = ra.data || [];
        var nbS = (CA&&CA.nb_absences_avant_amende)||3, montAm = (CA&&CA.montant_amende_absence)||15;
        var amData = [];
        absents.forEach(function(mid) {
          var nbAv = nbAbsSaison(mid, allR, reun.id);
          if (nbAv+1 >= nbS) amData.push({
            association_id:CA.id, membre_id:mid,
            motif:'Amende absence ('+(nbAv+1)+'e saison '+saison()+') -- '+titre,
            montant:montAm, date_infraction:date, statut:'impaye', source:'reunion', reunion_id:reun.id
          });
        });
        var p2 = amData.length ? sb.from('amendes').insert(amData) : Promise.resolve();
        p2.then(function() {
          amData.forEach(function(am){ notifierEmailSanction(am.membre_id,'Amende',am.montant,am.motif,sym); });
          // Réinitialiser le formulaire
          if(E('reun-titre'))E('reun-titre').value='';
          if(E('reun-notes'))E('reun-notes').value='';
          if(E('reun-lieu'))E('reun-lieu').value='';
          toastOk('✅ Réunion enregistrée');
          _restore();
          rReuns();
          var _p=E('page-reunions');
          if(_p){var _t=_p.querySelectorAll('.tab');if(_t.length)_t[0].click();}
        }).catch(function(e){ toastErr('Erreur amendes: '+(e.message||e)); _restore(); });
      }).catch(function(e){ toastErr('Erreur: '+(e.message||e)); _restore(); });
    }).catch(function(e){ toastErr('Erreur retards: '+(e.message||e)); _restore(); });
  }).catch(function(e){ toastErr('Erreur: '+(e.message||e)); _restore(); });
}

// ================================================================
// REUNION MODIFIABLE (jour meme seulement)
// ================================================================
var REUN_EDIT_DATA = null;

function toggleReunEdit() {
  var editDiv = E('reun-modal-edit');
  var editBtn = E('reun-modal-edit-btn');
  var saveBtn = E('reun-modal-save');
  if (!editDiv) return;
  var isOpen = !editDiv.classList.contains('hidden');
  if (isOpen) {
    editDiv.classList.add('hidden');
    editBtn.textContent = 'Modifier';
    saveBtn.style.display = 'none';
  } else {
    editDiv.classList.remove('hidden');
    editBtn.textContent = 'Annuler';
    saveBtn.style.display = 'inline-flex';
    buildReunEditForm();
  }
}

function buildReunEditForm() {
  if (!REUN_EDIT_DATA) return;
  var ru = REUN_EDIT_DATA;
  // Lieu
  var lieuEl = E('reun-edit-lieu'); if (lieuEl) lieuEl.value = ru.lieu || '';
  // Notes
  var notesEl = E('reun-edit-notes'); if (notesEl) notesEl.value = ru.notes || '';
  // Presences grid
  var grid = E('reun-edit-presences'); if (!grid) return;
  var actifs = MC.filter(function(m) { return m.statut === 'actif'; });
  grid.innerHTML = actifs.map(function(m) {
    var isPresent = (ru.presents || []).indexOf(m.id) >= 0;
    var isAbsent  = (ru.absents  || []).indexOf(m.id) >= 0;
    var retInfo   = (ru.retards_list || []).find(function(x) { return x.membreId === m.id; });
    var isRetard  = !!retInfo;
    var currentVal = isAbsent ? 'absent' : isRetard ? 'retard' : 'heure';
    return '<div style="background:var(--bg3);border:1px solid var(--border);border-radius:var(--radius-sm);padding:8px;margin-bottom:5px">' +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
      avEl(m.id) + '<span style="font-size:13px;font-weight:500;flex:1">' + esc(m.prenom) + ' ' + esc(m.nom) + '</span>' +
      '<div style="display:flex;gap:5px">' +
      '<label style="font-size:12px;cursor:pointer;padding:4px 8px;border-radius:5px;border:1px solid var(--green);' + (currentVal==='heure'?'background:rgba(62,207,142,.2)':'') + '"><input type="radio" name="ed-rp-' + m.id + '" value="heure" ' + (currentVal==='heure'?'checked':'') + ' onchange="upERP(\'' + m.id + '\')"> Heure</label>' +
      '<label style="font-size:12px;cursor:pointer;padding:4px 8px;border-radius:5px;border:1px solid var(--accent);' + (currentVal==='retard'?'background:rgba(26,158,122,.2)':'') + '"><input type="radio" name="ed-rp-' + m.id + '" value="retard" ' + (currentVal==='retard'?'checked':'') + ' onchange="upERP(\'' + m.id + '\')"> Retard</label>' +
      '<label style="font-size:12px;cursor:pointer;padding:4px 8px;border-radius:5px;border:1px solid var(--red);' + (currentVal==='absent'?'background:rgba(244,100,95,.2)':'') + '"><input type="radio" name="ed-rp-' + m.id + '" value="absent" ' + (currentVal==='absent'?'checked':'') + ' onchange="upERP(\'' + m.id + '\')"> Absent</label>' +
      '</div></div>' +
      '<div id="ed-rh-' + m.id + '" style="display:' + (currentVal==='retard'?'block':'none') + ';margin-top:6px">' +
      buildTrancheSelect('ed-' + m.id, retInfo ? retInfo.montant : 0) +
      '</div>' +
      '</div>';
  }).join('');
}

function upERP(mid) {
  var radioEl = document.querySelector('input[name="ed-rp-' + mid + '"]:checked');
  var val = radioEl ? radioEl.value : 'heure';
  var div = E('ed-rh-' + mid);
  if (div) div.style.display = val === 'retard' ? 'block' : 'none';
}

// ── Lock global anti-race-condition saveReunEdit ─────────────────
var _saveReunLock = false;

async function saveReunEdit() {
  // ── COUCHE 1 : permissions ────────────────────────────────────
  if (!CA || !isAdmin()) { toastErr('Permission refusée'); return; }
  if (!REUN_EDIT_DATA) return;

  // ── COUCHE 2 : lock global (protège même si btn=null) ─────────
  // Contrairement à btn.disabled (local au DOM), ce lock persiste
  // même si le bouton est recréé ou si le modal est re-rendu
  if (_saveReunLock) {
    toastWarn('Enregistrement en cours...');
    return;
  }
  _saveReunLock = true;

  // ── COUCHE 3 : UI feedback immédiat ───────────────────────────
  var _btn = E('reun-modal-save');
  if (_btn) { _btn.disabled = true; _btn.textContent = 'Enregistrement...'; }

  // ── Snapshot des données AVANT tout await ─────────────────────
  // Important : lire REUN_EDIT_DATA et le DOM MAINTENANT
  // car ils peuvent changer pendant les awaits
  var id    = REUN_EDIT_DATA.id;
  var date  = REUN_EDIT_DATA.date_reunion;
  var titre = REUN_EDIT_DATA.titre || '';
  var lieu  = (E('reun-edit-lieu') || {}).value || '';
  var notes = (E('reun-edit-notes') || {}).value || '';
  var sym   = getSym();

  // Snapshot des présences (avant tout await)
  var actifs = MC.filter(function(m) { return m.statut === 'actif'; });
  var presents = [], retards_list = [], absents = [];
  actifs.forEach(function(m) {
    var radioEl = document.querySelector('input[name="ed-rp-' + m.id + '"]:checked');
    var val = radioEl ? radioEl.value : 'heure';
    if (val === 'absent') {
      absents.push(m.id);
    } else if (val === 'retard') {
      var sel = document.querySelector('#ed-rh-' + m.id + ' select');
      var montant = sel ? parseMontant(sel.value) : 0;
      retards_list.push({ membreId: m.id, heure: new Date().toTimeString().slice(0,5), montant: montant });
      presents.push(m.id);
    } else {
      presents.push(m.id);
    }
  });

  // ── Fonction de restauration UI (appelée dans tous les chemins) ─
  function _restore(success) {
    _saveReunLock = false;
    if (_btn) { _btn.disabled = false; _btn.textContent = 'Sauvegarder'; }
    if (success) {
      toastOk('✅ Réunion enregistrée');
      closeModal('modal-reun');
      rReuns();
    }
  }

  // ── COUCHE 4 : try/finally garantit la restauration UI ─────────
  try {
    // 1. Mettre à jour la réunion
    var r0 = await sb.from('reunions')
      .update({ presents: presents, absents: absents, retards_list: retards_list, notes: notes, lieu: lieu || null })
      .eq('id', id);
    if (r0.error) throw new Error('Réunion: ' + r0.error.message);

    // 2. Sanctions auto existantes de cette réunion. On ne repart PAS de zéro :
    //    une sanction déjà payée n'est jamais effacée ni modifiée (sinon le
    //    paiement disparaît et la caisse perd le montant — incident du 10/10/2026).
    var exR = (await sb.from('retards').select('id,membre_id,montant,statut').eq('reunion_id', id).eq('source', 'reunion')).data || [];
    var exA = (await sb.from('amendes').select('id,membre_id,montant,statut').eq('reunion_id', id).eq('source', 'reunion')).data || [];
    var payesConserves = [];

    // 3. Retards : créer les nouveaux, ajuster les impayés, retirer les impayés plus en retard
    var retsVoulus = retards_list.filter(function(r) { return r.montant > 0; });
    var retsData = [];
    for (var iR = 0; iR < retsVoulus.length; iR++) {
      var rv = retsVoulus[iR];
      var exr = exR.find(function(x) { return x.membre_id === rv.membreId; });
      if (!exr) {
        retsData.push({
          association_id: CA.id, membre_id: rv.membreId,
          motif: 'Retard reunion: ' + titre, montant: rv.montant,
          date_infraction: date, statut: 'impaye',
          source: 'reunion', reunion_id: id
        });
      } else if (exr.statut !== 'paye' && +exr.montant !== +rv.montant) {
        var rU = await sb.from('retards').update({ montant: rv.montant }).eq('id', exr.id);
        if (rU.error) throw new Error('Retards: ' + rU.error.message);
      }
    }
    for (var jR = 0; jR < exR.length; jR++) {
      var ex1 = exR[jR];
      if (retsVoulus.find(function(x) { return x.membreId === ex1.membre_id; })) continue;
      if (ex1.statut === 'paye') { payesConserves.push(mNm(ex1.membre_id) + ' (retard)'); continue; }
      var rD = await sb.from('retards').delete().eq('id', ex1.id);
      if (rD.error) throw new Error('Retards: ' + rD.error.message);
    }
    if (retsData.length) {
      var r1 = await sb.from('retards').insert(retsData);
      if (r1.error) throw new Error('Retards: ' + r1.error.message);
      // Emails APRÈS confirmation DB — uniquement pour les nouveaux retards
      retsData.forEach(function(r) {
        notifierEmailSanction(r.membre_id, 'Retard', r.montant, r.motif, sym);
      });
    }

    // 4. Amendes d'absence : même principe
    var allR = (await sb.from('reunions')
      .select('id,absents,date_reunion')
      .eq('association_id', CA.id)).data || [];
    var nbS   = (CA && CA.nb_absences_avant_amende) || 3;
    var montAm = (CA && CA.montant_amende_absence) || 15;
    var amVoulus = absents.filter(function(mid) { return nbAbsSaison(mid, allR, id) + 1 >= nbS; });
    var amData = amVoulus
      .filter(function(mid) { return !exA.find(function(x) { return x.membre_id === mid; }); })
      .map(function(mid) {
        return {
          association_id: CA.id, membre_id: mid,
          motif: 'Amende absence -- ' + titre, montant: montAm,
          date_infraction: date, statut: 'impaye',
          source: 'reunion', reunion_id: id
        };
      });
    for (var jA = 0; jA < exA.length; jA++) {
      var ex2 = exA[jA];
      if (amVoulus.indexOf(ex2.membre_id) >= 0) continue;
      if (ex2.statut === 'paye') { payesConserves.push(mNm(ex2.membre_id) + ' (amende absence)'); continue; }
      var aD = await sb.from('amendes').delete().eq('id', ex2.id);
      if (aD.error) throw new Error('Amendes: ' + aD.error.message);
    }
    if (amData.length) {
      var r2 = await sb.from('amendes').insert(amData);
      if (r2.error) throw new Error('Amendes: ' + r2.error.message);
      // Emails APRÈS confirmation DB — uniquement pour les nouvelles amendes
      amData.forEach(function(a) {
        notifierEmailSanction(a.membre_id, 'Amende', a.montant, a.motif, sym);
      });
    }
    if (payesConserves.length) {
      toastWarn('Sanction(s) déjà payée(s) conservée(s) : ' + payesConserves.join(', ') + '. Pour l\'annuler, passez par Retards / Amendes.');
    }

    // 5. Succès — restaurer UI
    _restore(true);

  } catch (err) {
    // Échec — restaurer UI sans fermer le modal
    // L'utilisateur peut corriger et réessayer
    _saveReunLock = false;
    if (_btn) { _btn.disabled = false; _btn.textContent = 'Sauvegarder'; }
    toastErr('Erreur: ' + (err.message || String(err)));
    console.error('[saveReunEdit]', err);
  }
}

// Override detReun to add edit button logic (only today)
// detReun — version unique avec gestion appel réunion
function detReun(id) {
  sb.from('reunions').select('*').eq('id', id).eq('association_id',CA.id).single().then(function(r) {
    if (!r.data) return;
    var ru = r.data;
    REUN_EDIT_DATA = ru;
    CURRENT_REUN_ID = id;
    E('reun-modal-titre').textContent = ru.titre;
    var aH = (ru.presents||[]).filter(function(mid) { return !(ru.retards_list||[]).find(function(x) { return x.membreId === mid && x.montant > 0; }); });
    var enR = (ru.retards_list||[]).filter(function(x) { return x.montant > 0; });
    var totR = enR.reduce(function(s,x) { return s+x.montant; }, 0);
    sH('reun-modal-content',
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:14px">' +
      '<div><div class="stat-label">Date</div>' + fdD(ru.date_reunion) + '</div>' +
      '<div><div class="stat-label">Lieu</div>' + (ru.lieu||'--') + '</div>' +
      '<div><div class="stat-label">Total retards</div><span style="color:var(--accent-ink);font-weight:600">' + fmt(totR) + ' '+getSym()+'</span></div></div>' +
      '<hr style="border:none;border-top:1px solid var(--border);margin:12px 0">' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px">' +
      '<div><div style="font-size:11px;color:var(--green);text-transform:uppercase;margin-bottom:8px">A l\'heure (' + aH.length + ')</div>' +
      aH.map(function(mid) { return '<div class="member-row" style="margin-bottom:6px">' + avEl(mid) + '<span>' + mNm(mid) + '</span></div>'; }).join('') +
      (aH.length===0?'<span style="color:var(--text3)">--</span>':'') + '</div>' +
      '<div><div style="font-size:11px;color:var(--accent-ink);text-transform:uppercase;margin-bottom:8px">Retards (' + enR.length + ')</div>' +
      enR.map(function(x) { return '<div style="margin-bottom:8px"><div class="member-row">' + avEl(x.membreId) + '<div><div style="font-size:13px">' + mNm(x.membreId) + '</div><div style="font-size:11px;color:var(--text3)">' + x.heure + ' → ' + fmt(x.montant) + ' '+getSym()+'</div></div></div></div>'; }).join('') +
      (enR.length===0?'<span style="color:var(--text3)">--</span>':'') + '</div>' +
      '<div><div style="font-size:11px;color:var(--red);text-transform:uppercase;margin-bottom:8px">Absents (' + (ru.absents||[]).length + ')</div>' +
      (ru.absents||[]).map(function(mid) { return '<div class="member-row" style="margin-bottom:6px">' + avEl(mid) + '<span>' + mNm(mid) + '</span></div>'; }).join('') +
      ((ru.absents||[]).length===0?'<span style="color:var(--text3)">--</span>':'') + '</div></div>' +
      (ru.notes ? '<hr style="border:none;border-top:1px solid var(--border);margin:12px 0"><div style="font-size:11px;color:var(--text2);text-transform:uppercase;margin-bottom:6px">Notes</div><p style="font-size:13px;color:var(--text2);white-space:pre-line">' + esc(ru.notes) + '</p>' : '')
    );
    // Show edit button for today's meeting AND future meetings (not past ones)
    var editBtn = E('reun-modal-edit-btn');
    var saveBtn = E('reun-modal-save');
    var editDiv = E('reun-modal-edit');
    if (editBtn) {
      var isEditable = ru.date_reunion >= td(); // aujourd'hui ou futur
      editBtn.style.display = isEditable ? 'inline-flex' : 'none';
      if (saveBtn) saveBtn.style.display = 'none';
      if (editDiv) editDiv.classList.add('hidden');
      editBtn.textContent = ru.date_reunion === td() ? '✏️ Faire l\'appel' : '✏️ Modifier';
    }
    E('reun-modal-del').onclick = function() {
      if (!confirm('Supprimer cette reunion?')) return;
      // Les retards/amendes liés sont supprimés avec la réunion : prévenir s'il y en a de payés (ils sortent de la caisse)
      Promise.all([
        sb.from('retards').select('montant').eq('reunion_id', id).eq('statut', 'paye'),
        sb.from('amendes').select('montant').eq('reunion_id', id).eq('statut', 'paye')
      ]).then(function(rp) {
        var payes = (rp[0].data || []).concat(rp[1].data || []);
        if (payes.length) {
          var tot = payes.reduce(function(s, x) { return s + (+x.montant); }, 0);
          if (!confirm('⚠️ Cette réunion a ' + payes.length + ' retard(s)/amende(s) DÉJÀ PAYÉ(S) pour ' + fmt(tot) + ' ' + getSym() + '.\n\nIls seront supprimés aussi et ce montant sortira de la caisse.\n\nSupprimer quand même ?')) return;
        }
        sb.from('retards').delete().eq('reunion_id', id).then(function() {
          sb.from('amendes').delete().eq('reunion_id', id).then(function() {
            sb.from('reunions').delete().eq('id', id).then(function() { closeModal('modal-reun'); rReuns(); });
          });
        });
      });
    };
    openModal('modal-reun');
  });
}



function getDevise(){return (CA&&CA.devise)||"EUR";}
function getDevSymbol(){
  var d=getDevise();
  var map={"EUR":"€","USD":"$","GBP":"£","XAF":"FCFA","XOF":"CFA","MAD":"DH","TND":"DT","DZD":"DA","CAD":"CAD$","CHF":"CHF"};
// getSym défini plus haut
  return map[d]||d;
}
function fmtD(n){return fmt(n)+" "+getDevSymbol();}
function fmtM(n){return fmt(n)+" "+getDevSymbol();}
function updDeviseDisplay(){
  var sym=getDevSymbol();
  document.querySelectorAll(".devise-label").forEach(function(el){el.textContent=sym;});
}
function getCycleActuel(){
  var debut=+((CA&&CA.cycle_debut)||1);
  var duree=+((CA&&CA.cycle_duree)||12);
  var now=new Date(),yr=now.getFullYear(),mois=now.getMonth()+1;
  var cycleStartAn=mois<debut?yr-1:yr;
  var pad=function(n){return n<10?"0"+n:""+n;};
  var start=cycleStartAn+"-"+pad(debut);
  var endDate=new Date(cycleStartAn,debut-1+duree,1);endDate.setDate(0);
  var end=endDate.getFullYear()+"-"+pad(endDate.getMonth()+1);
  return{start:start,end:end,startAn:cycleStartAn,startMois:debut,duree:duree};
}
function updCycleInfo(){
  var el=E("conf-cycle-info");if(!el)return;
  var c=getCycleActuel();
  el.innerHTML="Cycle actuel : <strong>"+c.start+"</strong> → <strong>"+c.end+"</strong> ("+c.duree+" mois)";
}

