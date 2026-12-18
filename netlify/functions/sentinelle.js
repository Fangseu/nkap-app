// ================================================================
// Nkap. — Sentinelle (fonction PROGRAMMÉE, tous les jours, voir netlify.toml)
// Surveille l'application et prévient l'administrateur de la plateforme.
// Elle LIT seulement : elle n'écrit jamais d'argent et ne contacte aucun membre.
//
//  🔴 alerte immédiate (push + email), une fois par problème, rappel après 3 jours :
//     - gain tontine versé deux fois ou au-delà du gain prévu
//     - solde négatif (caisse principale, fonds cotisations, fonds tontine,
//       caisses perso., fonds d'adhésion d'un membre)
//     - suppressions / modifications de montants ≥ seuil en 24 h (journal d'audit)
//     - fonction planifiée qui ne tourne plus, appels serveur en erreur
//  🟠 à surveiller (email) : abonnement qui arrive à échéance (J-7, J-1, dépassé)
//  📊 lundi : rapport complet (soldes et leur évolution sur la semaine, accès membres,
//     abonnements, chiffres de la semaine)
//
// Variables : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, BREVO_API_KEY, EMAIL_FROM,
//   PRIMARY_SITE=true (site principal seulement), SENTINELLE_EMAIL (destinataire(s),
//   séparés par des virgules), SENTINELLE_SEUIL (optionnel, défaut 500).
// Mémoire : table sentinelle_etat (service_role seulement).
// Test sans rien envoyer ni écrire : SENTINELLE_DRY=1 (voir exports._test).
// ================================================================
const PUSH = require("../lib/push");

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SUPERADMIN = "superadmin@mboa.app";
const JOUR = 86400000;
// Association de test (LES AMIS DU CAMEROUN, a575…) : on y fait exprès des opérations bizarres
const ASSOCS_TEST = ["a575ce6e-5dfa-4891-b943-689c9dcde736"];
const RAPPEL_JOURS = 3;

