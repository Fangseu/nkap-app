// ══════════════════════════════════════════════════════════════
// HISTORIQUE DES OPÉRATIONS (page « historique »)
// Affiche le journal d'audit (table audit_log, rempli automatiquement par la base
// sur les tables d'argent + fiches membres ; personne ne peut le modifier).
// Accès : président / admin sans rôle de bureau, commissaire aux comptes (lecture),
// superadmin (toutes les associations). Lecture seule.
// ══════════════════════════════════════════════════════════════
var HIST_PAGE = 100;
var _hist = { lignes: [], fin: false, aid: null, membres: {}, emails: {} };

var HIST_MODULES = {
  cotisations: "Cotisations", adhesions: "Adhésions", fonds_adhesion: "Fonds d'adhésion",
  retards: "Retards", amendes: "Amendes", dons: "Enveloppes", remboursements: "Remboursements",
  sorties_caisse: "Sorties de caisse", virements_cotisation: "Virements cotisation",
  caisses_perso: "Caisses perso.", caisse_operations: "Opérations de caisse",
  projets_participants: "Projets", declarations_paiement: "Déclarations de paiement",
  tontine_tirage: "Tirages tontine", tontine_cotisations: "Cotisations tontine",
  tontine_distributions: "Versements tontine", tontine_primes_repartition: "Répartition des primes",
  tontine_prets_primes: "Prêts tontine", va_depots: "Vente Argent — dépôts", va_prets: "Vente Argent — prêts",
  va_retraits: "Vente Argent — retraits", va_demandes_depot: "Vente Argent — demandes de dépôt",
  va_demandes_retrait: "Vente Argent — demandes de retrait", prets: "Prêts", prets_interets: "Prêts (intérêts)",
  soldes_ouverture: "Soldes d'ouverture", membres: "Fiches membres"
};
// Libellés des champs les plus courants (les autres sont affichés tels quels)
var HIST_CHAMPS = {
  montant: "Montant", montant_du: "Montant dû", solde: "Solde", statut: "Statut", membre_id: "Membre",
  date_paiement: "Date de paiement", date_operation: "Date", date_sortie: "Date", motif: "Motif",
  description: "Description", note: "Note", notes: "Notes", type: "Type", montant_gain: "Gain",
  interets: "Intérêts", date_echeance: "Échéance", prenom: "Prénom", nom: "Nom", email: "Email",
  tel: "Téléphone", date_infraction: "Date", mois: "Mois", mois_calendrier: "Mois", caisse: "Caisse",
  date_solde: "Date du solde", validated_at: "Validé le", reference: "Référence", beneficiaire: "Bénéficiaire"
};
var HIST_IGNORES = { id: 1, association_id: 1, created_at: 1, updated_at: 1, photo_url: 1 };
var HIST_ARGENT = { montant: 1, montant_du: 1, solde: 1, montant_gain: 1, interets: 1, montant_pot: 1, prime_enchere: 1, montant_brut: 1, retenue_prets: 1, solde_restant: 1 };

function _histPeutVoir() {
  if (window._isSuperAdmin || (typeof CU !== "undefined" && CU && CU.email === SUPERADMIN_EMAIL)) return true;
  var r = window._roleInBureau;
  return !r || r === "president" || r === "commissaire";
}
function _histSuper() { return !!(window._isSuperAdmin || (typeof CU !== "undefined" && CU && CU.email === SUPERADMIN_EMAIL)); }

