// ══════════════════════════════════════════════════════════════
// ACCÈS SUPPORT NKAP (sql/2026-12-18_acces_support.sql)
// Le superadmin ne voit rien d'une association tant que son président ne lui
// ouvre pas un accès (Configuration → Bureau & accès) : 24 h / 48 h / 7 jours,
// « consultation » (lecture seule, vérifiée par la base) ou « demarrage »
// (consultation + import des membres, fonds d'adhésion, soldes d'ouverture,
// invitations). Le président peut couper à tout moment ; l'accès expire seul.
// Côté superadmin : page « sa-support » (associations qui lui ont ouvert un accès,
// bouton Entrer) et bandeau « Mode support » dans l'association visitée.
// ══════════════════════════════════════════════════════════════
var SUPPORT_DUREES = [[24, "24 heures"], [48, "48 heures"], [168, "7 jours"]];
var SUPPORT_MODES = { consultation: "Consultation (lecture seule)", demarrage: "Consultation + Démarrage" };
window._supportActif = false;   // le compte connecté est dans cette association PAR un accès support
window._supportMode = null;
window._supportFin = null;
var _supportMinuteur = null, _supportEtatAsso = null;

function _supFmt(d) {
  return new Date(d).toLocaleString("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
function _supEstSA() { return typeof CU !== "undefined" && CU && CU.email === SUPERADMIN_EMAIL; }
function _supEstPresident() {
  if (_supEstSA() || window._supportActif) return false;
  var r = window._roleInBureau;
  return !r || r === "president";
}

// ── Entrée dans une association : on sait si c'est par un accès support AVANT
//    que le rôle et la lecture seule soient calculés (ordre de _routerSuite)
(function () {
  if (typeof _routerSuite !== "function") return;
  var _rs0 = _routerSuite;
  _routerSuite = function (ud) {
    var self = this, args = arguments;
    window._supportActif = !!(ud && ud.support_jusqu_a);
    window._supportMode = null; window._supportFin = ud && ud.support_jusqu_a || null;
    var suite = function () {
      var r = _rs0.apply(self, args);
      Promise.resolve(r).then(function () { nkSupportMaj(); });
      return r;
    };
    if (!window._supportActif || !ud.association_id) return suite();
    window._supportMode = "consultation"; // par défaut le plus restrictif
    return sb.from("acces_support").select("id,mode,fin").eq("association_id", ud.association_id).is("termine_le", null).maybeSingle()
      .then(function (r) { if (r && r.data) { window._supportMode = r.data.mode; window._supportFin = r.data.fin; } }, function () {})
      .then(suite);
  };
})();
// Consultation : même comportement que le commissaire aux comptes (tout voir, rien modifier)
(function () {
  if (typeof detecterRoleBureau === "function") {
    var _d0 = detecterRoleBureau;
    detecterRoleBureau = function () {
      var r = _d0.apply(this, arguments);
      if (window._supportActif) { window._roleInBureau = window._supportMode === "consultation" ? "commissaire" : null; window._isDelegue = false; }
      return r;
    };
  }
  if (typeof _estLectureSeule === "function") {
    var _l0 = _estLectureSeule;
    _estLectureSeule = function () {
      if (window._supportActif && window._supportMode === "consultation") return true;
      return _l0.apply(this, arguments);
    };
  }
})();

// ── Bandeau : superadmin en mode support, ou président dont l'association a un accès ouvert
function nkSupportMaj() {
  if (typeof CA === "undefined" || !CA || !CA.id) return;
  if (_supportMinuteur) { clearTimeout(_supportMinuteur); _supportMinuteur = null; }
  if (window._supportActif) {
    _supportBandeau();
    var reste = new Date(window._supportFin).getTime() - Date.now();
    if (reste > 0 && reste < 7 * 86400000) _supportMinuteur = setTimeout(function () {
      toast("🛟 L'accès support à " + (CA.nom || "l'association") + " est terminé.");
      setTimeout(function () { location.reload(); }, 1500);
    }, reste + 1000);
    return;
  }
  sb.from("acces_support").select("id,mode,fin,motif").eq("association_id", CA.id).is("termine_le", null).gt("fin", new Date().toISOString()).maybeSingle()
    .then(function (r) {
      _supportEtatAsso = (r && r.data) || null;
      _supportBandeau();
      if (_supportEtatAsso) {
        var reste = new Date(_supportEtatAsso.fin).getTime() - Date.now();
        if (reste > 0 && reste < 7 * 86400000) _supportMinuteur = setTimeout(nkSupportMaj, reste + 1000);
      }
    }, function () {});
}
function _supportBandeau() {
  var b = E("nk-support-bandeau");
  var html = "";
  if (window._supportActif) {
    html = '<div style="font-weight:700">🛟 Mode support — ' + esc(CA.nom || "") + "</div>" +
      '<div style="font-size:12px;opacity:.9">' + esc(SUPPORT_MODES[window._supportMode] || "") + " · jusqu'au " + _supFmt(window._supportFin) + "</div>" +
      '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button type="button" class="btn btn-secondary" style="padding:4px 10px;font-size:12px" onclick="supportTerminer()">Terminer l\'accès</button>' +
      '<button type="button" class="btn btn-secondary" style="padding:4px 10px;font-size:12px" onclick="supportRevenir()">Mon association</button></div>';
  } else if (_supportEtatAsso) {
    html = '<div style="font-weight:700">🛟 Support Nkap actif</div>' +
      '<div style="font-size:12px;opacity:.9">' + esc(SUPPORT_MODES[_supportEtatAsso.mode] || "") + " · jusqu'au " + _supFmt(_supportEtatAsso.fin) + "</div>" +
      (_supEstPresident() ? '<div style="margin-top:6px"><button type="button" class="btn btn-secondary" style="padding:4px 10px;font-size:12px" onclick="supportCouper()">Couper l\'accès</button></div>' : "");
  }
  if (!html) { if (b) b.remove(); return; }
  if (!b) {
    b = document.createElement("div"); b.id = "nk-support-bandeau";
    b.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:900;max-width:300px;background:#1a1a2e;color:#fff;border-radius:12px;padding:10px 14px;box-shadow:0 6px 24px rgba(0,0,0,.25);font-size:13px";
    document.body.appendChild(b);
  }
  b.innerHTML = html;
}

// ── Président : ouvrir / couper (Configuration → Bureau & accès)
function rSupportConfig() {
  var z = E("cfg-support"); if (!z || !CA) return;
  if (_supEstSA() || window._supportActif) { z.style.display = "none"; return; }
  z.style.display = "";
  z.innerHTML = '<div class="card-title">🛟 Accès support Nkap</div><div class="empty">Chargement…</div>';
  sb.from("acces_support").select("id,mode,motif,debut,fin,termine_le,termine_par,ouvert_par_email").eq("association_id", CA.id).order("debut", { ascending: false }).limit(6)
    .then(function (r) {
      var l = r.data || [], maintenant = Date.now();
      var actif = l.find(function (a) { return !a.termine_le && new Date(a.fin).getTime() > maintenant; });
      var h = '<div class="card-title">🛟 Accès support Nkap</div>' +
        '<div style="font-size:13px;color:var(--text2);margin-bottom:12px">Par défaut, l\'équipe Nkap ne voit <b>rien</b> de votre association. Si vous avez besoin d\'aide, vous pouvez lui ouvrir un accès limité dans le temps. Tout ce que fait le support apparaît dans l\'Historique, et vous pouvez couper l\'accès à tout moment.</div>';
      if (actif) {
        h += '<div class="alert alert-warning" style="display:block">🛟 <b>Accès ouvert</b> — ' + esc(SUPPORT_MODES[actif.mode]) + " jusqu'au " + _supFmt(actif.fin) +
          (actif.motif ? '<br><span style="font-size:12px">Motif : ' + esc(actif.motif) + "</span>" : "") + "</div>" +
          (_supEstPresident() ? '<button type="button" class="btn btn-danger" onclick="supportCouper()">Couper l\'accès maintenant</button>' : "");
      } else if (_supEstPresident()) {
        h += '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">' +
          '<div class="fg" style="margin:0"><label>Durée</label><select id="sup-duree">' + SUPPORT_DUREES.map(function (d) { return '<option value="' + d[0] + '"' + (d[0] === 48 ? " selected" : "") + ">" + d[1] + "</option>"; }).join("") + "</select></div>" +
          '<div class="fg" style="margin:0"><label>Le support peut</label><select id="sup-mode"><option value="consultation">Consulter seulement (rien modifier)</option><option value="demarrage">Consulter + préparer le démarrage (membres, fonds, soldes, invitations)</option></select></div>' +
          '<div class="fg" style="margin:0;flex:1;min-width:200px"><label>Motif (facultatif)</label><input id="sup-motif" maxlength="300" placeholder="Ex. : erreur dans la caisse, préparation de l\'espace…"></div>' +
          '<button type="button" class="btn btn-primary" onclick="supportOuvrir(this)">Autoriser le support</button></div>';
      } else {
        h += '<div style="font-size:13px;color:var(--text3)">Seul le président peut ouvrir un accès au support.</div>';
      }
      var passes = l.filter(function (a) { return a !== actif; });
      if (passes.length) {
        var RAISON = { expiration: "expiré", support: "terminé par le support", remplace: "remplacé" };
        h += '<div style="font-size:12px;color:var(--text3);margin-top:14px">Derniers accès :</div><ul style="font-size:12px;color:var(--text2);margin:4px 0 0;padding-left:18px">' +
          passes.map(function (a) {
            var raison = a.termine_par && a.termine_par.indexOf("president:") === 0 ? "coupé par " + a.termine_par.slice(10) : (RAISON[a.termine_par] || "expiré");
            return "<li>" + _supFmt(a.debut) + " → " + _supFmt(a.termine_le || a.fin) + " · " + esc(SUPPORT_MODES[a.mode]) + " · " + esc(raison) + (a.motif ? " · « " + esc(a.motif) + " »" : "") + "</li>";
          }).join("") + "</ul>";
      }
      z.innerHTML = h;
    });
}
function supportOuvrir(btn) {
  var h = +((E("sup-duree") || {}).value || 48), m = (E("sup-mode") || {}).value || "consultation", motif = ((E("sup-motif") || {}).value || "").trim();
  var txt = "Autoriser le support Nkap pendant " + (SUPPORT_DUREES.find(function (d) { return d[0] === h; }) || [0, h + " h"])[1] + " ?\n\n" +
    (m === "consultation" ? "Le support pourra CONSULTER toute l'association (membres, montants, historique) sans rien modifier."
      : "Le support pourra CONSULTER toute l'association et PRÉPARER le démarrage (importer des membres, fonds d'adhésion, soldes d'ouverture, invitations). Il ne pourra pas toucher aux paiements, amendes, tontine, etc.") +
    "\n\nVous pourrez couper l'accès à tout moment.";
  if (!confirm(txt)) return;
  if (btn) btn.disabled = true;
  sb.rpc("ouvrir_acces_support", { p_assoc: CA.id, p_heures: h, p_mode: m, p_motif: motif || null }).then(function (r) {
    if (btn) btn.disabled = false;
    if (r.error) { toastErr("Accès non ouvert : " + r.error.message); return; }
    toast("🛟 Accès support ouvert jusqu'au " + _supFmt(r.data.fin));
    rSupportConfig(); nkSupportMaj();
  });
}
function supportCouper() {
  if (!confirm("Couper l'accès du support maintenant ?\nIl ne verra plus rien de l'association.")) return;
  sb.rpc("couper_acces_support", { p_assoc: CA.id }).then(function (r) {
    if (r.error) { toastErr("Impossible de couper l'accès : " + r.error.message); return; }
    toast("✅ Accès support coupé");
    rSupportConfig(); nkSupportMaj();
  });
}

// ── Superadmin : terminer son intervention / revenir à son association
function supportTerminer() {
  if (!confirm("Terminer votre accès support à " + (CA.nom || "cette association") + " ?\nLe président en sera informé.")) return;
  sb.rpc("couper_acces_support", { p_assoc: CA.id }).then(function (r) {
    if (r.error) { toastErr("Erreur : " + r.error.message); return; }
    toast("✅ Accès terminé"); setTimeout(function () { location.reload(); }, 800);
  });
}
// Rechargement complet : la lecture seule a masqué des boutons qu'il ne faut pas garder cachés
function supportRevenir() { location.reload(); }
function supportEntrer(aid) {
  sb.from("utilisateurs").select("*,associations(*)").eq("auth_user_id", CU.id).eq("association_id", aid).not("support_jusqu_a", "is", null).maybeSingle().then(function (r) {
    if (!r.data || !r.data.associations) { toastErr("Cet accès n'est plus ouvert."); rSASupport(); return; }
    routerUtilisateur(r.data);
  });
}

// ── Page superadmin « Accès support » : seulement les métadonnées des accès (association, mode, dates, motif)
function rSASupport() {
  var z = E("sa-support-zone"); if (!z) return;
  z.innerHTML = '<div class="empty">Chargement…</div>';
  sb.from("acces_support").select("id,association_id,mode,motif,debut,fin,termine_le,termine_par,associations(nom)").order("debut", { ascending: false }).limit(40)
    .then(function (r) {
      if (r.error) { z.innerHTML = '<div class="alert alert-error">' + esc(r.error.message) + "</div>"; return; }
      var l = r.data || [], now = Date.now();
      var ouverts = l.filter(function (a) { return !a.termine_le && new Date(a.fin).getTime() > now; });
      var passes = l.filter(function (a) { return ouverts.indexOf(a) < 0; });
      var nom = function (a) { return esc((a.associations && a.associations.nom) || "Association"); };
      var h = '<div class="card"><div class="card-title">🛟 Associations qui vous ont ouvert un accès</div>' +
        '<div style="font-size:13px;color:var(--text2);margin-bottom:10px">Sans accès ouvert par le président, vous ne voyez rien d\'une association. Chaque action faite pendant l\'accès apparaît dans son Historique.</div>' +
        (ouverts.length ? ouverts.map(function (a) {
          return '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--border);padding:10px 0"><div style="flex:1;min-width:200px"><div style="font-weight:600">' + nom(a) + "</div>" +
            '<div style="font-size:12px;color:var(--text3)">' + esc(SUPPORT_MODES[a.mode]) + " · jusqu'au " + _supFmt(a.fin) + (a.motif ? " · « " + esc(a.motif) + " »" : "") + "</div></div>" +
            '<button type="button" class="btn btn-primary" onclick="supportEntrer(\'' + escJs(a.association_id) + '\')">Entrer →</button></div>';
        }).join("") : '<div class="empty">Aucun accès ouvert en ce moment.</div>') + "</div>";
      if (passes.length) h += '<div class="card"><div class="card-title">Accès terminés</div><ul style="font-size:12px;color:var(--text2);margin:0;padding-left:18px">' +
        passes.map(function (a) { return "<li>" + nom(a) + " · " + _supFmt(a.debut) + " → " + _supFmt(a.termine_le || a.fin) + " · " + esc(SUPPORT_MODES[a.mode]) + "</li>"; }).join("") + "</ul></div>";
      z.innerHTML = h;
    });
}

// ── Routage
(function () {
  if (typeof G !== "function") return;
  var _G0 = G;
  G = function (p) {
    var r = _G0.apply(this, arguments);
    if (p === "sa-support" && E("page-sa-support") && E("page-sa-support").classList.contains("active")) {
      var te = E("page-title"); if (te) te.textContent = "Super Admin · Accès support";
      rSASupport();
    }
    if (p === "configuration" && E("page-configuration") && E("page-configuration").classList.contains("active")) rSupportConfig();
    return r;
  };
  setInterval(function () { if (typeof CA !== "undefined" && CA && CA.id && E("screen-app") && E("screen-app").offsetParent !== null) nkSupportMaj(); }, 5 * 60000);
})();