const H = (extra) => Object.assign({ apikey: SB_KEY, Authorization: "Bearer " + SB_KEY }, extra || {});
async function sbGet(chemin) {
  const r = await fetch(SB_URL + "/rest/v1/" + chemin, { headers: H() });
  if (!r.ok) throw new Error("GET " + chemin.split("?")[0] + " → " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
}
async function rpc(nom, args) {
  const r = await fetch(SB_URL + "/rest/v1/rpc/" + nom, { method: "POST", headers: H({ "Content-Type": "application/json" }), body: JSON.stringify(args || {}) });
  if (!r.ok) throw new Error("RPC " + nom + " → " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
}
async function memoriser(lignes) {
  if (!lignes.length) return;
  const r = await fetch(SB_URL + "/rest/v1/sentinelle_etat", {
    method: "POST", headers: H({ "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }),
    body: JSON.stringify(lignes.map((l) => ({ cle: l.cle, valeur: l.valeur, maj: new Date().toISOString() }))),
  });
  if (!r.ok) throw new Error("memoriser → " + r.status + " " + (await r.text()).slice(0, 200));
}
async function oublier(cles) {
  for (let i = 0; i < cles.length; i += 50) {
    const p = cles.slice(i, i + 50).map((c) => '"' + c.replace(/"/g, "") + '"').join(",");
    await fetch(SB_URL + "/rest/v1/sentinelle_etat?cle=in.(" + encodeURIComponent(p) + ")", { method: "DELETE", headers: H() });
  }
}


// ── Outils
const SYM = { EUR: "€", USD: "$", GBP: "£", XAF: "FCFA", XOF: "FCFA", CAD: "$", CHF: "CHF", MAD: "DH" };
const mt = (v, dev) => Number(v || 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + (SYM[dev] || dev || "€");
function seuil(dev) {
  const s = Number(process.env.SENTINELLE_SEUIL) > 0 ? Number(process.env.SENTINELLE_SEUIL) : 500;
  return dev === "XAF" || dev === "XOF" ? s * 600 : s; // 500 € ≈ 300 000 FCFA
}
const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const dateFr = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Brussels" });
const heureFr = (d) => new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Brussels" });
const jourBxl = (d) => new Date(d).toLocaleDateString("sv-SE", { timeZone: "Europe/Brussels" }); // AAAA-MM-JJ
const estLundi = (d) => new Date(d).toLocaleDateString("en-GB", { weekday: "short", timeZone: "Europe/Brussels" }) === "Mon";
const MODULES = {
  retards: "Retards", amendes: "Amendes", sorties_caisse: "Sorties de caisse", cotisations: "Cotisations",
  virements_cotisation: "Virements cotisation", tontine_cotisations: "Cotisations tontine", tontine_distributions: "Versements tontine",
  tontine_primes_repartition: "Répartition des primes", tontine_prets_primes: "Prêts tontine", caisse_operations: "Caisses perso.",
  dons: "Enveloppes", remboursements: "Remboursements", adhesions: "Adhésions", soldes_ouverture: "Soldes d'ouverture",
  va_depots: "Vente Argent dépôts", va_prets: "Vente Argent prêts", va_retraits: "Vente Argent retraits",
  projets_participants: "Projets", prets: "Prêts", prets_interets: "Prêts (intérêts)", tontine_tirage: "Tirages tontine",
};
const OPS = { DELETE: "suppression", UPDATE: "modification", INSERT: "ajout" };

// Échéance d'abonnement : date saisie, sinon essai = création + 30 jours
function echeanceAbonnement(a) {
  if (a.plan_expire_at) return new Date(a.plan_expire_at);
  if (a.plan === "essai" && a.created_at) return new Date(new Date(a.created_at).getTime() + 30 * JOUR);
  return null;
}

// ── Analyse (pure : testable sans base). Retourne { rouges, oranges, infos }
// rouges/oranges : [{ cle, assoc, titre, detail }]
function analyser({ assocs, corrections, appels, memoire, maintenant }) {
  const rouges = [], oranges = [];
  const now = new Date(maintenant).getTime();
  const jour = jourBxl(now);
  const parAssoc = {};
  (corrections || []).forEach((c) => { (parAssoc[c.association_id] ||= []).push(c); });

  for (const a of assocs) {
    const test = ASSOCS_TEST.includes(a.id), dev = a.devise;
    // Versements tontine anormaux
    (a.versements_anormaux || []).forEach((v) => rouges.push({
      cle: "versement:" + v.tirage, assoc: a.nom,
      titre: "Gain tontine versé " + (v.nb > 1 ? v.nb + " fois" : "au-delà du gain prévu"),
      detail: esc(v.membre || "membre ?") + " — " + esc(v.mois || "") + " : versé " + mt(v.verse, dev) + " pour un gain de " + mt(v.gain, dev),
    }));
    // Soldes négatifs
    [["principale", "Caisse principale"], ["cotisations", "Fonds cotisations"], ["tontine", "Fonds tontine"]].forEach(([k, lib]) => {
      if (Number(a[k]) < -0.005) rouges.push({ cle: "negatif:" + a.id + ":" + k, assoc: a.nom, titre: lib + " négatif", detail: "Solde : " + mt(a[k], dev) });
    });
    (a.caisses || []).forEach((c) => {
      if (Number(c.solde) < -0.005) rouges.push({ cle: "negatif:" + a.id + ":caisse:" + c.id, assoc: a.nom, titre: "Caisse « " + c.nom + " » négative", detail: "Solde : " + mt(c.solde, dev) });
    });
    if ((a.fonds_negatifs || []).length) rouges.push({
      cle: "negatif:" + a.id + ":fonds", assoc: a.nom, titre: "Fonds d'adhésion négatif (" + a.fonds_negatifs.length + " membre" + (a.fonds_negatifs.length > 1 ? "s" : "") + ")",
      detail: a.fonds_negatifs.slice(0, 5).map((f) => esc(f.membre || "?") + " : " + mt(f.solde, dev)).join(" · "),
    });
    // Suppressions / modifications de montants ≥ seuil en 24 h
    const corr = test ? [] : (parAssoc[a.id] || []);
    const total = corr.reduce((s, c) => s + Number(c.impact || 0), 0);
    if (corr.length && total >= seuil(dev)) rouges.push({
      cle: "corrections:" + a.id + ":" + jour, assoc: a.nom,
      titre: corr.length + " suppression(s)/modification(s) d'argent en 24 h (" + mt(total, dev) + ")",
      detail: corr.slice(0, 6).map((c) => heureFr(c.quand) + " · " + (MODULES[c.table_name] || c.table_name) + " · " + (OPS[c.operation] || c.operation) + " · " + mt(c.impact, dev) + " · par " + esc(c.auteur)).join("<br>"),
    });
    // Abonnement
    const ech = echeanceAbonnement(a);
    if (ech && !["gratuit", "lifetime"].includes(a.plan)) {
      const reste = Math.round((Date.parse(jourBxl(ech)) - Date.parse(jour)) / JOUR); // jours du calendrier (Bruxelles)
      const lib = a.plan === "essai" ? "Essai" : "Abonnement « " + a.plan + " »";
      if (reste < 0) oranges.push({ cle: "abo:" + a.id + ":depasse:" + jourBxl(ech), assoc: a.nom, titre: lib + " expiré depuis le " + dateFr(ech), detail: "Échéance dépassée de " + (-reste) + " jour(s)." });
      else if (reste <= 1) oranges.push({ cle: "abo:" + a.id + ":j1:" + jourBxl(ech), assoc: a.nom, titre: lib + " expire demain (" + dateFr(ech) + ")", detail: "" });
      else if (reste <= 7) oranges.push({ cle: "abo:" + a.id + ":j7:" + jourBxl(ech), assoc: a.nom, titre: lib + " expire dans " + reste + " jours (" + dateFr(ech) + ")", detail: "" });
    }
  }

  // Fonctions planifiées : rappels quotidiens (07:00 UTC) et rappels 2 h (toutes les 15 min)
  [["rappels-quotidiens", 26, "Les rappels quotidiens n'ont pas tourné"], ["rappel-reunion-2h", 2, "Les rappels 2 h avant réunion ne tournent plus"]].forEach(([nom, heures, titre]) => {
    const b = memoire["battement:" + nom];
    if (!b) oranges.push({ cle: "battement-absent:" + nom + ":" + jour, assoc: "Plateforme", titre: "Pas encore de signal de « " + nom + " »", detail: "Normal juste après la mise en place ; à revoir si ça dure." });
    else if (now - new Date(b.quand).getTime() > heures * 3600000) rouges.push({ cle: "battement:" + nom, assoc: "Plateforme", titre, detail: "Dernier passage : " + heureFr(b.quand) });
  });
  // Appels base → Netlify (notifications push)
  if (appels && appels.erreurs > 0) {
    const item = { cle: "appels:" + jour, assoc: "Plateforme", titre: appels.erreurs + " appel(s) serveur en erreur sur " + appels.total + " (notifications push)",
      detail: (appels.exemples || []).map((x) => esc(x.code) + " " + esc(x.detail)).join("<br>") };
    (appels.erreurs >= 3 ? rouges : oranges).push(item);
  }
  return { rouges, oranges };
}

// Que faut-il envoyer ? (nouveau, ou toujours là après RAPPEL_JOURS jours)
function aEnvoyer(items, memoire, maintenant) {
  return items.filter((it) => {
    const m = memoire["alerte:" + it.cle];
    return !m || new Date(maintenant).getTime() - new Date(m.dernier_envoi).getTime() >= RAPPEL_JOURS * JOUR;
  });
}

// ── Emails
const COUL = { rouge: "#c0392b", orange: "#d97706", vert: "#2d7a4f" };
function blocItems(titre, items, coul) {
  if (!items.length) return "";
  return '<h3 style="color:' + coul + ';margin:22px 0 8px;font-size:16px">' + titre + "</h3>" + items.map((it) =>
    '<div style="border-left:4px solid ' + coul + ';background:#fafafa;padding:8px 12px;margin:6px 0;border-radius:4px">' +
    '<div style="font-weight:600">' + esc(it.titre) + ' <span style="color:#888;font-weight:400">— ' + esc(it.assoc) + "</span></div>" +
    (it.detail ? '<div style="font-size:13px;color:#555;margin-top:3px">' + it.detail + "</div>" : "") +
    (it.dejaSignale ? '<div style="font-size:12px;color:#999;margin-top:3px">Toujours présent depuis le ' + dateFr(it.dejaSignale) + "</div>" : "") +
    "</div>").join("");
}
function pageEmail(titre, corps) {
  const app = PUSH.APP;
  return '<div style="font-family:Arial,sans-serif;max-width:680px;margin:auto;color:#222">' +
    '<div style="background:#1a1a2e;color:#fff;padding:14px 18px;border-radius:8px 8px 0 0;font-size:18px;font-weight:700">🛡️ Sentinelle Nkap. — ' + esc(titre) + "</div>" +
    '<div style="border:1px solid #eee;border-top:0;padding:14px 18px;border-radius:0 0 8px 8px">' + corps +
    '<p style="margin-top:24px"><a href="' + app + '/#app" style="background:#2d7a4f;color:#fff;padding:9px 16px;border-radius:6px;text-decoration:none">Ouvrir Nkap. →</a></p>' +
    '<p style="font-size:11px;color:#999;margin-top:18px">La Sentinelle lit seulement les données : elle ne modifie rien et ne contacte aucun membre. Le détail de chaque opération est dans « Historique des opérations ».</p></div></div>';
}

function rapportLundi(assocs, memoire, rouges, oranges) {
  const lignes = assocs.filter((a) => !ASSOCS_TEST.includes(a.id)).map((a) => {
    const avant = memoire["soldes:" + a.id];
    const delta = (k) => avant && avant[k] != null ? Number(a[k]) - Number(avant[k]) : null;
    const cell = (k) => {
      const d = delta(k);
      return '<td style="padding:5px 8px;text-align:right;white-space:nowrap">' + mt(a[k], a.devise) +
        (d != null && Math.abs(d) > 0.005 ? '<br><span style="font-size:11px;color:' + (d < 0 ? COUL.rouge : COUL.vert) + '">' + (d > 0 ? "+" : "") + mt(d, a.devise) + "</span>" : "") + "</td>";
    };
    const ac = a.acces || {};
    return "<tr style=\"border-top:1px solid #eee\"><td style=\"padding:5px 8px\"><b>" + esc(a.nom) + "</b><br><span style=\"font-size:11px;color:#888\">" + esc(a.plan) + "</span></td>" +
      cell("principale") + cell("cotisations") + cell("tontine") +
      '<td style="padding:5px 8px;text-align:center">' + (ac.actives || 0) + " / " + (ac.actifs || 0) + "</td>" +
      '<td style="padding:5px 8px;text-align:center">' + (ac.invites_7j || 0) + "</td>" +
      '<td style="padding:5px 8px;text-align:center">' + (ac.jamais_invites || 0) + "</td>" +
      '<td style="padding:5px 8px;text-align:center">' + (ac.sans_email || 0) + "</td></tr>";
  }).join("");
  const reel = assocs.filter((a) => !ASSOCS_TEST.includes(a.id));
  const somme = (f) => reel.reduce((s, a) => s + Number(f(a) || 0), 0);
  const actives = reel.filter((a) => (a.semaine || {}).operations > 0).length;
  const sansDate = reel.filter((a) => ["abonnement", "pro", "starter"].includes(a.plan) && !a.plan_expire_at).map((a) => a.nom);
  const verts = [];
  if (!rouges.some((r) => r.cle.startsWith("versement:"))) verts.push("Aucun gain tontine versé deux fois");
  if (!rouges.some((r) => r.cle.startsWith("negatif:"))) verts.push("Aucun solde négatif");
  if (!rouges.some((r) => r.cle.startsWith("corrections:"))) verts.push("Aucune suppression d'argent importante depuis 24 h");
  if (!rouges.concat(oranges).some((r) => /^(battement|battement-absent|appels):/.test(r.cle))) verts.push("Fonctions planifiées et notifications en marche");
  const corps =
    '<p style="font-size:14px">Semaine : <b>' + actives + "</b> association(s) active(s) · <b>" + somme((a) => (a.semaine || {}).nouveaux_membres) + "</b> nouveau(x) membre(s) · <b>" +
    somme((a) => (a.semaine || {}).declarations_validees) + "</b> paiement(s) validé(s) · <b>" + somme((a) => (a.acces || {}).actives) + "</b> espace(s) membre activé(s) au total.</p>" +
    blocItems("🔴 À traiter", rouges, COUL.rouge) + blocItems("🟠 À surveiller", oranges, COUL.orange) +
    (verts.length ? '<h3 style="color:' + COUL.vert + ';margin:22px 0 8px;font-size:16px">🟢 Tout va bien</h3><ul style="margin:0;padding-left:20px;font-size:14px">' + verts.map((v) => "<li>" + v + "</li>").join("") + "</ul>" : "") +
    '<h3 style="margin:24px 0 8px;font-size:16px">📊 Associations</h3>' +
    '<p style="font-size:12px;color:#888;margin:0 0 6px">Soldes du jour et, en petit, leur évolution depuis lundi dernier. Accès : espaces activés / membres actifs · invités sans réponse depuis plus de 7 jours · jamais invités · sans email.</p>' +
    '<table style="border-collapse:collapse;font-size:12px;width:100%"><tr style="background:#f3f3f3"><th style="padding:5px 8px;text-align:left">Association</th><th style="padding:5px 8px">Caisse princ.</th><th style="padding:5px 8px">Fonds cotis.</th><th style="padding:5px 8px">Fonds tontine</th><th style="padding:5px 8px">Activés</th><th style="padding:5px 8px">Invités &gt;7 j</th><th style="padding:5px 8px">Jamais invités</th><th style="padding:5px 8px">Sans email</th></tr>' + lignes + "</table>" +
    (sansDate.length ? '<p style="font-size:13px;margin-top:14px">💳 Abonnements payants sans date d\'échéance saisie : ' + sansDate.map(esc).join(", ") + ".</p>" : "") +
    '<p style="font-size:13px">Pour inviter ou relancer des membres : page 🚀 Démarrage de l\'association.</p>';
  return pageEmail("rapport du " + dateFr(Date.now()), corps);
}

async function envoyerEmail(sujet, html) {
  const dest = String(process.env.SENTINELLE_EMAIL || "").split(/[,;\s]+/).map((e) => e.trim()).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  if (!dest.length) { console.warn("[sentinelle] SENTINELLE_EMAIL absente : email non envoyé"); return false; }
  if (!process.env.BREVO_API_KEY) { console.warn("[sentinelle] BREVO_API_KEY absente"); return false; }
  const fromRaw = process.env.EMAIL_FROM || "Nkap. <fangseu@gmail.com>";
  const fm = fromRaw.match(/^(.*)<(.+)>$/);
  const sender = { name: "Sentinelle Nkap.", email: fm ? fm[2].trim() : fromRaw.trim() };
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST", headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sender, to: dest.map((email) => ({ email })), subject: sujet, htmlContent: html }),
  });
  if (!r.ok) { console.warn("[sentinelle] email refusé par Brevo :", r.status); return false; }
  return true;
}

// Push sur les appareils du superadmin (et des comptes SENTINELLE_EMAIL)
async function envoyerPush(rouges) {
  const emails = [SUPERADMIN].concat(String(process.env.SENTINELLE_EMAIL || "").split(/[,;\s]+/)).map((e) => e.trim().toLowerCase()).filter(Boolean);
  const u = await sbGet("utilisateurs?select=auth_user_id,email&auth_user_id=not.is.null&or=(" + emails.map((e) => "email.ilike." + encodeURIComponent(e)).join(",") + ")");
  const comptes = [...new Set(u.filter((x) => emails.includes((x.email || "").trim().toLowerCase())).map((x) => x.auth_user_id))];
  if (!comptes.length) return 0;
  const subs = await PUSH.abonnements({ comptes });
  const res = await PUSH.envoyer(subs, {
    title: "🔴 Sentinelle Nkap. — " + rouges.length + " alerte" + (rouges.length > 1 ? "s" : ""),
    body: PUSH.court(rouges.map((r) => r.assoc + " : " + r.titre).join(" · "), 180),
    url: PUSH.APP + "/#app", tag: "sentinelle",
  });
  return res.envoyes;
}

async function executer({ dry } = {}) {
  const maintenant = new Date().toISOString();
  const [assocs, corrections, appels, memo] = await Promise.all([
    rpc("sentinelle_etat_associations"), rpc("sentinelle_corrections_24h"), rpc("sentinelle_appels_serveur"),
    sbGet("sentinelle_etat?select=cle,valeur"),
  ]);
  const memoire = {};
  memo.forEach((m) => { memoire[m.cle] = m.valeur; });
  const { rouges, oranges } = analyser({ assocs, corrections, appels, memoire, maintenant });
  rouges.concat(oranges).forEach((it) => { const m = memoire["alerte:" + it.cle]; if (m) it.dejaSignale = m.premiere; });

  const rougesNeufs = aEnvoyer(rouges, memoire, maintenant);
  const orangesNeufs = oranges.filter((o) => !memoire["alerte:" + o.cle]); // 🟠 : une seule fois (le lundi, tout est repris)
  const lundi = estLundi(maintenant);
  const bilan = { associations: assocs.length, rouges: rouges.length, rouges_a_envoyer: rougesNeufs.length, oranges: oranges.length, oranges_a_envoyer: orangesNeufs.length, lundi };
  if (dry) return Object.assign(bilan, { detail: { rouges, oranges } });

  let emailOk = false, push = 0;
  if (lundi) {
    emailOk = await envoyerEmail("🛡️ Sentinelle Nkap. — rapport de la semaine" + (rouges.length ? " (" + rouges.length + " 🔴)" : ""), rapportLundi(assocs, memoire, rouges, oranges));
  } else if (rougesNeufs.length || orangesNeufs.length) {
    emailOk = await envoyerEmail((rougesNeufs.length ? "🔴 " : "🟠 ") + "Sentinelle Nkap. — " + (rougesNeufs.length ? rougesNeufs.length + " alerte(s)" : orangesNeufs.length + " point(s) à surveiller"),
      pageEmail("alerte du " + dateFr(maintenant), blocItems("🔴 À traiter", rougesNeufs, COUL.rouge) + blocItems("🟠 À surveiller", orangesNeufs, COUL.orange)));
  }
  if (rougesNeufs.length) push = await envoyerPush(rougesNeufs).catch((e) => { console.warn("[sentinelle] push :", e.message); return 0; });

  // Mémoire : alertes envoyées (si au moins un canal a marché), alertes résolues oubliées, soldes du lundi
  const envoye = emailOk || push > 0;
  const ecrire = [];
  if (envoye) rougesNeufs.concat(lundi ? [] : orangesNeufs).forEach((it) => {
    const m = memoire["alerte:" + it.cle];
    ecrire.push({ cle: "alerte:" + it.cle, valeur: { premiere: m ? m.premiere : maintenant, dernier_envoi: maintenant, titre: it.titre, assoc: it.assoc } });
  });
  if (lundi && envoye) oranges.forEach((it) => { if (!memoire["alerte:" + it.cle]) ecrire.push({ cle: "alerte:" + it.cle, valeur: { premiere: maintenant, dernier_envoi: maintenant, titre: it.titre, assoc: it.assoc } }); });
  if (lundi) assocs.forEach((a) => ecrire.push({ cle: "soldes:" + a.id, valeur: { principale: a.principale, cotisations: a.cotisations, tontine: a.tontine, date: maintenant } }));
  await memoriser(ecrire);
  const actives = new Set(rouges.concat(oranges).map((it) => "alerte:" + it.cle));
  await oublier(Object.keys(memoire).filter((c) => c.startsWith("alerte:") && !actives.has(c)));
  return Object.assign(bilan, { email: emailOk, push });
}

exports._test = { analyser, aEnvoyer, echeanceAbonnement, rapportLundi, seuil, executer, estLundi };
exports.handler = async function () {
  if (process.env.PRIMARY_SITE !== "true") return { statusCode: 200 };
  if (!SB_URL || !SB_KEY) { console.error("[sentinelle] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY manquantes"); return { statusCode: 500 }; }
  try {
    const b = await executer();
    console.log("[sentinelle]", JSON.stringify(b));
  } catch (e) {
    console.error("[sentinelle] erreur", e.message);
    await envoyerEmail("🔴 Sentinelle Nkap. — la surveillance a échoué", pageEmail("erreur", "<p>La Sentinelle n'a pas pu faire ses contrôles aujourd'hui :</p><pre style=\"white-space:pre-wrap;font-size:12px\">" + esc(e.message) + "</pre>")).catch(() => {});
  }
  return { statusCode: 200 };
};