function _histNomMembre(id) { var m = _hist.membres[id]; return m ? ((m.prenom || "") + " " + (m.nom || "")).trim() : ""; }
// Nom introuvable : membre supprimé depuis (ou fiches non lisibles pour ce compte)
function _histInconnu() { return Object.keys(_hist.membres).length ? "membre supprimé" : "membre"; }
function _histAuteur(email) {
  if (!email) return "⚙️ Automatique";
  var m = _hist.emails[String(email).toLowerCase()];
  return m ? ((m.prenom || "") + " " + (m.nom || "")).trim() : email;
}
function _histValeur(k, v) {
  if (v === null || v === undefined || v === "") return "—";
  if (k === "membre_id" || k === "hote_membre_id" || k === "beneficiaire_id") return _histNomMembre(v) || _histInconnu();
  if (HIST_ARGENT[k] && !isNaN(+v)) return fmt(v) + " " + getSym();
  if (typeof v === "object") return JSON.stringify(v).slice(0, 80);
  var s = String(v);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return new Date(s).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.split("-").reverse().join("/");
  return s.length > 80 ? s.slice(0, 79) + "…" : s;
}
// Champs modifiés (UPDATE) : [[champ, avant, après]]
function histDifferences(oldD, newD) {
  var out = [];
  oldD = oldD || {}; newD = newD || {};
  Object.keys(Object.assign({}, oldD, newD)).forEach(function (k) {
    if (HIST_IGNORES[k]) return;
    if (JSON.stringify(oldD[k]) !== JSON.stringify(newD[k])) out.push([k, oldD[k], newD[k]]);
  });
  return out;
}
// Résumé d'une ligne : qui est concerné, quel montant
function histResume(l) {
  var d = l.new_data || l.old_data || {};
  var parts = [];
  var mid = d.membre_id || d.beneficiaire_id;
  if (l.table_name === "membres") parts.push(esc(((d.prenom || "") + " " + (d.nom || "")).trim()));
  else if (mid) parts.push(esc(_histNomMembre(mid) || _histInconnu()));
  var mt = d.montant != null ? d.montant : d.montant_du != null ? d.montant_du : d.solde;
  if (mt != null && !isNaN(+mt)) parts.push("<b>" + fmt(mt) + " " + getSym() + "</b>");
  var lib = d.motif || d.description || d.note || d.nom && l.table_name !== "membres" && d.nom;
  if (lib) parts.push('<span style="color:var(--text3)">' + esc(String(lib).slice(0, 60)) + "</span>");
  return parts.join(" · ");
}

function rHistorique() {
  var z = E("historique-zone"); if (!z || !CA) return;
  if (!_histPeutVoir()) { z.innerHTML = '<div class="empty">Réservé au président, au commissaire aux comptes et au superadmin.</div>'; return; }
  var auj = td(), il30 = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  var opts = Object.keys(HIST_MODULES).sort(function (a, b) { return HIST_MODULES[a].localeCompare(HIST_MODULES[b]); })
    .map(function (k) { return '<option value="' + k + '">' + esc(HIST_MODULES[k]) + "</option>"; }).join("");
  z.innerHTML =
    '<div class="card"><div class="card-title">🔍 Historique des opérations</div>' +
    '<div style="font-size:13px;color:var(--text2);margin-bottom:12px">Chaque ajout, modification ou suppression d\'argent (et des fiches membres) est enregistré automatiquement : qui, quand, avant / après. Personne ne peut modifier cet historique.</div>' +
    (_histSuper() ? '<div class="fg" style="max-width:360px"><label>Association</label><select id="hist-assoc" onchange="histCharger()"><option value="' + CA.id + '">' + esc(CA.nom || "") + "</option></select></div>" : "") +
    '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">' +
    '<div class="fg" style="margin:0"><label>Du</label><input type="date" id="hist-du" value="' + il30 + '" onchange="histCharger()"></div>' +
    '<div class="fg" style="margin:0"><label>Au</label><input type="date" id="hist-au" value="' + auj + '" onchange="histCharger()"></div>' +
    '<div class="fg" style="margin:0"><label>Module</label><select id="hist-module" onchange="histCharger()"><option value="">Tous</option>' + opts + "</select></div>" +
    '<div class="fg" style="margin:0"><label>Action</label><select id="hist-op" onchange="histCharger()"><option value="">Toutes</option><option value="INSERT">➕ Ajouts</option><option value="UPDATE">✏️ Modifications</option><option value="DELETE">🗑️ Suppressions</option></select></div>' +
    '<div class="fg" style="margin:0"><label>Membre concerné</label><select id="hist-membre" onchange="histCharger()"><option value="">Tous</option></select></div>' +
    '<div class="fg" style="margin:0"><label>Fait par</label><select id="hist-auteur" onchange="histCharger()"><option value="">Tout le monde</option></select></div>' +
    '<button type="button" class="btn btn-secondary" onclick="histExporter()">⬇️ Export Excel (CSV)</button>' +
    "</div></div>" +
    '<div class="card"><div id="hist-liste"><div class="empty">Chargement…</div></div>' +
    '<div id="hist-plus" style="text-align:center;margin-top:10px;display:none"><button type="button" class="btn btn-secondary" onclick="histCharger(true)">Afficher plus</button></div></div>';
  if (_histSuper()) {
    var liste = (typeof SA_ALL_ASSOC !== "undefined" && SA_ALL_ASSOC && SA_ALL_ASSOC.length) ? Promise.resolve({ data: SA_ALL_ASSOC }) : sb.from("associations").select("id,nom").order("nom");
    liste.then(function (r) {
      var sel = E("hist-assoc"); if (!sel) return;
      sel.innerHTML = (r.data || []).slice().sort(function (a, b) { return String(a.nom).localeCompare(String(b.nom)); })
        .map(function (a) { return '<option value="' + a.id + '"' + (a.id === CA.id ? " selected" : "") + ">" + esc(a.nom) + "</option>"; }).join("");
    });
  }
  histCharger();
}

function _histAssoc() { var s = E("hist-assoc"); return (s && s.value) || CA.id; }

// Membres de l'association (noms, emails) : pour afficher des noms plutôt que des identifiants
function _histChargerMembres(aid) {
  if (_hist.aid === aid) return Promise.resolve();
  return Promise.all([
    sb.from("membres").select("id,prenom,nom,email").eq("association_id", aid),
    sb.from("utilisateurs").select("email,prenom,nom").eq("association_id", aid)
  ]).then(function (rs) {
    _hist.aid = aid; _hist.membres = {}; _hist.emails = {};
    (rs[1].data || []).forEach(function (u) { if (u.email && (u.prenom || u.nom)) _hist.emails[u.email.toLowerCase()] = u; });
    (rs[0].data || []).forEach(function (m) { _hist.membres[m.id] = m; if (m.email) _hist.emails[m.email.toLowerCase()] = m; });
    var sm = E("hist-membre");
    if (sm) sm.innerHTML = '<option value="">Tous</option>' + (rs[0].data || []).slice().sort(function (a, b) { return _histNomMembre(a.id).localeCompare(_histNomMembre(b.id)); })
      .map(function (m) { return '<option value="' + m.id + '">' + esc(_histNomMembre(m.id)) + "</option>"; }).join("");
  });
}

function _histRequete(aid, de, a) {
  var q = sb.from("audit_log").select("id,created_at,table_name,operation,row_id,user_email,old_data,new_data")
    .eq("association_id", aid).order("created_at", { ascending: false }).order("id", { ascending: false });
  var du = (E("hist-du") || {}).value, au = (E("hist-au") || {}).value;
  if (du) q = q.gte("created_at", du + "T00:00:00");
  if (au) { var f = new Date(au + "T00:00:00"); f.setDate(f.getDate() + 1); q = q.lt("created_at", f.toISOString().slice(0, 10) + "T00:00:00"); }
  var mod = (E("hist-module") || {}).value; if (mod) q = q.eq("table_name", mod);
  var op = (E("hist-op") || {}).value; if (op) q = q.eq("operation", op);
  var aut = (E("hist-auteur") || {}).value; if (aut) q = aut === "__auto" ? q.is("user_email", null) : q.eq("user_email", aut);
  var mb = (E("hist-membre") || {}).value;
  if (mb && /^[0-9a-f-]{36}$/i.test(mb)) q = q.or("new_data->>membre_id.eq." + mb + ",old_data->>membre_id.eq." + mb + ",row_id.eq." + mb);
  return q.range(de, a);
}

function histCharger(suite) {
  var aid = _histAssoc(), zl = E("hist-liste"); if (!zl) return;
  if (!suite) { _hist.lignes = []; _hist.fin = false; zl.innerHTML = '<div class="empty">Chargement…</div>'; }
  var membreAvant = (E("hist-membre") || {}).value;
  _histChargerMembres(aid).then(function () {
    if (membreAvant && E("hist-membre")) E("hist-membre").value = membreAvant;
    var de = _hist.lignes.length;
    return _histRequete(aid, de, de + HIST_PAGE - 1);
  }).then(function (r) {
    if (r.error) { zl.innerHTML = '<div class="alert alert-error">Lecture impossible : ' + esc(r.error.message) + "</div>"; return; }
    var nv = r.data || [];
    _hist.lignes = _hist.lignes.concat(nv);
    _hist.fin = nv.length < HIST_PAGE;
    _histMajAuteurs();
    _histAfficher();
  }).catch(function (e) { zl.innerHTML = '<div class="alert alert-error">' + esc(e.message || e) + "</div>"; });
}

// Liste « Fait par » : les personnes vues dans l'historique chargé (garde la sélection)
function _histMajAuteurs() {
  var s = E("hist-auteur"); if (!s) return;
  var cur = s.value, vus = {};
  Array.prototype.forEach.call(s.options, function (o) { if (o.value) vus[o.value] = o.textContent; });
  _hist.lignes.forEach(function (l) { var k = l.user_email || "__auto"; if (!vus[k]) vus[k] = _histAuteur(l.user_email); });
  s.innerHTML = '<option value="">Tout le monde</option>' + Object.keys(vus).sort(function (a, b) { return vus[a].localeCompare(vus[b]); })
    .map(function (k) { return '<option value="' + esc(k) + '">' + esc(vus[k]) + "</option>"; }).join("");
  s.value = cur;
}

function _histAfficher() {
  var zl = E("hist-liste"); if (!zl) return;
  var L = _hist.lignes;
  if (!L.length) { zl.innerHTML = '<div class="empty">Aucune opération pour ces filtres.</div>'; E("hist-plus").style.display = "none"; return; }
  var BADGE = { INSERT: ['badge-green', "➕ Ajout"], UPDATE: ['badge-yellow', "✏️ Modification"], DELETE: ['badge-red', "🗑️ Suppression"] };
  var h = '<div style="font-size:12px;color:var(--text3);margin-bottom:8px">' + L.length + " opération" + (L.length > 1 ? "s" : "") + (_hist.fin ? "" : " affichées (il y en a d'autres)") + "</div>";
  h += L.map(function (l, i) {
    var b = BADGE[l.operation] || ["badge-gray", l.operation];
    var diffs = l.operation === "UPDATE" ? histDifferences(l.old_data, l.new_data) : [];
    var diffTxt = diffs.slice(0, 3).map(function (d) {
      return esc(HIST_CHAMPS[d[0]] || d[0]) + " : " + esc(_histValeur(d[0], d[1])) + " → <b>" + esc(_histValeur(d[0], d[2])) + "</b>";
    }).join(" · ");
    var quand = new Date(l.created_at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    return '<div style="border-top:1px solid var(--border);padding:9px 0">' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
      '<span style="font-size:12px;color:var(--text3);min-width:118px">' + quand + "</span>" +
      '<span class="badge ' + b[0] + '">' + b[1] + "</span>" +
      '<span style="font-weight:600;font-size:13px">' + esc(HIST_MODULES[l.table_name] || l.table_name) + "</span>" +
      '<span style="font-size:13px">' + histResume(l) + "</span>" +
      '<span style="margin-left:auto;font-size:12px;color:var(--text2)">par ' + esc(_histAuteur(l.user_email)) + "</span></div>" +
      (diffTxt ? '<div style="font-size:12px;color:var(--text2);margin:4px 0 0 126px">' + diffTxt + (diffs.length > 3 ? " · …" : "") + "</div>" : "") +
      '<div style="margin:4px 0 0 126px"><a href="javascript:void(0)" style="font-size:12px;color:var(--accent-ink)" onclick="histDetail(' + i + ')">Détail</a><div id="hist-det-' + i + '"></div></div>' +
      "</div>";
  }).join("");
  zl.innerHTML = h;
  E("hist-plus").style.display = _hist.fin ? "none" : "block";
}

function histDetail(i) {
  var z = E("hist-det-" + i), l = _hist.lignes[i]; if (!z || !l) return;
  if (z.innerHTML) { z.innerHTML = ""; return; }
  var o = l.old_data || {}, n = l.new_data || {};
  var cles = Object.keys(Object.assign({}, o, n)).filter(function (k) { return !HIST_IGNORES[k]; });
  z.innerHTML = '<table style="font-size:12px;border-collapse:collapse;margin-top:6px;max-width:100%"><tr style="color:var(--text3)"><th style="text-align:left;padding:3px 8px">Champ</th>' +
    (l.operation !== "INSERT" ? '<th style="text-align:left;padding:3px 8px">Avant</th>' : "") + (l.operation !== "DELETE" ? '<th style="text-align:left;padding:3px 8px">Après</th>' : "") + "</tr>" +
    cles.map(function (k) {
      var change = l.operation === "UPDATE" && JSON.stringify(o[k]) !== JSON.stringify(n[k]);
      return '<tr style="border-top:1px solid var(--border)' + (change ? ";background:var(--accent-light)" : "") + '"><td style="padding:3px 8px">' + esc(HIST_CHAMPS[k] || k) + "</td>" +
        (l.operation !== "INSERT" ? '<td style="padding:3px 8px">' + esc(_histValeur(k, o[k])) + "</td>" : "") +
        (l.operation !== "DELETE" ? '<td style="padding:3px 8px">' + esc(_histValeur(k, n[k])) + "</td>" : "") + "</tr>";
    }).join("") + "</table>";
}

// Export CSV (s'ouvre dans Excel) de tout ce qui correspond aux filtres, par paquets
function histExporter() {
  var aid = _histAssoc(), toutes = [], max = 10000;
  toast("Préparation de l'export…");
  (function page(de) {
    _histRequete(aid, de, de + 999).then(function (r) {
      if (r.error) { toastErr("Export impossible : " + r.error.message); return; }
      toutes = toutes.concat(r.data || []);
      if ((r.data || []).length === 1000 && toutes.length < max) return page(de + 1000);
      var OPL = { INSERT: "Ajout", UPDATE: "Modification", DELETE: "Suppression" };
      var cell = function (v) { v = String(v == null ? "" : v).replace(/\r?\n/g, " "); return /[";]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      var csv = "\ufeffDate;Heure;Action;Module;Concerné;Montant;Changements;Fait par\r\n" + toutes.map(function (l) {
        var d = l.new_data || l.old_data || {}, dt = new Date(l.created_at);
        var concerne = l.table_name === "membres" ? ((d.prenom || "") + " " + (d.nom || "")).trim() : _histNomMembre(d.membre_id || d.beneficiaire_id);
        var mt = d.montant != null ? d.montant : d.montant_du != null ? d.montant_du : d.solde;
        var ch = l.operation === "UPDATE" ? histDifferences(l.old_data, l.new_data).map(function (x) { return (HIST_CHAMPS[x[0]] || x[0]) + " : " + _histValeur(x[0], x[1]) + " → " + _histValeur(x[0], x[2]); }).join(" | ") : "";
        return [dt.toLocaleDateString("fr-FR"), dt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }), OPL[l.operation] || l.operation,
          HIST_MODULES[l.table_name] || l.table_name, concerne, mt != null && !isNaN(+mt) ? String(mt).replace(".", ",") : "", ch, _histAuteur(l.user_email)].map(cell).join(";");
      }).join("\r\n");
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      a.download = "historique-operations-" + td() + ".csv";
      document.body.appendChild(a); a.click(); a.remove();
      toast("✅ " + toutes.length + " opération(s) exportée(s)" + (toutes.length >= max ? " (limite de " + max + " atteinte : réduisez la période)" : ""));
    });
  })(0);
}

// ── Routage : la page est gérée ici, après l'aiguillage principal
(function () {
  if (typeof PERMS_BUREAU !== "undefined" && PERMS_BUREAU.commissaire && PERMS_BUREAU.commissaire.indexOf("historique") < 0) PERMS_BUREAU.commissaire.push("historique");
  if (typeof G !== "function") return;
  var _G0 = G;
  G = function (p) {
    var r = _G0.apply(this, arguments);
    if (p === "historique" && E("page-historique") && E("page-historique").classList.contains("active")) {
      var te = E("page-title"); if (te) te.textContent = "Historique des opérations";
      rHistorique();
    }
    return r;
  };
})();
